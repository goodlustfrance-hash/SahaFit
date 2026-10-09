import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "./route";

import type { Access } from "@/features/billing/model/access";

import { FREE_ACCESS } from "@/features/billing/model/access";

const mocks = vi.hoisted(() => ({
  prisma: { user: { findUnique: vi.fn() }, aiSignal: { count: vi.fn(), findMany: vi.fn() } },
  getAccess: vi.fn(),
  bellFeed: vi.fn(),
  user: null as { id: string; role: string; accountType?: string; locale?: string | null } | null,
}));
// Hoisted above the imports by vitest
vi.mock("@/shared/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/features/billing/server/access.server", () => ({ getAccess: mocks.getAccess }));
vi.mock("@/entities/user/model/get-server-session-user", () => ({ serverAuth: async () => mocks.user }));
vi.mock("@/features/notifications/server/bell.server", () => ({ bellFeed: mocks.bellFeed }));

const COACH_PLAN: Access = {
  tier: "coach_starter",
  premium: true,
  source: "stripe",
  coachPlan: "coach_starter",
  maxStudents: 5,
  subscription: null,
  trialOnly: false,
};

const signal = {
  id: "signal-1",
  kind: "injury",
  severity: "warning",
  status: "open",
  summary: "Douleur au genou",
  updatedAt: new Date("2026-10-01T08:00:00Z"),
  user: { firstName: "Lina", lastName: "B", name: "Lina", email: "lina@example.test" },
};

/** The bell's own part (bell.server.ts has its own tests): one unread announcement */
const FEED = {
  notifications: [],
  announcements: [{ id: "a1", kind: "feature", title: "Nouveau", body: "Texte", lang: "fr", read: false }],
  unread: 1,
};
const NO_FEED = { notifications: [], announcements: [], unread: 0 };

const get = (query = "") => GET(new Request(`http://localhost/api/notifications${query}`));
const bell = async (query?: string) => (await get(query)).json();

beforeEach(() => {
  mocks.prisma.user.findUnique.mockReset();
  mocks.prisma.aiSignal.count.mockReset().mockResolvedValue(1);
  mocks.prisma.aiSignal.findMany.mockReset().mockResolvedValue([signal]);
  mocks.getAccess.mockReset().mockResolvedValue(FREE_ACCESS);
  mocks.bellFeed.mockReset().mockResolvedValue(FEED);
});

describe("GET /api/notifications", () => {
  it("answers 401 without a session", async () => {
    mocks.user = null;
    expect((await get()).status).toBe(401);
    expect(mocks.bellFeed).not.toHaveBeenCalled();
  });

  it("gives a coach with a coach plan the alerts of their students only", async () => {
    mocks.user = { id: "coach-a", role: "user", accountType: "coach" };
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: { accountType: "coach" } });
    mocks.getAccess.mockResolvedValue(COACH_PLAN);
    expect(await bell()).toMatchObject({
      role: "coach",
      open: 1,
      href: "/coach/alerts",
      items: [{ id: "signal-1", member: "Lina B" }],
      unread: 1,
    });
    expect(mocks.prisma.aiSignal.count.mock.calls[0][0].where.AND[0]).toMatchObject({
      audience: "coach_and_admin",
      user: { programEnrollments: { some: { program: { ownerId: "coach-a" } } } },
    });
  });

  it("locks the alerts of a coach account without a coach plan in force", async () => {
    mocks.user = { id: "free-coach", role: "user", accountType: "coach" };
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: { accountType: "coach" } });
    expect(await bell()).toEqual({ role: "coach", locked: true, open: 0, href: "/coach/alerts", items: [], ...FEED });
    expect(mocks.prisma.aiSignal.count).not.toHaveBeenCalled();
    expect(mocks.prisma.aiSignal.findMany).not.toHaveBeenCalled();
  });

  it("reads the account type from the database, not from a session that still says coach", async () => {
    mocks.user = { id: "publisher", role: "user", accountType: "coach" };
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: { accountType: "individual" } });
    mocks.getAccess.mockResolvedValue(COACH_PLAN);
    expect(await bell()).toEqual({ role: "member", open: 0, items: [], ...FEED });
    expect(mocks.prisma.aiSignal.findMany).not.toHaveBeenCalled();
  });

  it("gives a member their notifications and the announcements in the page's language, else the account's", async () => {
    mocks.user = { id: "member-a", role: "user", locale: "es" };
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: { accountType: "individual" } });
    expect(await bell("?locale=ar")).toEqual({ role: "member", open: 0, items: [], ...FEED });
    expect(mocks.bellFeed).toHaveBeenLastCalledWith("member-a", "ar");
    await bell();
    expect(mocks.bellFeed).toHaveBeenLastCalledWith("member-a", "es");
  });

  it("keeps the alerts when the notifications cannot be read", async () => {
    mocks.user = { id: "admin", role: "admin" };
    mocks.bellFeed.mockRejectedValue(new Error("relation does not exist"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await get();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ role: "admin", open: 1, items: [{ id: "signal-1" }], ...NO_FEED });
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });

  it("gives an admin every alert", async () => {
    mocks.user = { id: "admin", role: "admin" };
    expect(await bell()).toMatchObject({ role: "admin", open: 1, href: "/admin/ai-signals", ...FEED });
    expect(mocks.prisma.aiSignal.count.mock.calls[0][0].where).toEqual({ AND: [{}, { status: "open" }] });
  });
});
