import { describe, expect, it } from "vitest";

import { createAiEventParser, encodeAiEvent, type AiStreamEvent } from "./protocol";

describe("AI coach stream protocol", () => {
  it("reads events whatever the chunk boundaries", () => {
    const events: AiStreamEvent[] = [
      { type: "start", conversationId: "c1", remaining: 12 },
      { type: "text", delta: "Salut ! 💪\nOn y va" },
      { type: "module", link: { module: "hiit", href: "/fr/hiit", label: "HIIT" } },
      { type: "done", messageId: "m1" },
    ];
    const wire = events.map(encodeAiEvent).join("");
    const received: AiStreamEvent[] = [];
    const parser = createAiEventParser((event) => received.push(event));
    for (let index = 0; index < wire.length; index += 7) parser.push(wire.slice(index, index + 7));
    parser.flush();
    expect(received).toEqual(events);
  });

  it("keeps the newline inside a text delta and skips broken lines", () => {
    const received: AiStreamEvent[] = [];
    const parser = createAiEventParser((event) => received.push(event));
    parser.push("{\"type\":\"text\",\"delta\":\"a\\nb\"}\n{broken\n\n{\"type\":\"error\",\"code\":\"quota\"}");
    parser.flush();
    expect(received).toEqual([
      { type: "text", delta: "a\nb" },
      { type: "error", code: "quota" },
    ]);
  });
});
