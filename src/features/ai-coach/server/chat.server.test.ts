import { beforeEach, describe, expect, it, vi } from "vitest";

import { runCoachTurn } from "./chat.server";

import type Anthropic from "@anthropic-ai/sdk";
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

  it("reports a refusal with no text as an error", async () => {
    await expect(run([{ stop: "refusal" }])).rejects.toMatchObject({ code: "refused" });
  });
});
