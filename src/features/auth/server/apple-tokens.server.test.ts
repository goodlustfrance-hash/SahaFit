import { generateKeyPairSync, verify } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

const prisma = vi.hoisted(() => ({
  account: { findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn() },
}));
const env = vi.hoisted(() => ({
  APPLE_TEAM_ID: undefined as string | undefined,
  APPLE_KEY_ID: undefined as string | undefined,
  APPLE_PRIVATE_KEY: undefined as string | undefined,
}));
vi.mock("@/shared/lib/prisma", () => ({ prisma }));
vi.mock("@/env", () => ({ env }));

import { appleClientSecret, keepAppleRefreshToken, normalizePrivateKey, revokeAppleTokens } from "./apple-tokens.server";

const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
/** An id_token as Apple's token endpoint sends it (only its claims are read). */
const idToken = (sub: string) => `${Buffer.from("{}").toString("base64url")}.${Buffer.from(JSON.stringify({ sub })).toString("base64url")}.sig`;
const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  env.APPLE_TEAM_ID = "TEAM123456";
  env.APPLE_KEY_ID = "KEY1234567";
  env.APPLE_PRIVATE_KEY = pem;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("normalizePrivateKey", () => {
  it("keeps a full PEM, with real or escaped line breaks", () => {
    expect(normalizePrivateKey(pem)).toBe(pem.trim());
    expect(normalizePrivateKey(pem.trim().replace(/\n/g, "\\n"))).toBe(pem.trim());
  });

  it("wraps the base64 body alone in PEM lines", () => {
    const body = pem.replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, "");
    expect(normalizePrivateKey(body)).toBe(pem.trim());
  });
});

describe("appleClientSecret", () => {
  it("is a 5-minute ES256 JWT of the team for the app, signed with the key", () => {
    const secret = appleClientSecret(Date.UTC(2026, 9, 4, 12, 0, 0))!;
    const [header, payload, signature] = secret.split(".");
    expect(decode(header)).toEqual({ alg: "ES256", kid: "KEY1234567" });
    expect(decode(payload)).toEqual({
      iss: "TEAM123456",
      iat: 1791115200,
      exp: 1791115500,
      aud: "https://appleid.apple.com",
      sub: "com.software4u.sahafit",
    });
    const valid = verify("sha256", Buffer.from(`${header}.${payload}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url"));
    expect(valid).toBe(true);
  });

  it("is null while the key is not fully set", () => {
    env.APPLE_KEY_ID = " ";
    expect(appleClientSecret()).toBeNull();
  });
});

describe("keepAppleRefreshToken", () => {
  it("trades the code for a refresh token kept on the member's Apple account", async () => {
    prisma.account.findFirst.mockResolvedValue({ id: "acc1", accountId: "001234.abcd" });
    const fetchMock = answer({ refresh_token: "r-token", id_token: idToken("001234.abcd") });
    vi.stubGlobal("fetch", fetchMock);

    await expect(keepAppleRefreshToken("u1", "c-code-0123456789")).resolves.toBe("kept");

    expect(prisma.account.findFirst).toHaveBeenCalledWith({ where: { userId: "u1", providerId: "apple" }, select: { id: true, accountId: true } });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://appleid.apple.com/auth/token");
    const form = new URLSearchParams(init.body as URLSearchParams);
    expect(form.get("client_id")).toBe("com.software4u.sahafit");
    expect(form.get("code")).toBe("c-code-0123456789");
    expect(form.get("grant_type")).toBe("authorization_code");
    expect(form.get("client_secret")?.split(".")).toHaveLength(3);
    expect(prisma.account.update).toHaveBeenCalledWith({ where: { id: "acc1" }, data: { refreshToken: "r-token" } });
  });

  it("keeps nothing for a code of another Apple account", async () => {
    prisma.account.findFirst.mockResolvedValue({ id: "acc1", accountId: "001234.abcd" });
    vi.stubGlobal("fetch", answer({ refresh_token: "r-token", id_token: idToken("009999.other") }));
    await expect(keepAppleRefreshToken("u1", "c-code-0123456789")).resolves.toBe("refused");
    expect(prisma.account.update).not.toHaveBeenCalled();
  });

  it("keeps nothing when Apple refuses the code", async () => {
    prisma.account.findFirst.mockResolvedValue({ id: "acc1", accountId: "001234.abcd" });
    vi.stubGlobal("fetch", answer({ error: "invalid_grant" }, 400));
    await expect(keepAppleRefreshToken("u1", "c-code-0123456789")).resolves.toBe("refused");
    expect(prisma.account.update).not.toHaveBeenCalled();
  });

  it("asks nothing of Apple without the key or without an Apple account", async () => {
    const fetchMock = answer({});
    vi.stubGlobal("fetch", fetchMock);
    prisma.account.findFirst.mockResolvedValue(null);
    await expect(keepAppleRefreshToken("u1", "c-code-0123456789")).resolves.toBe("no_apple_account");
    env.APPLE_PRIVATE_KEY = undefined;
    await expect(keepAppleRefreshToken("u1", "c-code-0123456789")).resolves.toBe("not_configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("revokeAppleTokens", () => {
  it("revokes each refresh token kept for the member", async () => {
    prisma.account.findMany.mockResolvedValue([{ refreshToken: "r1" }, { refreshToken: "r2" }]);
    const fetchMock = answer({});
    vi.stubGlobal("fetch", fetchMock);

    await expect(revokeAppleTokens("u1")).resolves.toBe(2);

    expect(prisma.account.findMany).toHaveBeenCalledWith({
      where: { userId: "u1", providerId: "apple", refreshToken: { not: null } },
      select: { refreshToken: true },
    });
    const calls = fetchMock.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(calls.map(([url]) => url)).toEqual(["https://appleid.apple.com/auth/revoke", "https://appleid.apple.com/auth/revoke"]);
    const form = new URLSearchParams(calls[1][1].body as URLSearchParams);
    expect(form.get("token")).toBe("r2");
    expect(form.get("token_type_hint")).toBe("refresh_token");
  });

  it("never throws: Apple down or refusing does not stop the deletion", async () => {
    prisma.account.findMany.mockResolvedValue([{ refreshToken: "r1" }]);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    await expect(revokeAppleTokens("u1")).resolves.toBe(0);
    vi.stubGlobal("fetch", answer({}, 400));
    await expect(revokeAppleTokens("u1")).resolves.toBe(0);
    errors.mockRestore();
  });

  it("asks nothing of Apple when no token is kept or the key is not set", async () => {
    const fetchMock = answer({});
    vi.stubGlobal("fetch", fetchMock);
    prisma.account.findMany.mockResolvedValue([]);
    await expect(revokeAppleTokens("u1")).resolves.toBe(0);
    prisma.account.findMany.mockResolvedValue([{ refreshToken: "r1" }]);
    env.APPLE_TEAM_ID = undefined;
    await expect(revokeAppleTokens("u1")).resolves.toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
