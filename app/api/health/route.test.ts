import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "./route";

const mocks = vi.hoisted(() => ({ prisma: { $queryRaw: vi.fn() } }));
// Hoisted above the imports by vitest
vi.mock("@/shared/lib/prisma", () => ({ prisma: mocks.prisma }));

const get = (query = "") => GET(new Request(`http://localhost/api/health${query}`));

beforeEach(() => {
  mocks.prisma.$queryRaw.mockReset().mockResolvedValue([{ "?column?": 1 }]);
  vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "0123456789abcdef0123456789abcdef01234567");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("GET /api/health", () => {
  it("answers ok with the time and the short commit, never cached, without touching the database", async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body).toEqual({ status: "ok", time: expect.any(String), commit: "0123456" });
    expect(new Date(body.time).toISOString()).toBe(body.time);
    expect(mocks.prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it("leaves the commit out when Vercel does not give it (local run)", async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "");
    expect(await (await get()).json()).toEqual({ status: "ok", time: expect.any(String) });
  });

  it("only checks the database for db=1 exactly", async () => {
    await get("?db=0");
    await get("?db=true");
    expect(mocks.prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it("runs SELECT 1 with db=1 and answers ok", async () => {
    const response = await get("?db=1");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok", db: "ok", time: expect.any(String), commit: "0123456" });
    expect(mocks.prisma.$queryRaw).toHaveBeenCalledTimes(1);
    const [strings] = mocks.prisma.$queryRaw.mock.calls[0];
    expect(strings.join("")).toBe("SELECT 1");
  });

  it("answers 503 without any detail when the database fails", async () => {
    mocks.prisma.$queryRaw.mockRejectedValue(new Error("password authentication failed for user neondb_owner at ep-secret"));
    const response = await get("?db=1");
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ status: "error", db: "error", time: expect.any(String), commit: "0123456" });
    expect(text).not.toMatch(/password|neondb|ep-secret/);
  });

  it("answers 503 after 3 seconds when the database does not answer", async () => {
    vi.useFakeTimers();
    mocks.prisma.$queryRaw.mockReturnValue(new Promise(() => {}));
    const pending = get("?db=1");
    await vi.advanceTimersByTimeAsync(2_999);
    let settled = false;
    void pending.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const response = await pending;
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ status: "error", db: "error" });
  });
});
