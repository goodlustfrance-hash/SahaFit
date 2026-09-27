import { beforeEach, describe, expect, it } from "vitest";
import { memoryAdapter } from "better-auth/adapters/memory";
import { betterAuth } from "better-auth";

import { createPasswordHasher, isLegacyPasswordHash, legacyPasswordHash, upgradeLegacyPasswordOnSignIn } from "./password-hash";

const SECRET = "test-secret-for-password-hashes-0123456789";
const SCRYPT_FORMAT = /^[0-9a-f]{32}:[0-9a-f]{128}$/;
const hasher = createPasswordHasher(SECRET);

describe("createPasswordHasher", () => {
  it("hashes new passwords with scrypt and a salt of their own", async () => {
    const first = await hasher.hash("Password123!");
    const second = await hasher.hash("Password123!");
    expect(first).toMatch(SCRYPT_FORMAT);
    expect(second).not.toBe(first);
    expect(isLegacyPasswordHash(first)).toBe(false);
    expect(await hasher.verify({ hash: first, password: "Password123!" })).toBe(true);
    expect(await hasher.verify({ hash: second, password: "Password123!" })).toBe(true);
  });

  it("rejects a wrong password on a scrypt hash", async () => {
    const hash = await hasher.hash("Password123!");
    expect(await hasher.verify({ hash, password: "password123!" })).toBe(false);
    expect(await hasher.verify({ hash, password: "" })).toBe(false);
  });

  it("accepts the right password on a legacy sha256 hash", async () => {
    const hash = legacyPasswordHash("Password123!", SECRET);
    expect(isLegacyPasswordHash(hash)).toBe(true);
    expect(await hasher.verify({ hash, password: "Password123!" })).toBe(true);
  });

  it("rejects a wrong password, or another secret, on a legacy hash", async () => {
    const hash = legacyPasswordHash("Password123!", SECRET);
    expect(await hasher.verify({ hash, password: "Password124!" })).toBe(false);
    expect(await createPasswordHasher("another-secret").verify({ hash, password: "Password123!" })).toBe(false);
  });

  it("treats a damaged hash as a wrong password instead of throwing", async () => {
    for (const hash of ["", "abc", "zz:yy", `${"a".repeat(32)}:${"b".repeat(10)}`, "A".repeat(64)]) {
      expect(await hasher.verify({ hash, password: "Password123!" })).toBe(false);
    }
  });
});

describe("sign-in with a legacy hash", () => {
  type Row = Record<string, unknown>;
  let db: { user: Row[]; session: Row[]; account: Row[]; verification: Row[] };

  const auth = () =>
    betterAuth({
      secret: SECRET,
      baseURL: "http://localhost:3000",
      database: memoryAdapter(db),
      emailAndPassword: { enabled: true, password: hasher },
      hooks: { after: upgradeLegacyPasswordOnSignIn },
      logger: { disabled: true },
    });

  const storedPassword = (userId: string) => db.account.find((account) => account.userId === userId && account.providerId === "credential")?.password as string;

  function seedMember(id: string, email: string, password: string) {
    const now = new Date();
    db.user.push({ id, email, name: "Lina", emailVerified: true, createdAt: now, updatedAt: now });
    db.account.push({ id: `acc-${id}`, userId: id, accountId: id, providerId: "credential", password, createdAt: now, updatedAt: now });
  }

  beforeEach(() => {
    db = { user: [], session: [], account: [], verification: [] };
  });

  it("signs in and rewrites the account's hash as scrypt, then signs in with the new hash", async () => {
    seedMember("u1", "lina@test.fr", legacyPasswordHash("Password123!", SECRET));
    // Another member with the same password keeps their own row until they sign in
    seedMember("u2", "sam@test.fr", legacyPasswordHash("Password123!", SECRET));

    const result = await auth().api.signInEmail({ body: { email: "lina@test.fr", password: "Password123!" } });
    expect(result.user.id).toBe("u1");

    const upgraded = storedPassword("u1");
    expect(upgraded).toMatch(SCRYPT_FORMAT);
    expect(await hasher.verify({ hash: upgraded, password: "Password123!" })).toBe(true);
    expect(storedPassword("u2")).toBe(legacyPasswordHash("Password123!", SECRET));

    const again = await auth().api.signInEmail({ body: { email: "lina@test.fr", password: "Password123!" } });
    expect(again.user.id).toBe("u1");
    expect(storedPassword("u1")).toBe(upgraded);
  }, 20_000);

  it("refuses a wrong password and leaves the legacy hash as it was", async () => {
    const legacy = legacyPasswordHash("Password123!", SECRET);
    seedMember("u1", "lina@test.fr", legacy);
    await expect(auth().api.signInEmail({ body: { email: "lina@test.fr", password: "wrong-password" } })).rejects.toMatchObject({
      body: { code: "INVALID_EMAIL_OR_PASSWORD" },
    });
    expect(storedPassword("u1")).toBe(legacy);
    expect(db.session).toHaveLength(0);
  }, 20_000);

  it("stores scrypt hashes for new accounts", async () => {
    await auth().api.signUpEmail({ body: { email: "new@test.fr", password: "Password123!", name: "New" } });
    const user = db.user.find((row) => row.email === "new@test.fr");
    expect(storedPassword(user?.id as string)).toMatch(SCRYPT_FORMAT);
  }, 20_000);
});
