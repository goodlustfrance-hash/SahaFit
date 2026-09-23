import { gzipSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { readJsonBody } from "./read-json-body";

const LIMITS = { maxBytes: 1_000, maxDecodedBytes: 5_000 };

const request = (body: BodyInit | null, headers: Record<string, string> = { "content-type": "application/json" }) =>
  new Request("http://localhost/api/running/sync", { method: "POST", body, headers });

describe("readJsonBody", () => {
  it("parses a JSON body", async () => {
    expect(await readJsonBody(request("{\"sessions\":[],\"deletions\":[]}"), LIMITS)).toEqual({ ok: true, value: { sessions: [], deletions: [] } });
  });

  it("refuses bodies that are not declared as JSON or use an unknown encoding", async () => {
    expect(await readJsonBody(request("{}", { "content-type": "text/plain" }), LIMITS)).toMatchObject({ status: 415 });
    expect(await readJsonBody(request("{}", { "content-type": "application/json", "content-encoding": "br" }), LIMITS)).toMatchObject({
      status: 415,
    });
  });

  it("answers 413 above the limit, even when Content-Length is missing or wrong", async () => {
    const big = JSON.stringify({ text: "x".repeat(2_000) });
    expect(await readJsonBody(request(big), LIMITS)).toMatchObject({ status: 413, error: "PAYLOAD_TOO_LARGE" });
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < 10; i++) controller.enqueue(new TextEncoder().encode("x".repeat(200)));
        controller.close();
      },
    });
    const streamed = new Request("http://localhost/", {
      method: "POST",
      body: stream,
      headers: { "content-type": "application/json", "content-length": "10" },
      duplex: "half",
    } as RequestInit);
    expect(await readJsonBody(streamed, LIMITS)).toMatchObject({ status: 413 });
  });

  it("decodes gzip bodies and limits their decoded size", async () => {
    const small = gzipSync(Buffer.from(JSON.stringify({ a: 1 })));
    expect(await readJsonBody(request(small, { "content-type": "application/json", "content-encoding": "gzip" }), LIMITS)).toEqual({
      ok: true,
      value: { a: 1 },
    });
    // Recognised by its magic bytes even without the header
    expect(await readJsonBody(request(small), LIMITS)).toEqual({ ok: true, value: { a: 1 } });

    const bomb = gzipSync(Buffer.from(JSON.stringify({ text: "x".repeat(100_000) })));
    expect(bomb.byteLength).toBeLessThan(LIMITS.maxBytes);
    expect(await readJsonBody(request(bomb, { "content-type": "application/json", "content-encoding": "gzip" }), LIMITS)).toMatchObject({
      status: 413,
    });
  });

  it("answers 400 for invalid JSON or broken gzip", async () => {
    expect(await readJsonBody(request("{not json"), LIMITS)).toMatchObject({ status: 400, error: "INVALID_INPUT" });
    expect(await readJsonBody(request(new Uint8Array([0x1f, 0x8b, 1, 2, 3])), LIMITS)).toMatchObject({ status: 400 });
    expect(await readJsonBody(request(null), LIMITS)).toMatchObject({ status: 400 });
  });
});
