import { gzipSync } from "node:zlib";

import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { POST } from "./route";

import { makeFixTuple, makePayload, testUuid } from "@/features/running/sync/test-fixtures";
import { createFakeRunDb } from "@/features/running/server/test-run-db";

const mocks = vi.hoisted(() => ({ db: null as unknown, userId: null as string | null, profile: null as unknown, profileReads: 0 }));

vi.mock("@/shared/lib/prisma", () => ({
  get prisma() {
    return mocks.db;
  },
}));
vi.mock("@/shared/api/mobile-auth", () => ({
  getMobileCompatibleSession: async () => (mocks.userId ? { user: { id: mocks.userId, email: "runner@example.test" } } : null),
}));

let fake: ReturnType<typeof createFakeRunDb>;

/** The fitness profile of the signed-in user (onboardingPreferences), read for the health-data consent. */
const userTable = {
  findUnique: async () => {
    mocks.profileReads++;
    return { onboardingPreferences: mocks.profile };
  },
};

beforeEach(() => {
  fake = createFakeRunDb();
  mocks.db = { ...fake.db, user: userTable };
  mocks.userId = "user-a";
  mocks.profile = { healthDataConsent: true, weightKg: 70 };
  mocks.profileReads = 0;
});

const post = (body: BodyInit, headers: Record<string, string> = { "content-type": "application/json" }) =>
  POST(new NextRequest("http://localhost/api/running/sync", { method: "POST", body, headers }));

describe("POST /api/running/sync", () => {
  it("answers 401 without a session and writes nothing", async () => {
    mocks.userId = null;
    const response = await post(JSON.stringify({ sessions: [makePayload()], deletions: [] }));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "UNAUTHORIZED" });
    expect(fake.state.sessions).toEqual([]);
  });

  it("stores the runs of the signed-in user and answers per item", async () => {
    const response = await post(JSON.stringify({ sessions: [makePayload()], deletions: [{ id: testUuid(9), revision: 1 }] }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({
      results: [
        { id: testUuid(1), kind: "session", status: "ok", revision: 1 },
        { id: testUuid(9), kind: "deletion", status: "ok", revision: 1 },
      ],
    });
    expect(fake.state.sessions.find((row) => row.id === testUuid(1))).toMatchObject({ userId: "user-a" });
  });

  it("accepts a gzip body", async () => {
    const body = gzipSync(Buffer.from(JSON.stringify({ sessions: [makePayload()], deletions: [] })));
    const response = await post(body, { "content-type": "application/json", "content-encoding": "gzip" });
    expect(response.status).toBe(200);
    expect(fake.state.sessions).toHaveLength(1);
  });

  it("answers 400 for invalid JSON and for a malformed request, without echoing values", async () => {
    expect((await post("{oops")).status).toBe(400);
    const response = await post(JSON.stringify({ sessions: [{ id: "48.8566,2.3522", revision: 1 }], deletions: [] }));
    expect(response.status).toBe(400);
    const text = await response.text();
    expect(text).toContain("INVALID_INPUT");
    expect(text).not.toContain("48.8566");
  });

  it("answers invalid for one bad session without blocking the others", async () => {
    const bad = { ...makePayload({ id: testUuid(2) }), fixes: [makeFixTuple(10, { 3: 91.123 })] };
    const response = await post(JSON.stringify({ sessions: [bad, makePayload()], deletions: [] }));
    expect(response.status).toBe(200);
    const { results } = (await response.json()) as { results: Array<{ id: string; status: string }> };
    expect(results.map((result) => [result.id, result.status])).toEqual([
      [testUuid(2), "invalid"],
      [testUuid(1), "ok"],
    ]);
    expect(JSON.stringify(results)).not.toContain("91.123");
  });

  it("answers 409 and writes nothing when the request names another account than the session", async () => {
    // The client signed in as user-b in this tab, but user-a is signed in (cookies) since a switch in another tab
    const response = await post(JSON.stringify({ sessions: [makePayload()], deletions: [{ id: testUuid(9), revision: 1 }] }), {
      "content-type": "application/json",
      "x-run-owner": "user-b",
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "ACCOUNT_MISMATCH" });
    expect(fake.state.sessions).toEqual([]);

    const invalid = await post(JSON.stringify({ sessions: [], deletions: [] }), { "content-type": "application/json", "x-run-owner": "%E0%A4%A" });
    expect(invalid.status).toBe(409);
  });

  it("accepts a request that names the signed-in account (URI-encoded)", async () => {
    mocks.userId = "user a/é";
    const response = await post(JSON.stringify({ sessions: [makePayload()], deletions: [] }), {
      "content-type": "application/json",
      "x-run-owner": encodeURIComponent("user a/é"),
    });
    expect(response.status).toBe(200);
    expect(fake.state.sessions[0]).toMatchObject({ id: testUuid(1), userId: "user a/é" });
  });

  it("answers 413 above 4 MB and 415 for a body that is not JSON", async () => {
    const huge = JSON.stringify({ sessions: [], deletions: [], padding: "x".repeat(4 * 1024 * 1024) });
    expect((await post(huge)).status).toBe(413);
    expect((await post("{}", { "content-type": "text/plain" })).status).toBe(415);
  });

  it("never lets a body id reach the run of another account", async () => {
    mocks.userId = "user-b";
    await post(JSON.stringify({ sessions: [makePayload({ title: "B" })], deletions: [] }));
    mocks.userId = "user-a";
    const response = await post(JSON.stringify({ sessions: [makePayload({ revision: 7, title: "A" })], deletions: [{ id: testUuid(1), revision: 8 }] }));
    const { results } = (await response.json()) as { results: Array<{ status: string; revision: number | null }> };
    expect(results).toEqual([
      { id: testUuid(1), kind: "session", status: "not_found", revision: null },
      { id: testUuid(1), kind: "deletion", status: "not_found", revision: null },
    ]);
    expect(fake.state.sessions[0]).toMatchObject({ userId: "user-b", title: "B", deletedAt: null });
  });

  it("stores the runs without any copy of the weight while the health-data consent is withdrawn", async () => {
    mocks.profile = { healthDataConsent: false, weightKg: null };
    const response = await post(JSON.stringify({ sessions: [makePayload()], deletions: [] }));
    expect(response.status).toBe(200);
    const row = fake.state.sessions.find((candidate) => candidate.id === testUuid(1));
    expect(row).toMatchObject({ weightKg: null, activeKcal: 350.25, calorieStatus: "estimated" });
    expect(row?.config).toMatchObject({ weightKg: null, weightSource: null });
    expect(row?.summary).toMatchObject({ calories: { weightKg: null, activeKcal: 350.25, status: "estimated" } });

    // Without a profile at all there is no consent either
    mocks.profile = null;
    await post(JSON.stringify({ sessions: [makePayload({ id: testUuid(2) })], deletions: [] }));
    expect(fake.state.sessions.find((candidate) => candidate.id === testUuid(2))).toMatchObject({ weightKg: null });
  });

  it("keeps the weight with the consent, and reads the profile only when runs are uploaded", async () => {
    await post(JSON.stringify({ sessions: [makePayload()], deletions: [] }));
    const row = fake.state.sessions.find((candidate) => candidate.id === testUuid(1));
    expect(row).toMatchObject({ weightKg: 70 });
    expect(row?.config).toMatchObject({ weightKg: 70, weightSource: "profile" });
    expect(mocks.profileReads).toBe(1);
    await post(JSON.stringify({ sessions: [], deletions: [{ id: testUuid(1), revision: 2 }] }));
    expect(mocks.profileReads).toBe(1);
  });

  it("answers 500 without details when the database fails", async () => {
    mocks.db = {
      user: userTable,
      runSession: {
        findUnique: async () => {
          throw new Error("connection to 48.8566 lost");
        },
      },
    };
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await post(JSON.stringify({ sessions: [makePayload()], deletions: [] }));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "INTERNAL_SERVER_ERROR" });
    expect(JSON.stringify(errors.mock.calls)).not.toContain("48.8566");
    errors.mockRestore();
  });
});
