import { describe, expect, it } from "vitest";

import { decryptApiKey, encryptApiKey } from "./key-crypto.server";

const SECRET = "test-secret-for-the-ai-keys";

describe("AI key encryption", () => {
  it("gives the key back, never stores it in clear, and draws a new IV each time", () => {
    const key = "sk-test-1234567890abcdef";
    const first = encryptApiKey(key, SECRET);
    const second = encryptApiKey(key, SECRET);
    expect(first).toMatch(/^v1:/);
    expect(first).not.toContain(key);
    expect(first).not.toBe(second);
    expect(decryptApiKey(first, SECRET)).toBe(key);
    expect(decryptApiKey(second, SECRET)).toBe(key);
  });

  it("refuses another secret, an altered value and an unknown format", () => {
    const stored = encryptApiKey("sk-test-1234567890abcdef", SECRET);
    expect(() => decryptApiKey(stored, "another-secret")).toThrow();
    const bytes = Buffer.from(stored.slice(3), "base64");
    bytes[bytes.length - 1] ^= 1;
    expect(() => decryptApiKey(`v1:${bytes.toString("base64")}`, SECRET)).toThrow();
    expect(() => decryptApiKey("sk-test-1234567890abcdef", SECRET)).toThrow("Unknown key format");
  });
});
