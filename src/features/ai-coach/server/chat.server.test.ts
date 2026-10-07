import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runCoachTurn } from "./chat.server";

import type Anthropic from "@anthropic-ai/sdk";
import type { ResolvedProvider } from "@/features/ai-providers/server/providers.server";
import type { AiStreamEvent } from "../model/protocol";
import type { MemberSnapshot } from "../model/prompts";

const { loadRecentActivity } = vi.hoisted(() => ({ loadRecentActivity: vi.fn() }));
// Hoisted above the imports by vitest
vi.mock("./member-context.server", () => ({ loadRecentActivity }));


const member: MemberSnapshot = {
  firstName: "Lina",
  locale: "fr",
  today: "2026-09-28",
  accountType: "individual",
  premium: false,
  profile: { age: 31, sex: "female", heightCm: 165, weightKg: 60, bmi: 22, level: "beginner", goal: "lose_weight", disciplines: ["fitness"], weeklyFrequency: 3, sessionMinutes: 30 },
  activity: { workoutsLast30Days: 2, workoutsTotal: 5, lastWorkoutDate: "2026-09-20", averageRatingLast30Days: null, runsLast30Days: 0, runKmLast30Days: 0, lastRun: null },
  programs: [],
  memory: { summary: null, injuries: [], motivation: null },
};

type Round = { text?: string[]; tools?: Array<{ name: string; input: unknown }>; stop?: Anthropic.StopReason };

/** A stand-in for client.messages.stream(): each call plays the next scripted round. */
function fakeClient(rounds: Round[]) {
  const calls: Array<Record<string, unknown>> = [];
  const stream = vi.fn((params: Record<string, unknown>) => {
    calls.push(structuredClone(params));
    const round = rounds.shift() ?? { text: ["…"] };
    const events = (round.text ?? []).map((text) => ({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }));
    const content = [
      ...(round.text?.length ? [{ type: "text", text: round.text.join("") }] : []),
      ...(round.tools ?? []).map((tool, index) => ({ type: "tool_use", id: `tool_${calls.length}_${index}`, name: tool.name, input: tool.input })),
    ];
    const message = {
      content,
      stop_reason: round.stop ?? (round.tools?.length ? "tool_use" : "end_turn"),
      usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    };
    return {
      async *[Symbol.asyncIterator]() {
        yield* events;
      },
      finalMessage: async () => message,
    };
  });
  return { client: { messages: { stream } } as unknown as Pick<Anthropic, "messages">, calls };
}

async function run(rounds: Round[]) {
  const { client, calls } = fakeClient(rounds);
  const events: AiStreamEvent[] = [];
  const result = await runCoachTurn({
    anthropic: client,
    userId: "u1",
    locale: "fr",
    member,
    history: [{ role: "user", content: "Je veux perdre du poids, je fais quoi ce soir ?" }],
    signal: new AbortController().signal,
    emit: (event) => events.push(event),
  });
  return { result, events, calls };
}

describe("runCoachTurn", () => {
  beforeEach(() => loadRecentActivity.mockReset());

  it("streams the answer and sends the member context with the fixed instructions first", async () => {
    const { result, events, calls } = await run([{ text: ["Salut Lina", " ! On y va."] }]);
    expect(result.text).toBe("Salut Lina ! On y va.");
    expect(events).toEqual([
      { type: "text", delta: "Salut Lina" },
      { type: "text", delta: " ! On y va." },
    ]);
    const system = calls[0].system as Array<{ text: string }>;
    expect(system[0].text).toContain("You are the SahaFit coach");
    expect(system[1].text).toContain("Weight: 60 kg");
    expect(calls[0].model).toBe("claude-haiku-4-5");
  });

  it("turns open_module calls into buttons, at most two, never an unknown module", async () => {
    const { result, events, calls } = await run([
      {
        text: ["Pour ce soir, génère une séance courte."],
        tools: [
          { name: "open_module", input: { module: "workout_builder", label: "Créer ma séance" } },
          { name: "open_module", input: { module: "https://evil.example", label: "Clique" } },
          { name: "open_module", input: { module: "fridge", label: "Ouvrir le Chef IA" } },
          { name: "open_module", input: { module: "hiit", label: "HIIT" } },
        ],
      },
      { text: ["Et pour le dîner, une photo de tes ingrédients."] },
    ]);
    expect(result.modules).toEqual([
      { module: "workout_builder", href: "/fr/seance", label: "Créer ma séance" },
      { module: "fridge", href: "/fr/tools/chef-ia", label: "Ouvrir le Chef IA" },
    ]);
    expect(events.filter((event) => event.type === "module")).toHaveLength(2);
    // The second model call got one result per tool call, the invalid and the third one as errors
    const toolResults = (calls[1].messages as Anthropic.MessageParam[]).at(-1)?.content as Anthropic.ToolResultBlockParam[];
    expect(toolResults.map((item) => Boolean(item.is_error))).toEqual([false, true, false, true]);
    // Text after the tool call is a new paragraph of the same answer
    expect(result.text).toBe("Pour ce soir, génère une séance courte.\n\nEt pour le dîner, une photo de tes ingrédients.");
  });

  it("reads the member's activity for get_recent_activity, only theirs", async () => {
    loadRecentActivity.mockResolvedValue([{ date: "2026-09-27", km: 5, pacePerKm: "6:00" }]);
    const { calls } = await run([{ tools: [{ name: "get_recent_activity", input: { kind: "runs", limit: 3 } }] }, { text: ["Belle sortie de 5 km !"] }]);
    expect(loadRecentActivity).toHaveBeenCalledWith("u1", "runs", 3, "fr");
    const toolResults = (calls[1].messages as Anthropic.MessageParam[]).at(-1)?.content as Anthropic.ToolResultBlockParam[];
    expect(toolResults[0].content).toContain("6:00");
  });

  it("forces a text answer on the last round instead of looping on tools", async () => {
    const lookup = { name: "get_recent_activity", input: { kind: "workouts" } };
    loadRecentActivity.mockResolvedValue([]);
    const { calls } = await run([{ tools: [lookup] }, { tools: [lookup] }, { tools: [lookup] }, { text: ["Voilà."] }]);
    expect(calls).toHaveLength(4);
    expect(calls[3].tool_choice).toEqual({ type: "none" });
    expect(calls[0].tool_choice).toBeUndefined();
  });

  it("never runs tools of a turn cut at max_tokens", async () => {
    const { result, calls } = await run([{ text: ["Je te propose"], tools: [{ name: "open_module", input: { module: "hiit", label: "HIIT" } }], stop: "max_tokens" }]);
    expect(calls).toHaveLength(1);
    expect(result.modules).toEqual([]);
  });

  it("gives the buttons of earlier answers back to Anthropic as tool calls and results", async () => {
    const { client, calls } = fakeClient([{ text: ["D'accord."] }]);
    await runCoachTurn({
      anthropic: client,
      userId: "u1",
      locale: "fr",
      member,
      history: [
        { role: "user", content: "Je veux boxer" },
        { role: "assistant", content: "Va voir le module.", modules: [{ module: "combat", label: "Ouvrir Combat" }] },
        { role: "user", content: "Merci !" },
      ],
      signal: new AbortController().signal,
      emit: () => undefined,
    });
    const messages = calls[0].messages as Anthropic.MessageParam[];
    expect(messages).toEqual([
      { role: "user", content: "Je veux boxer" },
      {
        role: "assistant",
        content: [
          { type: "text", text: "Va voir le module." },
          { type: "tool_use", id: "b00010000", name: "open_module", input: { module: "combat", label: "Ouvrir Combat" } },
        ],
      },
      {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: "b00010000", content: "Button « Ouvrir Combat » shown under your answer. Do not repeat it as a link." },
          { type: "text", text: "Merci !" },
        ],
      },
    ]);
  });

  it("reports a refusal with no text as an error", async () => {
    await expect(run([{ stop: "refusal" }])).rejects.toMatchObject({ code: "refused" });
  });
});

/** A streamed answer of the OpenAI chat completions API */
function sse(chunks: unknown[]): Response {
  const text = [...chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`), "data: [DONE]\n\n"].join("");
  return new Response(new TextEncoder().encode(text), { status: 200, headers: { "content-type": "text/event-stream" } });
}
const textChunk = (content: string) => ({ choices: [{ index: 0, delta: { content }, finish_reason: null }] });
const toolChunk = (id: string, name: string, args: unknown) => ({
  choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id, type: "function", function: { name, arguments: JSON.stringify(args) } }] }, finish_reason: "tool_calls" }],
});
const usageChunk = { choices: [], usage: { prompt_tokens: 200, completion_tokens: 40 } };

const compatProvider = (id: string, kind: ResolvedProvider["kind"] = "mistral"): ResolvedProvider => ({
  id: null,
  kind,
  label: id,
  model: `${kind}-model`,
  apiKey: `sk-${id}`,
  vision: true,
});

async function runWith(providers: ResolvedProvider[]) {
  const events: AiStreamEvent[] = [];
  const result = await runCoachTurn({
    providers,
    userId: "u1",
    locale: "fr",
    member,
    history: [
      { role: "user", content: "Salut" },
      { role: "assistant", content: "Bonjour Lina !" },
      { role: "user", content: "Je fais quoi ce soir ?" },
    ],
    signal: new AbortController().signal,
    emit: (event) => events.push(event),
  });
  return { result, events };
}

describe("runCoachTurn with an OpenAI-compatible key", () => {
  const fetchMock = vi.fn();
  const bodies = () => fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string));
  beforeEach(() => {
    loadRecentActivity.mockReset();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("streams the answer, runs the tools and sends their results back", async () => {
    loadRecentActivity.mockResolvedValue([{ date: "2026-09-27", km: 5, pacePerKm: "6:00" }]);
    fetchMock
      .mockResolvedValueOnce(sse([textChunk("Je regarde tes sorties."), toolChunk("call_1", "get_recent_activity", { kind: "runs", limit: 3 }), usageChunk]))
      .mockResolvedValueOnce(sse([textChunk("Belle sortie "), textChunk("de 5 km !"), usageChunk]));

    const { result, events } = await runWith([compatProvider("mistral")]);
    expect(result.text).toBe("Je regarde tes sorties.\n\nBelle sortie de 5 km !");
    expect(events.map((event) => (event.type === "text" ? event.delta : event.type))).toEqual([
      "Je regarde tes sorties.",
      "\n\nBelle sortie ",
      "de 5 km !",
    ]);
    expect(result).toMatchObject({ inputTokens: 400, outputTokens: 80, aborted: false });
    expect(loadRecentActivity).toHaveBeenCalledWith("u1", "runs", 3, "fr");

    const [first, second] = bodies();
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.mistral.ai/v1/chat/completions");
    expect(first.messages[0].role).toBe("system");
    expect(first.messages[0].content).toContain("You are the SahaFit coach");
    expect(first.messages[0].content).toContain("Weight: 60 kg");
    expect(first.messages.slice(1).map((message: { role: string }) => message.role)).toEqual(["user", "assistant", "user"]);
    expect(first.tools.map((tool: { function: { name: string } }) => tool.function.name)).toEqual(["open_module", "get_recent_activity"]);
    expect(first.tool_choice).toBe("auto");
    expect(second.messages.at(-2)).toMatchObject({ role: "assistant", tool_calls: [{ id: "call_1", function: { name: "get_recent_activity" } }] });
    expect(second.messages.at(-1)).toMatchObject({ role: "tool", tool_call_id: "call_1" });
    expect(second.messages.at(-1).content).toContain("6:00");
  });

  it("turns open_module into a button and forces words on the last round", async () => {
    const button = toolChunk("call_m", "open_module", { module: "fridge", label: "Ouvrir le Chef IA" });
    const lookup = toolChunk("call_l", "get_recent_activity", { kind: "workouts" });
    loadRecentActivity.mockResolvedValue([]);
    fetchMock
      .mockResolvedValueOnce(sse([button]))
      .mockResolvedValueOnce(sse([lookup]))
      .mockResolvedValueOnce(sse([lookup]))
      .mockResolvedValueOnce(sse([textChunk("Voilà.")]));
    const { result } = await runWith([compatProvider("openai", "openai")]);
    expect(result.modules).toEqual([{ module: "fridge", href: "/fr/tools/chef-ia", label: "Ouvrir le Chef IA" }]);
    expect(bodies().map((body) => body.tool_choice)).toEqual(["auto", "auto", "auto", "none"]);
    expect(bodies()[0]).toHaveProperty("max_completion_tokens");
  });

  it("tries the next key when the first fails before writing anything", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response("overloaded", { status: 503 }))
      .mockResolvedValueOnce(sse([textChunk("Réponse du secours.")]));
    const { result, events } = await runWith([compatProvider("first"), compatProvider("second", "gemini")]);
    expect(result.text).toBe("Réponse du secours.");
    expect(events).toEqual([{ type: "text", delta: "Réponse du secours." }]);
    expect(fetchMock.mock.calls[1][0]).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
  });

  it("tries the next key when one answers nothing (a model that spent its limit thinking)", async () => {
    fetchMock
      .mockResolvedValueOnce(sse([{ choices: [{ index: 0, delta: {}, finish_reason: "length" }] }]))
      .mockResolvedValueOnce(sse([textChunk("Réponse du secours.")]));
    const { result } = await runWith([compatProvider("thinker", "openai"), compatProvider("second")]);
    expect(result.text).toBe("Réponse du secours.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("sends Gemini's thought signatures and OpenRouter's reasoning blocks back with the tool calls", async () => {
    loadRecentActivity.mockResolvedValue([]);
    const signature = { google: { thought_signature: "sig-1" } };
    fetchMock
      .mockResolvedValueOnce(
        sse([
          { choices: [{ index: 0, delta: { reasoning_details: [{ type: "reasoning.encrypted", index: 0, data: "enc" }] }, finish_reason: null }] },
          {
            choices: [
              {
                index: 0,
                delta: {
                  tool_calls: [
                    { id: "call_1", type: "function", function: { name: "get_recent_activity", arguments: "{\"kind\":\"runs\"}" }, extra_content: signature },
                  ],
                },
                finish_reason: "tool_calls",
              },
            ],
          },
        ]),
      )
      .mockResolvedValueOnce(sse([textChunk("Pas encore de course : on commence ?")]));
    await runWith([compatProvider("router", "openrouter")]);
    const assistant = bodies()[1].messages.at(-2);
    expect(assistant.tool_calls[0].extra_content).toEqual(signature);
    expect(assistant.reasoning_details).toEqual([{ type: "reasoning.encrypted", index: 0, data: "enc" }]);
  });

  it("reports a refusal without asking another key", async () => {
    fetchMock.mockResolvedValueOnce(sse([{ choices: [{ index: 0, delta: { refusal: "I can't help with that." }, finish_reason: "stop" }] }]));
    await expect(runWith([compatProvider("first", "openai"), compatProvider("second")])).rejects.toMatchObject({ code: "refused" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the answer already shown when the round after a tool call fails before writing", async () => {
    const button = toolChunk("call_m", "open_module", { module: "fridge", label: "Ouvrir le Chef IA" });
    fetchMock
      .mockResolvedValueOnce(sse([textChunk("Regarde ce que tu as au frigo."), button]))
      .mockResolvedValueOnce(new Response("overloaded", { status: 503 }));
    const { result } = await runWith([compatProvider("first"), compatProvider("second")]);
    expect(result.text).toBe("Regarde ce que tu as au frigo.");
    expect(result.modules).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("turns a button written as text into a real button", async () => {
    fetchMock.mockResolvedValueOnce(sse([textChunk("Évalue d'abord tes besoins."), textChunk("\n\n[Buttons shown: calorie_calculator]")]));
    const { result, events } = await runWith([compatProvider("first")]);
    expect(result.text).toBe("Évalue d'abord tes besoins.");
    expect(result.modules).toEqual([{ module: "calorie_calculator", href: "/fr/tools/calorie-calculator", label: "Calculer mes calories" }]);
    expect(events.filter((event) => event.type === "module")).toHaveLength(1);
  });

  it("gives the buttons of earlier answers back as the open_module calls that showed them", async () => {
    fetchMock.mockResolvedValueOnce(sse([textChunk("D'accord.")]));
    await runCoachTurn({
      providers: [compatProvider("first")],
      userId: "u1",
      locale: "fr",
      member,
      history: [
        { role: "user", content: "Combien de calories ?" },
        { role: "assistant", content: "Calcule-les ici.", modules: [{ module: "calorie_calculator", label: "Calculer mes calories" }] },
        { role: "user", content: "Et ensuite ?" },
      ],
      signal: new AbortController().signal,
      emit: () => undefined,
    });
    const { messages } = bodies()[0];
    expect(messages[0].content).not.toContain("Buttons already shown");
    expect(messages.slice(2)).toEqual([
      {
        role: "assistant",
        content: "Calcule-les ici.",
        tool_calls: [
          {
            id: "b00010000",
            type: "function",
            function: { name: "open_module", arguments: "{\"module\":\"calorie_calculator\",\"label\":\"Calculer mes calories\"}" },
          },
        ],
      },
      { role: "tool", tool_call_id: "b00010000", content: "Button « Calculer mes calories » shown under your answer. Do not repeat it as a link." },
      { role: "user", content: "Et ensuite ?" },
    ]);
  });

  it("does not ask another key once the member saw part of an answer", async () => {
    fetchMock.mockResolvedValueOnce(sse([textChunk("Je commence"), { error: { message: "Stream cut" } }]));
    await expect(runWith([compatProvider("first"), compatProvider("second")])).rejects.toMatchObject({ code: "unavailable" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports no key at all as not configured, and a filtered answer as refused", async () => {
    await expect(runWith([])).rejects.toMatchObject({ code: "not_configured" });
    fetchMock.mockResolvedValueOnce(sse([{ choices: [{ index: 0, delta: {}, finish_reason: "content_filter" }] }]));
    await expect(runWith([compatProvider("first"), compatProvider("second")])).rejects.toMatchObject({ code: "refused" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
