import * as z4 from "zod/v4";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { extractJson, generateJson, jsonSchemaOf } from "./structured.server";
import { clearProviderCache } from "./providers.server";
import { encryptApiKey } from "./key-crypto.server";

const { findMany, update } = vi.hoisted(() => ({ findMany: vi.fn(), update: vi.fn() }));
// Hoisted above the imports by vitest
vi.mock("@/shared/lib/prisma", () => ({ prisma: { aiProviderKey: { findMany, update } } }));

const dishSchema = z4.object({ name: z4.string(), kcal: z4.number().int().min(0) });

describe("extractJson", () => {
  it("finds the JSON alone, in a ``` block or inside a sentence", () => {
    expect(extractJson("{\"name\":\"Salade\",\"kcal\":320}")).toEqual({ name: "Salade", kcal: 320 });
    expect(extractJson("```json\n{\"name\":\"Salade\",\"kcal\":320}\n```")).toEqual({ name: "Salade", kcal: 320 });
    expect(extractJson("Voici : {\"name\":\"Salade\",\"kcal\":320}. Bon appétit")).toEqual({ name: "Salade", kcal: 320 });
  });

  it("reports an answer without JSON as unusable", () => {
    expect(() => extractJson("Je ne peux pas.")).toThrow(expect.objectContaining({ reason: "bad_output" }));
    expect(() => extractJson("{ pas du json }")).toThrow(expect.objectContaining({ reason: "bad_output" }));
  });
});

describe("jsonSchemaOf", () => {
  it("gives the JSON Schema without the $schema key", () => {
    const schema = jsonSchemaOf(dishSchema);
    expect(schema).not.toHaveProperty("$schema");
    expect(schema).toMatchObject({ type: "object", required: ["name", "kcal"] });
  });
});

describe("generateJson with OpenAI-compatible keys", () => {
  const row = (id: string, kind: string, apiKey: string, vision = true) => ({
    id,
    kind,
    label: null,
    model: `${kind}-model`,
    apiKeyCipher: encryptApiKey(apiKey, "test-secret"),
    vision,
  });
  const reply = (content: string) =>
    Response.json({ choices: [{ message: { content }, finish_reason: "stop" }], usage: { prompt_tokens: 50, completion_tokens: 10 } });

  beforeEach(() => {
    vi.stubEnv("AI_KEYS_SECRET", "test-secret");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    clearProviderCache();
    update.mockReset().mockResolvedValue({});
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("moves to the next key when an answer does not follow the schema, and sends the photo as an image", async () => {
    findMany.mockResolvedValue([row("k1", "mistral", "sk-one"), row("k2", "openai", "sk-two")]);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(reply("{\"name\":\"Salade\",\"kcal\":\"beaucoup\"}"))
      .mockResolvedValueOnce(reply("```json\n{\"name\":\"Salade\",\"kcal\":320}\n```"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await generateJson({
      purpose: "test",
      system: "Estimate the dish.",
      text: "Photo du plat",
      images: [{ mediaType: "image/jpeg", data: "AAAA" }],
      schema: dishSchema,
      maxTokens: 300,
      timeoutMs: 5000,
    });
    expect(result.data).toEqual({ name: "Salade", kcal: 320 });
    expect(result.provider.id).toBe("k2");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const body = JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string);
    expect(fetchMock.mock.calls[1][0]).toBe("https://api.openai.com/v1/chat/completions");
    expect(body.messages[0].content).toContain("\"kcal\"");
    expect(body.messages[1].content).toEqual([
      { type: "image_url", image_url: { url: "data:image/jpeg;base64,AAAA" } },
      { type: "text", text: "Photo du plat" },
    ]);
    expect(body.response_format.type).toBe("json_schema");
  });

  it("never sends a refused request to another key", async () => {
    findMany.mockResolvedValue([row("k1", "openai", "sk-one"), row("k2", "mistral", "sk-two")]);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ choices: [{ message: { content: null, refusal: "I can't help with that." }, finish_reason: "stop" }] }),
      );
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      generateJson({ purpose: "test", system: "s", text: "t", schema: dishSchema, maxTokens: 300, timeoutMs: 5000 }),
    ).rejects.toMatchObject({ reason: "refused" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never sends a photo to a key that does not read photos", async () => {
    findMany.mockResolvedValue([row("k1", "deepseek", "sk-one", false)]);
    vi.stubGlobal("fetch", vi.fn());
    await expect(
      generateJson({
        purpose: "test",
        system: "s",
        text: "t",
        images: [{ mediaType: "image/png", data: "AAAA" }],
        schema: dishSchema,
        maxTokens: 300,
        timeoutMs: 5000,
      }),
    ).rejects.toMatchObject({ reason: "auth" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
