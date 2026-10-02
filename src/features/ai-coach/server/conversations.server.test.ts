import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AI_PROVIDER_DISCLOSED_AT, hasConsented, recordConsent } from "./conversations.server";

const mocks = vi.hoisted(() => ({
  contexts: new Map<string, { consentAt: Date | null }>(),
}));

interface ConsentUpsert {
  where: { userId: string };
  create: { consentAt: Date };
  update: { consentAt: Date };
}

vi.mock("@/shared/lib/prisma", () => ({
  prisma: {
    aiMemberContext: {
      findUnique: async ({ where }: { where: { userId: string } }) => mocks.contexts.get(where.userId) ?? null,
      upsert: async ({ where, create, update }: ConsentUpsert) => {
        const existing = mocks.contexts.get(where.userId);
        mocks.contexts.set(where.userId, existing ? { ...existing, ...update } : { consentAt: create.consentAt });
      },
    },
  },
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-03T09:00:00Z"));
  mocks.contexts.clear();
  mocks.contexts.set("before-disclosure", { consentAt: new Date("2026-09-15T08:00:00Z") });
  mocks.contexts.set("after-disclosure", { consentAt: new Date("2026-10-05T08:00:00Z") });
  mocks.contexts.set("memory-only", { consentAt: null });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("hasConsented", () => {
  it("counts only a consent given to the card that names the AI provider", async () => {
    expect(await hasConsented("after-disclosure")).toBe(true);
    // Accepted the card without Anthropic: sees the new card once more
    expect(await hasConsented("before-disclosure")).toBe(false);
    expect(await hasConsented("memory-only")).toBe(false);
    expect(await hasConsented("never-opened")).toBe(false);
  });

  it("counts a consent given exactly at the disclosure date", async () => {
    mocks.contexts.set("on-the-day", { consentAt: new Date(AI_PROVIDER_DISCLOSED_AT) });
    expect(await hasConsented("on-the-day")).toBe(true);
  });

  it("lets a member who accepted the old card accept the new one", async () => {
    await recordConsent("before-disclosure");
    expect(await hasConsented("before-disclosure")).toBe(true);
    await recordConsent("never-opened");
    expect(await hasConsented("never-opened")).toBe(true);
  });
});
