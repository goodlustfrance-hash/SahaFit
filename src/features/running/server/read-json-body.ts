import { gunzip } from "node:zlib";
import { promisify } from "node:util";

/**
 * Reads a JSON request body with a size limit, without trusting Content-Length alone: the stream is cut as soon
 * as it goes over `maxBytes`. Gzip bodies (Content-Encoding: gzip, or the gzip magic bytes) are decoded with a
 * limit on the decoded size, so that a small compressed body cannot expand into an unbounded one.
 */

const gunzipAsync = promisify(gunzip);

export interface JsonBodyLimits {
  /** Largest body accepted as received (compressed or not). */
  maxBytes: number;
  /** Largest body accepted after gzip decoding. */
  maxDecodedBytes: number;
}

export type JsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; status: 400; error: "INVALID_INPUT" }
  | { ok: false; status: 413; error: "PAYLOAD_TOO_LARGE" }
  | { ok: false; status: 415; error: "UNSUPPORTED_MEDIA_TYPE" };

const tooLarge = { ok: false, status: 413, error: "PAYLOAD_TOO_LARGE" } as const;
const invalid = { ok: false, status: 400, error: "INVALID_INPUT" } as const;
const unsupported = { ok: false, status: 415, error: "UNSUPPORTED_MEDIA_TYPE" } as const;

async function readLimited(request: Request, maxBytes: number): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

const isGzip = (bytes: Uint8Array) => bytes.byteLength >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;

export async function readJsonBody(request: Request, limits: JsonBodyLimits): Promise<JsonBodyResult> {
  const contentType = request.headers.get("content-type") ?? "";
  // JSON only: a cross-site form post (text/plain) can never reach the handler
  if (!/^application\/json\b/i.test(contentType.trim())) return unsupported;
  const encoding = (request.headers.get("content-encoding") ?? "identity").trim().toLowerCase();
  if (encoding !== "identity" && encoding !== "gzip") return unsupported;

  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limits.maxBytes) return tooLarge;

  let bytes = await readLimited(request, limits.maxBytes);
  if (!bytes) return tooLarge;
  if (encoding === "gzip" || isGzip(bytes)) {
    try {
      bytes = new Uint8Array(await gunzipAsync(bytes, { maxOutputLength: limits.maxDecodedBytes }));
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : null;
      return code === "ERR_BUFFER_TOO_LARGE" ? tooLarge : invalid;
    }
  }
  try {
    return { ok: true, value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown };
  } catch {
    return invalid;
  }
}
