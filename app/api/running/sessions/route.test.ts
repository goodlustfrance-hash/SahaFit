import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { DELETE, GET } from "./route";
import { GET as getDetail } from "./[id]/route";
import { GET as getExport } from "../export/route";

import { makeFixTuple, makePayload, makeSummary, T0, testUuid } from "@/features/running/sync/test-fixtures";
import { RUN_SYNC_OWNER_HEADER } from "@/features/running/sync/run-sync.schema";
import { createFakeRunDb } from "@/features/running/server/test-run-db";
import { applySyncRequest } from "@/features/running/server/run-sessions.server";

const mocks = vi.hoisted(() => ({ db: null as unknown, userId: null as string | null }));

vi.mock("@/shared/lib/prisma", () => ({
  get prisma() {
    return mocks.db;
  },
}));
vi.mock("@/shared/api/mobile-auth", () => ({
  getMobileCompatibleSession: async () => (mocks.userId ? { user: { id: mocks.userId, email: "runner@example.test" } } : null),
}));

const DAY = 86_400_000;
let fake: ReturnType<typeof createFakeRunDb>;

beforeEach(async () => {
  fake = createFakeRunDb(() => new Date(T0 + 10 * DAY));
  mocks.db = fake.db;
  mocks.userId = "user-a";
  const run = (n: number, days: number, extra: Parameters<typeof makePayload>[0] = {}) =>
    makePayload({ id: testUuid(n), summary: makeSummary({ startedAt: T0 + days * DAY }), ...extra });
  const treadmill = { mode: "treadmill" as const, config: { ...makePayload().config, mode: "treadmill" as const } };
  await applySyncRequest(fake.db, "user-a", { sessions: [run(1, 0, { fixes: [makeFixTuple(10)] }), run(2, 2, treadmill), run(3, 4)], deletions: [] }, new Date());
  await applySyncRequest(fake.db, "user-b", { sessions: [run(4, 1)], deletions: [] }, new Date());
});

const request = (url: string, method = "GET", headers: Record<string, string> = {}) => new NextRequest(`http://localhost${url}`, { method, headers });

describe("GET /api/running/sessions", () => {
  it("lists the runs of the signed-in user with filters", async () => {
    const response = await GET(request("/api/running/sessions"));
    expect(response.status).toBe(200);
    const { sessions } = (await response.json()) as { sessions: Array<{ id: string }> };
    expect(sessions.map((session) => session.id)).toEqual([testUuid(3), testUuid(2), testUuid(1)]);

    const filtered = await GET(request(`/api/running/sessions?from=${T0 + DAY}&to=${new Date(T0 + 4 * DAY).toISOString()}&mode=treadmill`));
    expect(((await filtered.json()) as { sessions: Array<{ id: string }> }).sessions.map((session) => session.id)).toEqual([testUuid(2)]);
  });

  it("answers 400 for invalid filters and 401 without a session", async () => {
    expect((await GET(request("/api/running/sessions?from=yesterday"))).status).toBe(400);
    expect((await GET(request("/api/running/sessions?mode=swimming"))).status).toBe(400);
    mocks.userId = null;
    expect((await GET(request("/api/running/sessions"))).status).toBe(401);
  });
});

describe("GET /api/running/sessions/[id]", () => {
  const detail = (id: string) => getDetail(request(`/api/running/sessions/${id}`), { params: Promise.resolve({ id }) });

  it("returns the run with its log", async () => {
    const response = await detail(testUuid(1));
    expect(response.status).toBe(200);
    const { session } = (await response.json()) as { session: { id: string; fixes: unknown[]; events: unknown[] } };
    expect(session.id).toBe(testUuid(1));
    expect(session.fixes).toEqual([makeFixTuple(10)]);
    expect(session.events).toHaveLength(2);
  });

  it("answers 404 for the run of another account and 400 for a malformed id", async () => {
    expect((await detail(testUuid(4))).status).toBe(404);
    expect((await detail("../../etc")).status).toBe(400);
  });
});

describe("DELETE /api/running/sessions", () => {
  it("deletes every run of the signed-in user only", async () => {
    const response = await DELETE(request("/api/running/sessions", "DELETE"));
    expect(await response.json()).toEqual({ deleted: 3 });
    expect(((await (await GET(request("/api/running/sessions"))).json()) as { sessions: unknown[] }).sessions).toEqual([]);
    mocks.userId = "user-b";
    expect(((await (await GET(request("/api/running/sessions"))).json()) as { sessions: unknown[] }).sessions).toHaveLength(1);
  });
});

describe("GET /api/running/export", () => {
  it("streams every run of the user as a JSON attachment", async () => {
    const response = await getExport(request("/api/running/export"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename="sahafit-running-\d{4}-\d{2}-\d{2}\.json"$/);
    const document = JSON.parse(await response.text()) as { sessions: Array<{ id: string }> };
    expect(document.sessions.map((session) => session.id)).toEqual([testUuid(1), testUuid(2), testUuid(3)]);
  });

  it("answers 401 without a session", async () => {
    mocks.userId = null;
    expect((await getExport(request("/api/running/export"))).status).toBe(401);
  });
});

describe("X-Run-Owner on every running route (a tab still showing another account)", () => {
  // The page shows user-b, the cookie is user-a's since an account switch in another tab
  const stale = { [RUN_SYNC_OWNER_HEADER]: "user-b" };
  const own = { [RUN_SYNC_OWNER_HEADER]: encodeURIComponent("user-a") };

  it("answers 409 ACCOUNT_MISMATCH and never lists, shows, exports nor deletes the runs of the signed-in account", async () => {
    const list = await GET(request("/api/running/sessions", "GET", stale));
    expect(list.status).toBe(409);
    expect(await list.json()).toEqual({ error: "ACCOUNT_MISMATCH" });

    const detail = await getDetail(request(`/api/running/sessions/${testUuid(1)}`, "GET", stale), { params: Promise.resolve({ id: testUuid(1) }) });
    expect(detail.status).toBe(409);
    expect(JSON.stringify(await detail.json())).not.toContain(testUuid(1));

    expect((await getExport(request("/api/running/export", "GET", stale))).status).toBe(409);

    const deletion = await DELETE(request("/api/running/sessions", "DELETE", stale));
    expect(deletion.status).toBe(409);
    expect(fake.state.sessions.filter((row) => row.userId === "user-a" && row.deletedAt === null)).toHaveLength(3);
    // A malformed header never matches
    expect((await GET(request("/api/running/sessions", "GET", { [RUN_SYNC_OWNER_HEADER]: "%E0%A4%A" }))).status).toBe(409);
  });

  it("serves the request when the header names the signed-in account, or when there is none (mobile app)", async () => {
    expect((await GET(request("/api/running/sessions", "GET", own))).status).toBe(200);
    expect((await getDetail(request(`/api/running/sessions/${testUuid(1)}`, "GET", own), { params: Promise.resolve({ id: testUuid(1) }) })).status).toBe(200);
    expect((await getExport(request("/api/running/export", "GET", own))).status).toBe(200);
    expect(await (await DELETE(request("/api/running/sessions", "DELETE", own))).json()).toEqual({ deleted: 3 });
  });

  it("checks the session first: 401 without one, whatever the header", async () => {
    mocks.userId = null;
    expect((await GET(request("/api/running/sessions", "GET", stale))).status).toBe(401);
    expect((await DELETE(request("/api/running/sessions", "DELETE", stale))).status).toBe(401);
  });
});
