import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";

import { defaultModuleLabel, splitWrittenButtons } from "../model/written-buttons";
import { COACH_SYSTEM_PROMPT, renderMemberContext, type MemberSnapshot } from "../model/prompts";
import { AI_MODULE_IDS, moduleLink, type AiModuleLink } from "../model/modules";
import { loadRecentActivity } from "./member-context.server";

import type { ProviderAttempt, ResolvedProvider } from "@/features/ai-providers/server/providers.server";
import type { CompatMessage, CompatTool } from "@/features/ai-providers/server/openai-compat.server";
import type { AiErrorCode, AiStreamEvent } from "../model/protocol";

import { ENV_ANTHROPIC_MODEL, hasAiProvider, timeLeft, withProviders } from "@/features/ai-providers/server/providers.server";
import { compatComplete } from "@/features/ai-providers/server/openai-compat.server";
import { anthropicClient, anthropicFailure, anthropicRequest } from "@/features/ai-providers/server/anthropic.server";
import { AiProviderError } from "@/features/ai-providers/model/ai-provider-error";

/**
 * The conversation with the AI, streamed, through the AI keys of Admin → Fournisseurs IA (the first that answers;
 * when one fails before writing anything, the next one is tried). The Vercel key uses Claude Haiku 4.5, the model the
 * owner chose for the app's AI features: the coaching answers are short and the tools do the app-specific work. No
 * extended thinking (cost and latency on a phone).
 */
/** Answers are asked to stay short; this only caps a runaway answer */
const MAX_TOKENS = 2048;
/** Model calls per member message: answer, and up to 3 rounds of tool calls before a forced text answer */
const MAX_ROUNDS = 4;
/** Module buttons per answer */
const MAX_MODULES = 2;
/** Per model call */
const TIMEOUT_MS = 45_000;
/**
 * For the whole answer, every key and round included: the route allows 60 s and must still save the answer, or give
 * the message back, before it ends
 */
const TURN_MS = 48_000;
/** A new round (after a tool call) is not started with less time left */
const MIN_ROUND_MS = 6_000;

export class CoachAiError extends Error {
  constructor(readonly code: AiErrorCode, message: string) {
    super(message);
  }
}

export async function isCoachAiConfigured(): Promise<boolean> {
  return hasAiProvider();
}

export function asCoachAiError(error: unknown): CoachAiError {
  if (error instanceof CoachAiError) return error;
  const failure = error instanceof AiProviderError ? error : anthropicFailure(error);
  if (failure.reason === "auth") return new CoachAiError("not_configured", failure.message);
  if (failure.reason === "refused") return new CoachAiError("refused", failure.message);
  if (failure.reason === "rate_limit" || (failure.reason === "unavailable" && (failure.status === 529 || failure.status === 503))) {
    return new CoachAiError("busy", failure.message);
  }
  return new CoachAiError("unavailable", `${failure.status ?? ""} ${failure.message}`);
}

const openModuleInput = z.object({ module: z.enum(AI_MODULE_IDS), label: z.string().min(1).max(80) });
const recentActivityInput = z.object({
  kind: z.enum(["workouts", "runs", "programs"]),
  limit: z.number().int().min(1).max(10).optional(),
});

/** The coach's tools, in each API's format. Their inputs are validated here (the zod schemas above) before acting. */
const TOOL_DEFINITIONS = [
  {
    name: "open_module",
    description:
      "Shows the member a button that opens a SahaFit module, under your answer. Use it when a module does what the member needs (see the module list in your instructions). Say in your text why you suggest it; do not write the address.",
    parameters: {
      type: "object",
      properties: {
        module: { type: "string", enum: [...AI_MODULE_IDS], description: "Module id from the list" },
        label: { type: "string", description: "Button text in the member's language, 2 to 5 words, e.g. « Ouvrir le Chef IA »" },
      },
      required: ["module", "label"],
    },
  },
  {
    name: "get_recent_activity",
    description:
      "Returns the member's latest workouts (date, duration, exercises, feeling, comment), runs (distance, pace, time, feeling) or program enrolments (progress, status). Use it when you need details the member context does not give.",
    parameters: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["workouts", "runs", "programs"] },
        limit: { type: "integer", minimum: 1, maximum: 10, description: "How many, newest first (default 5)" },
      },
      required: ["kind"],
    },
  },
];

// Eager input streaming: the inputs are tiny, but the rule for streamed client tools is to take them unbuffered and
// validate them here before acting on them.
const ANTHROPIC_TOOLS: Anthropic.Tool[] = TOOL_DEFINITIONS.map((tool) => ({
  name: tool.name,
  description: tool.description,
  eager_input_streaming: true,
  input_schema: tool.parameters as Anthropic.Tool.InputSchema,
}));

const COMPAT_TOOLS: CompatTool[] = TOOL_DEFINITIONS.map((tool) => ({ type: "function", function: tool }));

export interface CoachTurnResult {
  text: string;
  modules: AiModuleLink[];
  inputTokens: number;
  outputTokens: number;
  /** The member stopped the answer (or the connection dropped) before it was complete */
  aborted: boolean;
}

/** A message of the conversation as the model reads it */
export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
  /** The buttons shown under this answer, given back to the model as the open_module calls that showed them */
  modules?: Array<{ module: string; label: string }>;
}

/** What open_module answers the model once a button is shown */
const shownMessage = (label: string) => `Button « ${label} » shown under your answer. Do not repeat it as a link.`;
/** The id of a replayed call: 9 letters and digits, the format every provider takes (Mistral asks for exactly that) */
const replayId = (turn: number, call: number) => `b${String(turn).padStart(4, "0")}${String(call).padStart(4, "0")}`;

/**
 * The conversation for the Anthropic API. The buttons of an earlier answer come back as its open_module calls and
 * their results (at the start of the member's next message): the model sees how a button is shown, the text stays
 * the text, and the history is the same from one message to the next (prompt cache).
 */
function anthropicHistory(history: ChatTurn[]): Anthropic.MessageParam[] {
  const messages: Anthropic.MessageParam[] = [];
  let results: Anthropic.ToolResultBlockParam[] = [];
  history.forEach((turn, index) => {
    if (turn.role === "assistant") {
      const calls = (turn.modules ?? []).map((link, call) => ({ id: replayId(index, call), link }));
      if (calls.length === 0) {
        messages.push({ role: "assistant", content: turn.content });
        return;
      }
      messages.push({
        role: "assistant",
        content: [
          { type: "text", text: turn.content },
          ...calls.map(({ id, link }) => ({ type: "tool_use" as const, id, name: "open_module", input: { module: link.module, label: link.label } })),
        ],
      });
      results = calls.map(({ id, link }) => ({ type: "tool_result" as const, tool_use_id: id, content: shownMessage(link.label) }));
      return;
    }
    messages.push({ role: "user", content: results.length ? [...results, { type: "text", text: turn.content }] : turn.content });
    results = [];
  });
  if (results.length) messages.push({ role: "user", content: results });
  return messages;
}

/** The conversation for the OpenAI chat completions API: the buttons come back as tool calls and tool messages. */
function compatHistory(history: ChatTurn[]): CompatMessage[] {
  return history.flatMap((turn, index): CompatMessage[] => {
    if (turn.role !== "assistant" || !turn.modules?.length) return [{ role: turn.role, content: turn.content }];
    const calls = turn.modules.map((link, call) => ({
      id: replayId(index, call),
      type: "function" as const,
      function: { name: "open_module", arguments: JSON.stringify({ module: link.module, label: link.label }) },
    }));
    return [
      { role: "assistant", content: turn.content, tool_calls: calls },
      ...turn.modules.map((link, call): CompatMessage => ({ role: "tool", tool_call_id: calls[call].id, content: shownMessage(link.label) })),
    ];
  });
}

/**
 * A button the model wrote as text ("[Buttons shown: calorie_calculator]"): taken out of the answer and shown as a real
 * button, within the limit per answer. The chat screen hides the marker it already received.
 */
function recoverWrittenButtons(result: CoachTurnResult, locale: string, emit: (event: AiStreamEvent) => void): void {
  const { text, moduleIds } = splitWrittenButtons(result.text);
  if (text === result.text.trim() && moduleIds.length === 0) return;
  result.text = text;
  for (const module of moduleIds) {
    if (result.modules.length >= MAX_MODULES || result.modules.some((link) => link.module === module)) continue;
    const link = moduleLink(module, defaultModuleLabel(module, locale), locale);
    result.modules.push(link);
    emit({ type: "module", link });
  }
}

interface CoachTurnInput {
  /** For tests: a stand-in for the Anthropic client, used alone */
  anthropic?: Pick<Anthropic, "messages">;
  /** For tests: the keys to try, instead of the admin's */
  providers?: ResolvedProvider[];
  userId: string;
  locale: string;
  member: MemberSnapshot;
  history: ChatTurn[];
  signal: AbortSignal;
  emit: (event: AiStreamEvent) => void;
}

const emptyResult = (): CoachTurnResult => ({ text: "", modules: [], inputTokens: 0, outputTokens: 0, aborted: false });

/**
 * One answer of the coach, streamed through `emit`, tools run in between. The keys are tried in order until one
 * answers; once something was shown to the member, a failure is not retried elsewhere (it would show twice). Throws a
 * CoachAiError.
 */
export async function runCoachTurn(input: CoachTurnInput): Promise<CoachTurnResult> {
  const deadline = Date.now() + TURN_MS;
  if (input.anthropic) {
    try {
      const result = await runAnthropicTurn(input.anthropic, ENV_ANTHROPIC_MODEL, input, { deadline, last: true });
      recoverWrittenButtons(result, input.locale, input.emit);
      return result;
    } catch (error) {
      throw asCoachAiError(error);
    }
  }
  let shown = false;
  const emit = (event: AiStreamEvent) => {
    shown = true;
    input.emit(event);
  };
  try {
    return await withProviders(
      {},
      async (provider, attempt) => {
        const result =
          provider.kind === "anthropic"
            ? await runAnthropicTurn(anthropicClient(provider.apiKey), provider.model, { ...input, emit }, attempt)
            : await runCompatTurn(provider, { ...input, emit }, attempt);
        recoverWrittenButtons(result, input.locale, emit);
        // Nothing to show (a model that spent its whole length limit thinking, an empty answer): the next key answers
        if (!result.aborted && !input.signal.aborted && !result.text.trim() && result.modules.length === 0) {
          throw new AiProviderError("bad_output", "Empty answer");
        }
        return result;
      },
      { canRetry: () => !shown, providers: input.providers, deadline },
    );
  } catch (error) {
    throw asCoachAiError(error);
  }
}

/** Before a new round: false when too little time is left to start one (the answer so far is then kept). */
function timeForRound(round: number, deadline: number | undefined, result: CoachTurnResult): boolean {
  if (round === 0 || timeLeft(deadline) >= MIN_ROUND_MS) return true;
  if (result.text || result.modules.length) return false;
  throw new AiProviderError("unavailable", "No time left for another round");
}

/** The Anthropic API: streamed messages, prompt caching, tools with eager input streaming. */
async function runAnthropicTurn(
  anthropic: Pick<Anthropic, "messages">,
  model: string,
  { userId, locale, member, history, signal, emit }: CoachTurnInput,
  { deadline, last }: ProviderAttempt,
): Promise<CoachTurnResult> {
  const messages = anthropicHistory(history);
  // Fixed instructions first, the member's context after: the prefix stays identical from one message to the next
  const system: Anthropic.TextBlockParam[] = [
    { type: "text", text: COACH_SYSTEM_PROMPT },
    { type: "text", text: renderMemberContext(member) },
  ];
  const result = emptyResult();
  let jsonRetries = 0;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    if (!timeForRound(round, deadline, result)) return result;
    const lastRound = round === MAX_ROUNDS - 1;
    const stream = anthropic.messages.stream(
      {
        model,
        max_tokens: MAX_TOKENS,
        system,
        tools: ANTHROPIC_TOOLS,
        // On the last round the coach must answer in words, whatever it wanted to look up
        ...(lastRound ? { tool_choice: { type: "none" as const } } : {}),
        messages,
        // Caches the whole prefix (instructions, context, earlier messages) once it is long enough to be cached
        cache_control: { type: "ephemeral" },
      },
      anthropicRequest(Math.min(TIMEOUT_MS, timeLeft(deadline)), signal, { retry: last }),
    );

    let separated = false;
    const textBefore = result.text.length;
    let message: Anthropic.Message;
    try {
      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          let delta = event.delta.text;
          // Text after a tool call starts a new paragraph of the same answer
          if (!separated && result.text && !/\s$/.test(result.text)) delta = `\n\n${delta.trimStart()}`;
          separated = true;
          result.text += delta;
          emit({ type: "text", delta });
        }
      }
      message = await stream.finalMessage();
      jsonRetries = 0;
    } catch (error) {
      // Only the member's stop: the request's own time limit is a failure (the next key may answer)
      if (signal.aborted) {
        result.aborted = true;
        return result;
      }
      // With eager input streaming, a tool input that is not JSON at all rejects here: re-issue the turn once, unless
      // this round already wrote to the member (the answer would be written twice)
      if (!(error instanceof Anthropic.APIError) && result.text.length === textBefore && jsonRetries++ < 1) {
        round--;
        continue;
      }
      if (keepsAnswerSoFar(round, result, textBefore)) return result;
      throw anthropicFailure(error, signal);
    }

    result.inputTokens += message.usage.input_tokens + (message.usage.cache_read_input_tokens ?? 0) + (message.usage.cache_creation_input_tokens ?? 0);
    result.outputTokens += message.usage.output_tokens;
    console.info(
      `[ai-coach] round ${round + 1}: ${message.usage.input_tokens} in (+${message.usage.cache_read_input_tokens ?? 0} cached, ` +
        `+${message.usage.cache_creation_input_tokens ?? 0} written), ${message.usage.output_tokens} out, stop ${message.stop_reason}`,
    );

    if (message.stop_reason === "refusal") {
      if (!result.text) throw new AiProviderError("refused", "The request was declined");
      return result;
    }

    const toolUses = message.content.filter((block): block is Anthropic.ToolUseBlock => block.type === "tool_use");
    // A tool input cut off at max_tokens can still look valid: never act on it
    if (message.stop_reason !== "tool_use" || toolUses.length === 0 || lastRound) return result;

    messages.push({ role: "assistant", content: message.content });
    const toolResults: Anthropic.ToolResultBlockParam[] = [];
    for (const tool of toolUses) {
      const outcome = await runTool(tool.name, tool.input, { userId, locale, result, emit });
      toolResults.push({ type: "tool_result", tool_use_id: tool.id, content: outcome.content, ...(outcome.isError ? { is_error: true } : {}) });
    }
    messages.push({ role: "user", content: toolResults });
  }
  return result;
}

/** The OpenAI chat completions API (OpenAI, Gemini, Mistral, DeepSeek, OpenRouter): streamed, tools as functions. */
async function runCompatTurn(
  provider: ResolvedProvider,
  { userId, locale, member, history, signal, emit }: CoachTurnInput,
  { deadline }: ProviderAttempt,
): Promise<CoachTurnResult> {
  if (provider.kind === "anthropic") throw new Error("Not an OpenAI-compatible provider");
  const config = { kind: provider.kind, apiKey: provider.apiKey, model: provider.model };
  const messages: CompatMessage[] = [
    { role: "system", content: `${COACH_SYSTEM_PROMPT}\n\n${renderMemberContext(member)}` },
    ...compatHistory(history),
  ];
  const result = emptyResult();

  for (let round = 0; round < MAX_ROUNDS; round++) {
    if (!timeForRound(round, deadline, result)) return result;
    const lastRound = round === MAX_ROUNDS - 1;
    let separated = false;
    const textBefore = result.text.length;
    let answer;
    try {
      answer = await compatComplete(
        config,
        // On the last round the coach must answer in words, whatever it wanted to look up
        { messages, maxTokens: MAX_TOKENS, tools: COMPAT_TOOLS, toolChoice: lastRound ? "none" : "auto" },
        {
          signal,
          timeoutMs: Math.min(TIMEOUT_MS, timeLeft(deadline)),
          onText: (piece) => {
            let delta = piece;
            // Text after a tool call starts a new paragraph of the same answer
            if (!separated && result.text && !/\s$/.test(result.text)) delta = `\n\n${delta.trimStart()}`;
            separated = true;
            result.text += delta;
            emit({ type: "text", delta });
          },
        },
      );
    } catch (error) {
      if (error instanceof AiProviderError && error.reason === "aborted") {
        result.aborted = true;
        return result;
      }
      if (keepsAnswerSoFar(round, result, textBefore)) return result;
      throw error;
    }

    result.inputTokens += answer.inputTokens;
    result.outputTokens += answer.outputTokens;
    console.info(
      `[ai-coach] ${provider.kind}/${provider.model} round ${round + 1}: ` +
        `${answer.inputTokens} in, ${answer.outputTokens} out, stop ${answer.finishReason}`,
    );

    if ((answer.finishReason === "content_filter" || answer.refusal) && !result.text) {
      throw new AiProviderError("refused", answer.refusal ?? "The request was declined");
    }
    // A tool call cut off at the length limit can still look valid: never act on it
    if (answer.toolCalls.length === 0 || answer.finishReason === "length" || lastRound) return result;

    // The tool calls go back as they came (with Gemini's thought signatures and OpenRouter's reasoning blocks)
    messages.push({
      role: "assistant",
      content: answer.text,
      tool_calls: answer.toolCalls,
      ...(answer.reasoningDetails.length ? { reasoning_details: answer.reasoningDetails } : {}),
    });
    for (const call of answer.toolCalls) {
      let input: unknown;
      try {
        input = JSON.parse(call.function.arguments || "{}");
      } catch {
        input = call.function.arguments;
      }
      const outcome = await runTool(call.function.name, input, { userId, locale, result, emit });
      messages.push({ role: "tool", tool_call_id: call.id, content: outcome.isError ? `Error: ${outcome.content}` : outcome.content });
    }
  }
  return result;
}

/**
 * A round after a tool call failed (time limit, provider error) before writing anything: the answer of the rounds before
 * is whole and already shown, so it is kept, as when there is no time left for the round. A round that failed in the
 * middle of its text is not: that text is cut.
 */
const keepsAnswerSoFar = (round: number, result: CoachTurnResult, textBefore: number): boolean =>
  round > 0 && result.text.length === textBefore && (result.text.trim().length > 0 || result.modules.length > 0);

async function runTool(
  name: string,
  input: unknown,
  { userId, locale, result, emit }: { userId: string; locale: string; result: CoachTurnResult; emit: (event: AiStreamEvent) => void },
): Promise<{ content: string; isError: boolean }> {
  const error = (content: string) => ({ content, isError: true });
  const ok = (content: string) => ({ content, isError: false });

  if (name === "open_module") {
    const parsed = openModuleInput.safeParse(input);
    if (!parsed.success) return error(JSON.stringify({ INVALID_INPUT: JSON.stringify(input), issues: parsed.error.issues.map((issue) => issue.message) }));
    if (result.modules.some((link) => link.module === parsed.data.module)) return ok("This button is already shown.");
    if (result.modules.length >= MAX_MODULES) return error(`At most ${MAX_MODULES} module buttons per answer: continue in words.`);
    const link = moduleLink(parsed.data.module, parsed.data.label, locale);
    result.modules.push(link);
    emit({ type: "module", link });
    return ok(shownMessage(link.label));
  }

  if (name === "get_recent_activity") {
    const parsed = recentActivityInput.safeParse(input);
    if (!parsed.success) return error(JSON.stringify({ INVALID_INPUT: JSON.stringify(input) }));
    try {
      const data = await loadRecentActivity(userId, parsed.data.kind, parsed.data.limit ?? 5, locale);
      return ok(JSON.stringify(data.length ? data : { none: true }));
    } catch (failure) {
      console.error("[ai-coach] get_recent_activity failed", failure);
      return error("The activity could not be read right now: answer without it.");
    }
  }

  return error(`Unknown tool ${name}`);
}
