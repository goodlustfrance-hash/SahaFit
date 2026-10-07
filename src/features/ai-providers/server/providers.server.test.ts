import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AiProviderError } from "../model/ai-provider-error";
import { clearProviderCache, hasAiProvider, loadProviders, withProviders } from "./providers.server";
import { encryptApiKey } from "./key-crypto.server";

import type { ResolvedProvider } from "./providers.server";

const { findMany, update } = vi.hoisted(() => ({ findMany: vi.fn(), update: vi.fn() }));
// Hoisted above the imports by vitest
vi.mock("@/shared/lib/prisma", () => ({ prisma: { aiProviderKey: { findMany, update } } }));

const provider = (id: string, extra: Partial<ResolvedProvider> = {}): ResolvedProvider => ({
  id,
  kind: "openai",
  label: id,
  model: "gpt-5-mini",
  apiKey: `sk-${id}`,
  vision: true,
  ...extra,
});

beforeEach(() => {
  vi.stubEnv("AI_KEYS_SECRET", "test-secret");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  findMany.mockReset().mockResolvedValue([]);
  update.mockReset().mockResolvedValue({});
  clearProviderCache();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("withProviders", () => {
  it("moves to the next key when one fails for a reason another key can solve", async () => {
    const tried: string[] = [];
    const answer = await withProviders(
      {},
      async (current) => {
        tried.push(current.label);
        if (current.label === "a") throw new AiProviderError("quota", "no credit", 429);
        if (current.label === "b") throw new AiProviderError("unavailable", "overloaded", 503);
        return `answer from ${current.label}`;
      },
      { providers: [provider("a"), provider("b"), provider("c")] },
    );
    expect(answer).toBe("answer from c");
    expect(tried).toEqual(["a", "b", "c"]);
  });

  it("stops at a refusal, at a request the member stopped, and when the caller says so", async () => {
    const refused = vi.fn(async () => {
      throw new AiProviderError("refused", "declined");
    });
    await expect(withProviders({}, refused, { providers: [provider("a"), provider("b")] })).rejects.toMatchObject({ reason: "refused" });
    expect(refused).toHaveBeenCalledTimes(1);

    const shown = vi.fn(async () => {
      throw new AiProviderError("unavailable", "cut");
    });
    await expect(withProviders({}, shown, { providers: [provider("a"), provider("b")], canRetry: () => false })).rejects.toMatchObject({
      reason: "unavailable",
    });
    expect(shown).toHaveBeenCalledTimes(1);
  });

  it("throws the last failure when no key answers", async () => {
    let call = 0;
    const failing = async () => {
      call += 1;
      throw new AiProviderError(call === 1 ? "auth" : "rate_limit", `failure ${call}`);
    };
    await expect(withProviders({}, failing, { providers: [provider("a"), provider("b")] })).rejects.toMatchObject({
      reason: "rate_limit",
      message: "failure 2",
    });
  });

  it("tells the member about a passing failure rather than a refused key further down", async () => {
    let call = 0;
    const failing = async () => {
      call += 1;
      throw call === 1 ? new AiProviderError("rate_limit", "busy", 429) : new AiProviderError("auth", "revoked", 401);
    };
    await expect(withProviders({}, failing, { providers: [provider("a"), provider("b")] })).rejects.toMatchObject({ reason: "rate_limit" });
  });

  it("starts no other key when too little time is left before the deadline", async () => {
    const tried: string[] = [];
    await expect(
      withProviders(
        {},
        async (current) => {
          tried.push(current.label);
          throw new AiProviderError("unavailable", "slow", 503);
        },
        { providers: [provider("a"), provider("b")], deadline: Date.now() + 3_000 },
      ),
    ).rejects.toMatchObject({ reason: "unavailable" });
    expect(tried).toEqual(["a"]);
  });

  it("leaves time for the next key: a key that is not the last one gets the chain's time minus a reserve", async () => {
    const deadline = Date.now() + 48_000;
    const attempts: Array<{ label: string; deadline?: number; last: boolean }> = [];
    await withProviders(
      {},
      async (current, attempt) => {
        attempts.push({ label: current.label, ...attempt });
        if (current.label === "a") throw new AiProviderError("unavailable", "hangs", 504);
        return "ok";
      },
      { providers: [provider("a"), provider("b")], deadline },
    );
    expect(attempts).toEqual([
      { label: "a", deadline: deadline - 15_000, last: false },
      { label: "b", deadline, last: true },
    ]);
  });

  it("puts a refused key last for a while, and writes its failure once", async () => {
    const tried: string[] = [];
    const call = async (current: ResolvedProvider) => {
      tried.push(current.label);
      if (current.id === "dead") throw new AiProviderError("auth", "revoked", 401);
      return "ok";
    };
    const providers = [provider("dead"), provider("good")];
    await withProviders({}, call, { providers });
    await withProviders({}, call, { providers });
    expect(tried).toEqual(["dead", "good", "good"]);
    expect(update).toHaveBeenCalledTimes(1);
    // A change in the admin gives every key its place back
    clearProviderCache();
    await withProviders({}, call, { providers });
    expect(tried.at(-2)).toBe("dead");
  });

  it("gives a photo only to the keys that read photos", async () => {
    const tried: string[] = [];
    await withProviders(
      { vision: true },
      async (current) => {
        tried.push(current.label);
        return "ok";
      },
      { providers: [provider("text-only", { vision: false }), provider("photos")] },
    );
    expect(tried).toEqual(["photos"]);
    await expect(
      withProviders({ vision: true }, async () => "ok", { providers: [provider("a", { vision: false })] }),
    ).rejects.toMatchObject({
      reason: "auth",
    });
  });

  it("writes a refused key or one out of credit next to it in the admin", async () => {
    await withProviders(
      {},
      async (current) => {
        if (current.id === "key-1") throw new AiProviderError("quota", "no credit", 402);
        return "ok";
      },
      { providers: [provider("key-1"), provider("key-2")] },
    );
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0][0]).toMatchObject({ where: { id: "key-1" }, data: { lastTestOk: false } });
    expect(update.mock.calls[0][0].data.lastTestMessage).toContain("En production");
  });

  it("does not mark a key for a passing overload", async () => {
    await withProviders(
      {},
      async (current) => {
        if (current.id === "key-1") throw new AiProviderError("unavailable", "overloaded", 529);
        return "ok";
      },
      { providers: [provider("key-1"), provider("key-2")] },
    );
    expect(update).not.toHaveBeenCalled();
  });
});

describe("loadProviders", () => {
  const row = (id: string, apiKey: string, extra: Record<string, unknown> = {}) => ({
    id,
    kind: "mistral",
    label: null,
    model: "mistral-small-latest",
    apiKeyCipher: encryptApiKey(apiKey, "test-secret"),
    vision: true,
    ...extra,
  });

  it("decrypts the enabled keys in their order, then adds the Vercel key last", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-env");
    findMany.mockResolvedValue([row("r1", "sk-first"), row("r2", "sk-second", { kind: "gemini", label: "Secours" })]);
    const providers = await loadProviders(1_000);
    expect(providers.map((current) => [current.id, current.kind, current.label, current.apiKey])).toEqual([
      ["r1", "mistral", "Mistral AI", "sk-first"],
      ["r2", "gemini", "Secours", "sk-second"],
      [null, "anthropic", "Clé Vercel (ANTHROPIC_API_KEY)", "sk-ant-env"],
    ]);
    expect(findMany.mock.calls[0][0]).toMatchObject({ where: { enabled: true } });
  });

  it("skips a key it cannot decrypt or an unknown provider, and does not repeat the Vercel key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-env");
    findMany.mockResolvedValue([
      row("same", "sk-ant-env", { kind: "anthropic" }),
      { ...row("broken", "x"), apiKeyCipher: "v1:AAAA" },
      row("old", "sk-old", { kind: "cohere" }),
    ]);
    const providers = await loadProviders(1_000);
    expect(providers.map((current) => current.id)).toEqual(["same"]);
  });

  it("keeps the Vercel key working when the table does not exist yet", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-env");
    findMany.mockRejectedValue(new Error("relation \"ai_provider_keys\" does not exist"));
    expect((await loadProviders(1_000)).map((current) => current.id)).toEqual([null]);
  });

  it("keeps the list read before when the database fails for a moment, and reads it again soon", async () => {
    findMany.mockResolvedValueOnce([row("r1", "sk-first")]);
    await loadProviders(1_000);
    findMany.mockRejectedValueOnce(new Error("Timed out fetching a new connection from the connection pool"));
    expect((await loadProviders(40_000)).map((current) => current.id)).toEqual(["r1"]);
    findMany.mockResolvedValueOnce([row("r2", "sk-second")]);
    expect((await loadProviders(44_000)).map((current) => current.id)).toEqual(["r2"]);
  });

  it("reads the list again after 30 seconds or after a change in the admin", async () => {
    findMany.mockResolvedValue([row("r1", "sk-first")]);
    await loadProviders(1_000);
    await loadProviders(20_000);
    expect(findMany).toHaveBeenCalledTimes(1);
    await loadProviders(40_000);
    expect(findMany).toHaveBeenCalledTimes(2);
    clearProviderCache();
    await loadProviders(41_000);
    expect(findMany).toHaveBeenCalledTimes(3);
  });

  it("says whether some key can answer, with photos or not", async () => {
    expect(await hasAiProvider()).toBe(false);
    clearProviderCache();
    findMany.mockResolvedValue([row("r1", "sk-first", { vision: false })]);
    expect(await hasAiProvider()).toBe(true);
    expect(await hasAiProvider({ vision: true })).toBe(false);
  });
});
