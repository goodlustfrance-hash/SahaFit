import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

import AdminFunnelPage from "./page";

import { summarizeFunnel } from "@/features/admin/funnel/model/member-funnel";

const mocks = vi.hoisted(() => ({
  role: "admin" as string,
  userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
  getMemberFunnel: vi.fn(),
  getUsageTotals: vi.fn(),
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect ${path}`);
  }),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": mocks.userAgent }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children: unknown; className?: string }) =>
    createElement("a", { href, className }, children as never),
}));
vi.mock("@/entities/user/model/get-server-session-user", () => ({ serverRequiredUser: async () => ({ id: "admin-1", role: mocks.role }) }));
vi.mock("@/features/admin/funnel/server/member-funnel.server", () => ({
  getMemberFunnel: mocks.getMemberFunnel,
  getUsageTotals: mocks.getUsageTotals,
}));

const render = async (period?: string) =>
  renderToStaticMarkup(await AdminFunnelPage({ searchParams: Promise.resolve(period ? { period } : {}) }));

beforeEach(() => {
  mocks.role = "admin";
  mocks.userAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
  mocks.getMemberFunnel.mockReset().mockResolvedValue(
    summarizeFunnel({
      members: [
        { id: "a", emailVerified: true, profileComplete: true },
        { id: "b", emailVerified: false, profileComplete: false },
      ],
      firsts: new Map([["a", { module: "hiit", returned: true }]]),
      trial: new Set(["a"]),
      paying: new Set<string>(),
      coachAi: new Set<string>(),
      chefAi: new Set<string>(),
    }),
  );
  mocks.getUsageTotals.mockReset().mockResolvedValue([
    { event: "visit", label: "instagram", count: 12 },
    { event: "signup", label: "apple", count: 1 },
    { event: "guest_start", label: "builder", count: 3 },
    { event: "guest_finish", label: "builder", count: 2 },
  ]);
});

describe("admin funnel page", () => {
  it("is for administrators only", async () => {
    mocks.role = "user";
    await expect(render()).rejects.toThrow("redirect /");
    expect(mocks.getMemberFunnel).not.toHaveBeenCalled();
  });

  it("shows the steps, the modules, the counters and the limits of the chosen period", async () => {
    const html = await render("7");
    expect(html).toContain("Parcours des membres");
    expect(html).toContain("1re activité terminée");
    expect(html).toContain("50 %");
    expect(html).toContain("HIIT / Tabata");
    expect(html).toContain("instagram");
    expect(html).toContain("Apple");
    expect(html).toContain("3 commencées · 2 terminées");
    expect(html).toContain("vidéos guidées et la mesure du pouls");
    expect(html).toContain("Les comptes supprimés");
    expect(html).toContain("href=\"/admin/billing\"");
    // The chosen period is the highlighted chip
    expect(html).toMatch(/href="\/admin\/funnel\?period=7" class="[^"]* bg-amber-500 /);
    expect(html).not.toMatch(/href="\/admin\/funnel\?period=30" class="[^"]* bg-amber-500 /);
  });

  it("says the migration is missing when the counters cannot be read", async () => {
    mocks.getUsageTotals.mockResolvedValue(null);
    const html = await render();
    expect(html).toContain("node scripts/migrate-neon.mjs");
  });

  it("names neither the website's payments nor Stripe in the iPhone app", async () => {
    mocks.userAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 SahaFitApp/ios SahaFitBuild/7";
    const html = await render();
    expect(html).not.toContain("/admin/billing");
    expect(html).not.toMatch(/stripe|android/i);
  });
});
