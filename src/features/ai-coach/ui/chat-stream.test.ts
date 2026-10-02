import { describe, expect, it } from "vitest";

import { encodeAiEvent } from "../model/protocol";
import { applyToAnswer, errorFromResponse, isInternalHref, isRetryable, readEventStream, toEntries } from "./chat-stream";

import type { AiStreamEvent } from "../model/protocol";
import type { ChatEntry } from "./chat-stream";

/** A body delivered in the given byte chunks (to cut lines and characters anywhere). */
function streamOf(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

const answer = (): ChatEntry => ({ id: "a", role: "assistant", content: "", modules: [], createdAt: "2026-09-27T10:00:00.000Z", status: "waiting" });

describe("readEventStream", () => {
  it("rebuilds every event whatever the chunk boundaries, even inside an accented character", async () => {
    const events: AiStreamEvent[] = [
      { type: "start", conversationId: "c1", remaining: 12 },
      { type: "text", delta: "Échauffe-toi 5 min, " },
      { type: "module", link: { module: "hiit", href: "/fr/hiit", label: "HIIT" } },
      { type: "text", delta: "puis 20 min 💪" },
      { type: "done", messageId: "m1" },
    ];
    const bytes = new TextEncoder().encode(events.map(encodeAiEvent).join(""));
    // Chunks of 3 bytes: "É", "é" and the emoji are split across chunks
    const chunks = Array.from({ length: Math.ceil(bytes.length / 3) }, (_, index) => bytes.slice(index * 3, index * 3 + 3));
    const received: AiStreamEvent[] = [];
    await readEventStream(streamOf(chunks), (event) => received.push(event));
    expect(received).toEqual(events);
  });

  it("reads a last line without a newline and skips a broken one", async () => {
    const text = "{\"type\":\"text\",\"delta\":\"a\"}\n{broken\n{\"type\":\"done\",\"messageId\":\"m\"}";
    const received: AiStreamEvent[] = [];
    await readEventStream(streamOf([new TextEncoder().encode(text)]), (event) => received.push(event));
    expect(received).toEqual([
      { type: "text", delta: "a" },
      { type: "done", messageId: "m" },
    ]);
  });
});

describe("applyToAnswer", () => {
  it("appends the text, adds each module once and ends on done", () => {
    const link = { module: "fridge", href: "/fr/tools/chef-ia", label: "Chef IA" } as const;
    let entry = applyToAnswer(answer(), { type: "text", delta: "Bon" });
    expect(entry).toMatchObject({ content: "Bon", status: "streaming" });
    entry = applyToAnswer(entry, { type: "text", delta: "jour" });
    entry = applyToAnswer(entry, { type: "module", link });
    entry = applyToAnswer(entry, { type: "module", link });
    entry = applyToAnswer(entry, { type: "done", messageId: "m1" });
    expect(entry).toMatchObject({ content: "Bonjour", modules: [link], status: "done" });
  });

  it("keeps the local id as key and learns the saved id on done (a report then names the saved answer)", () => {
    const entry = applyToAnswer({ ...answer(), content: "Bonjour", status: "streaming" }, { type: "done", messageId: "m1" });
    expect(entry).toMatchObject({ id: "a", savedId: "m1" });
    expect(applyToAnswer(answer(), { type: "text", delta: "Bon" }).savedId).toBeUndefined();
  });
});

describe("toEntries", () => {
  it("shows the history as done, each message with its saved id", () => {
    const [entry] = toEntries([{ id: "m9", role: "assistant", content: "Salut", modules: [], createdAt: "2026-09-27T10:00:00.000Z" }]);
    expect(entry).toMatchObject({ id: "m9", savedId: "m9", status: "done" });
  });
});

describe("errorFromResponse", () => {
  it("prefers the code of the body and falls back on the status", () => {
    expect(errorFromResponse(429, { error: "quota" })).toBe("quota");
    expect(errorFromResponse(429, { error: "too_many" })).toBe("too_many");
    expect(errorFromResponse(429, null)).toBe("too_many");
    expect(errorFromResponse(401, "Unauthorized")).toBe("unauthorized");
    expect(errorFromResponse(403, {})).toBe("consent_required");
    expect(errorFromResponse(413, { error: "nope" })).toBe("too_long");
    expect(errorFromResponse(503, null)).toBe("not_configured");
    expect(errorFromResponse(500, null)).toBe("unavailable");
    expect(errorFromResponse(502, { error: "busy" })).toBe("busy");
  });

  it("only offers a retry when trying again can work", () => {
    expect(["network", "busy", "unavailable", "too_many"].every((code) => isRetryable(code as never))).toBe(true);
    expect(["quota", "too_long", "refused", "consent_required", "unauthorized", "not_configured"].some((code) => isRetryable(code as never))).toBe(false);
  });
});

describe("isInternalHref", () => {
  it("accepts app paths only", () => {
    expect(isInternalHref("/fr/tools/chef-ia")).toBe(true);
    expect(isInternalHref("//evil.example")).toBe(false);
    expect(isInternalHref("/\\evil.example")).toBe(false);
    expect(isInternalHref("https://evil.example")).toBe(false);
    expect(isInternalHref("javascript:alert(1)")).toBe(false);
    expect(isInternalHref(undefined)).toBe(false);
  });
});
