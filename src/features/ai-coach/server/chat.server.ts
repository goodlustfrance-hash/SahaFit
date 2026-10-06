import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";

import { COACH_SYSTEM_PROMPT, renderMemberContext, type MemberSnapshot } from "../model/prompts";
import { AI_MODULE_IDS, moduleLink, type AiModuleLink } from "../model/modules";
import { loadRecentActivity } from "./member-context.server";

import type { AiErrorCode, AiStreamEvent } from "../model/protocol";

/**
 * The conversation with Claude, streamed. Claude Haiku 4.5, as for the Chef IA: the owner chose the cheapest
 * model for the app's AI features; the coaching answers are short and the tools do the app-specific work. No extended
 * thinking (cost and latency on a phone).
 */
export const AI_COACH_MODEL = "claude-haiku-4-5";
/** Answers are asked to stay short; this only caps a runaway answer */
const MAX_TOKENS = 2048;
/** Model calls per member message: answer, and up to 3 rounds of tool calls before a forced text answer */
const MAX_ROUNDS = 4;
/** Module buttons per answer */
const MAX_MODULES = 2;

export class CoachAiError extends Error {
  constructor(readonly code: AiErrorCode, message: string) {
    super(message);
  }
}

let client: Anthropic | null = null;

export function isCoachAiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

function getClient(): Anthropic {
  if (!isCoachAiConfigured()) throw new CoachAiError("not_configured", "ANTHROPIC_API_KEY is not set");
  client ??= new Anthropic({ timeout: 45_000, maxRetries: 1 });
  return client;
}

export function asCoachAiError(error: unknown): CoachAiError {
  if (error instanceof CoachAiError) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new CoachAiError("not_configured", error.message);
  }
  if (error instanceof Anthropic.RateLimitError) return new CoachAiError("busy", error.message);
  if (error instanceof Anthropic.InternalServerError && error.status === 529) return new CoachAiError("busy", error.message);
  if (error instanceof Anthropic.APIError) return new CoachAiError("unavailable", `${error.status ?? ""} ${error.message}`);
  return new CoachAiError("unavailable", error instanceof Error ? error.message : String(error));
}

const openModuleInput = z.object({ module: z.enum(AI_MODULE_IDS), label: z.string().min(1).max(80) });
const recentActivityInput = z.object({
  kind: z.enum(["workouts", "runs", "programs"]),
  limit: z.number().int().min(1).max(10).optional(),
});

// Eager input streaming: the inputs are tiny, but the rule for streamed client tools is to take them unbuffered and
// validate them here (the zod schemas above) before acting on them.
const TOOLS: Anthropic.Tool[] = [
  {
    name: "open_module",
    description:
      "Shows the member a button that opens a SahaFit module, under your answer. Use it when a module does what the member needs (see the module list in your instructions). Say in your text why you suggest it; do not write the address.",
    eager_input_streaming: true,
    input_schema: {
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
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["workouts", "runs", "programs"] },
        limit: { type: "integer", minimum: 1, maximum: 10, description: "How many, newest first (default 5)" },
      },
      required: ["kind"],
    },
  },
];

export interface CoachTurnResult {
  text: string;
  modules: AiModuleLink[];
  inputTokens: number;
  outputTokens: number;
  /** The member stopped the answer (or the connection dropped) before it was complete */
  aborted: boolean;
}

interface CoachTurnInput {
  /** For tests: a stand-in for the Anthropic client */
  anthropic?: Pick<Anthropic, "messages">;
  userId: string;
  locale: string;
  member: MemberSnapshot;
  history: Anthropic.MessageParam[];
  signal: AbortSignal;
  emit: (event: AiStreamEvent) => void;
}

/** One answer of the coach, streamed through `emit`, tools run in between. Throws a CoachAiError. */
export async function runCoachTurn({ anthropic = getClient(), userId, locale, member, history, signal, emit }: CoachTurnInput): Promise<CoachTurnResult> {
  const messages: Anthropic.MessageParam[] = [...history];
  // Fixed instructions first, the member's context after: the prefix stays identical from one message to the next
  const system: Anthropic.TextBlockParam[] = [
    { type: "text", text: COACH_SYSTEM_PROMPT },
    { type: "text", text: renderMemberContext(member) },
  ];
  const result: CoachTurnResult = { text: "", modules: [], inputTokens: 0, outputTokens: 0, aborted: false };
  let jsonRetries = 0;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const lastRound = round === MAX_ROUNDS - 1;
    const stream = anthropic.messages.stream(
      {
        model: AI_COACH_MODEL,
        max_tokens: MAX_TOKENS,
        system,
        tools: TOOLS,
        // On the last round the coach must answer in words, whatever it wanted to look up
        ...(lastRound ? { tool_choice: { type: "none" as const } } : {}),
        messages,
        // Caches the whole prefix (instructions, context, earlier messages) once it is long enough to be cached
        cache_control: { type: "ephemeral" },
      },
      { signal },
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
      if (signal.aborted || error instanceof Anthropic.APIUserAbortError) {
        result.aborted = true;
        return result;
      }
      // With eager input streaming, a tool input that is not JSON at all rejects here: re-issue the turn once, unless
      // this round already wrote to the member (the answer would be written twice)
      if (!(error instanceof Anthropic.APIError) && result.text.length === textBefore && jsonRetries++ < 1) {
        round--;
        continue;
      }
      throw asCoachAiError(error);
    }

    result.inputTokens += message.usage.input_tokens + (message.usage.cache_read_input_tokens ?? 0) + (message.usage.cache_creation_input_tokens ?? 0);
    result.outputTokens += message.usage.output_tokens;
    console.info(
      `[ai-coach] round ${round + 1}: ${message.usage.input_tokens} in (+${message.usage.cache_read_input_tokens ?? 0} cached, ` +
        `+${message.usage.cache_creation_input_tokens ?? 0} written), ${message.usage.output_tokens} out, stop ${message.stop_reason}`,
    );

    if (message.stop_reason === "refusal") {
      if (!result.text) throw new CoachAiError("refused", "The request was declined");
      return result;
    }

    const toolUses = message.content.filter((block): block is Anthropic.ToolUseBlock => block.type === "tool_use");
    // A tool input cut off at max_tokens can still look valid: never act on it
    if (message.stop_reason !== "tool_use" || toolUses.length === 0 || lastRound) return result;

    messages.push({ role: "assistant", content: message.content });
    const toolResults: Anthropic.ToolResultBlockParam[] = [];
    for (const tool of toolUses) toolResults.push(await runTool(tool, { userId, locale, result, emit }));
    messages.push({ role: "user", content: toolResults });
  }
  return result;
}

async function runTool(
  tool: Anthropic.ToolUseBlock,
  { userId, locale, result, emit }: { userId: string; locale: string; result: CoachTurnResult; emit: (event: AiStreamEvent) => void },
): Promise<Anthropic.ToolResultBlockParam> {
  const error = (content: string): Anthropic.ToolResultBlockParam => ({ type: "tool_result", tool_use_id: tool.id, is_error: true, content });

  if (tool.name === "open_module") {
    const parsed = openModuleInput.safeParse(tool.input);
    if (!parsed.success) return error(JSON.stringify({ INVALID_INPUT: JSON.stringify(tool.input), issues: parsed.error.issues.map((issue) => issue.message) }));
    if (result.modules.some((link) => link.module === parsed.data.module)) {
      return { type: "tool_result", tool_use_id: tool.id, content: "This button is already shown." };
    }
    if (result.modules.length >= MAX_MODULES) return error(`At most ${MAX_MODULES} module buttons per answer: continue in words.`);
    const link = moduleLink(parsed.data.module, parsed.data.label, locale);
    result.modules.push(link);
    emit({ type: "module", link });
    return { type: "tool_result", tool_use_id: tool.id, content: `Button « ${link.label} » shown under your answer. Do not repeat it as a link.` };
  }

  if (tool.name === "get_recent_activity") {
    const parsed = recentActivityInput.safeParse(tool.input);
    if (!parsed.success) return error(JSON.stringify({ INVALID_INPUT: JSON.stringify(tool.input) }));
    try {
      const data = await loadRecentActivity(userId, parsed.data.kind, parsed.data.limit ?? 5, locale);
      return { type: "tool_result", tool_use_id: tool.id, content: JSON.stringify(data.length ? data : { none: true }) };
    } catch (failure) {
      console.error("[ai-coach] get_recent_activity failed", failure);
      return error("The activity could not be read right now: answer without it.");
    }
  }

  return error(`Unknown tool ${tool.name}`);
}
