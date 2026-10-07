import { afterEach, describe, expect, it, vi } from "vitest";

import { compatBody, compatComplete, readStream } from "./openai-compat.server";

import type { CompatConfig } from "./openai-compat.server";

/** A streamed answer, cut into pieces that do not follow the lines (as the network does). */
function sse(events: unknown[], pieceSize = 17): Response {
  const text = events.map((event) => `data: ${typeof event === "string" ? event : JSON.stringify(event)}\n\n`).join("");
  const bytes = new TextEncoder().encode(text);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let at = 0; at < bytes.length; at += pieceSize) controller.enqueue(bytes.slice(at, at + pieceSize));
      controller.close();
    },
  });
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
}

const delta = (value: Record<string, unknown>, finish: string | null = null) => ({ choices: [{ index: 0, delta: value, finish_reason: finish }] });

describe("readStream", () => {
  it("passes the text on piece by piece, assembles the tool calls and reads the token counts", async () => {
    const pieces: string[] = [];
    const result = await readStream(
      sse([
        ": OPENROUTER PROCESSING",
        delta({ role: "assistant", content: "Bonjour" }),
        delta({ content: " Lina" }),
        delta({ tool_calls: [{ index: 0, id: "call_a", type: "function", function: { name: "open_", arguments: "" } }] }),
        delta({ tool_calls: [{ index: 0, function: { name: "module", arguments: '{"module":' } }] }),
        delta({ tool_calls: [{ index: 1, id: "call_b", function: { name: "get_recent_activity", arguments: '{"kind":"runs"}' } }] }),
        delta({ tool_calls: [{ index: 0, function: { arguments: '"fridge","label":"Ouvrir"}' } }] }, "tool_calls"),
        { choices: [], usage: { prompt_tokens: 120, completion_tokens: 30 } },
        "[DONE]",
      ]),
      (piece) => pieces.push(piece),
    );
    expect(pieces).toEqual(["Bonjour", " Lina"]);
    expect(result.text).toBe("Bonjour Lina");
    expect(result.finishReason).toBe("tool_calls");
    expect(result.toolCalls).toEqual([
      { id: "call_a", type: "function", function: { name: "open_module", arguments: '{"module":"fridge","label":"Ouvrir"}' } },
      { id: "call_b", type: "function", function: { name: "get_recent_activity", arguments: '{"kind":"runs"}' } },
    ]);
    expect(result).toMatchObject({ inputTokens: 120, outputTokens: 30 });
  });

  it("makes up an id for a tool call that has none", async () => {
    const result = await readStream(
      sse([delta({ tool_calls: [{ function: { name: "get_recent_activity", arguments: "{}" } }] }, "stop")], 5),
      () => undefined,
    );
    expect(result.toolCalls[0].id).toBe("call_0");
  });

  it("turns an error sent inside the stream into a failure", async () => {
    await expect(readStream(sse([delta({ content: "Bon" }), { error: { message: "Overloaded" } }]), () => undefined)).rejects.toMatchObject({
      reason: "unavailable",
      message: "Overloaded",
    });
  });
});

describe("compatBody", () => {
  const request = { messages: [{ role: "user" as const, content: "Salut" }], maxTokens: 500, json: { name: "answer", schema: { type: "object" } } };

  it("uses each provider's name for the length limit and its way to ask for JSON", () => {
    const openai = compatBody({ kind: "openai", apiKey: "k", model: "gpt-5-mini" }, request, true);
    expect(openai).toMatchObject({
      max_completion_tokens: 500,
      stream: true,
      stream_options: { include_usage: true },
      response_format: { type: "json_schema", json_schema: { name: "answer", schema: { type: "object" }, strict: false } },
    });
    expect(openai).not.toHaveProperty("max_tokens");

    const deepseek = compatBody({ kind: "deepseek", apiKey: "k", model: "deepseek-chat" }, request, false);
    expect(deepseek).toMatchObject({ max_tokens: 500, response_format: { type: "json_object" } });
    expect(deepseek).not.toHaveProperty("stream");

    // Mistral and Gemini refuse the stream_options of OpenAI
    expect(compatBody({ kind: "mistral", apiKey: "k", model: "mistral-small-latest" }, request, true)).not.toHaveProperty("stream_options");
    expect(compatBody({ kind: "gemini", apiKey: "k", model: "gemini-2.5-flash" }, request, true)).not.toHaveProperty("stream_options");
  });

  it("sends the tools only when there are some", () => {
    const tools = [{ type: "function" as const, function: { name: "t", description: "d", parameters: {} } }];
    expect(compatBody({ kind: "openai", apiKey: "k", model: "m" }, { ...request, json: undefined }, false)).not.toHaveProperty("tools");
    expect(compatBody({ kind: "openai", apiKey: "k", model: "m" }, { ...request, tools, toolChoice: "none" }, false)).toMatchObject({
      tools,
      tool_choice: "none",
    });
  });
});

describe("compatComplete", () => {
  const config: CompatConfig = { kind: "mistral", apiKey: "sk-mistral-test", model: "mistral-small-latest" };
  const request = { messages: [{ role: "user" as const, content: "Salut" }], maxTokens: 100 };
  afterEach(() => vi.unstubAllGlobals());

  it("calls the provider's address with the key and reads a plain answer", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ choices: [{ message: { content: "OK" }, finish_reason: "stop" }], usage: { prompt_tokens: 9, completion_tokens: 1 } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await compatComplete(config, request, { timeoutMs: 5000 });
    expect(result).toEqual({ text: "OK", toolCalls: [], finishReason: "stop", inputTokens: 9, outputTokens: 1 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.mistral.ai/v1/chat/completions");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer sk-mistral-test");
  });

  it("names OpenRouter's caller in its headers", async () => {
    const fetchMock = vi.fn(async () => Response.json({ choices: [{ message: { content: "OK" } }] }));
    vi.stubGlobal("fetch", fetchMock);
    await compatComplete({ kind: "openrouter", apiKey: "sk-or-test", model: "google/gemini-2.5-flash" }, request, { timeoutMs: 5000 });
    const headers = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>;
    expect(headers["X-Title"]).toBeTruthy();
    expect(headers["HTTP-Referer"]).toMatch(/^https?:\/\//);
  });

  it("sorts an HTTP failure by its status", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"error":{"message":"Invalid API key"}}', { status: 401 })));
    await expect(compatComplete(config, request, { timeoutMs: 5000 })).rejects.toMatchObject({ reason: "auth", status: 401 });
  });

  it("reports a request the member stopped as aborted, and a network failure as unavailable", async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("This operation was aborted", "AbortError");
      }),
    );
    await expect(compatComplete(config, request, { timeoutMs: 5000, signal: controller.signal })).rejects.toMatchObject({ reason: "aborted" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    await expect(compatComplete(config, request, { timeoutMs: 5000 })).rejects.toMatchObject({ reason: "unavailable", message: "fetch failed" });
  });
});
