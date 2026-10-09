import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  userCount: vi.fn(),
  webCount: vi.fn(),
  appCount: vi.fn(),
  isPushConfigured: vi.fn(),
  isNativePushConfigured: vi.fn(),
  env: { SMTP_HOST: "smtp.example.com" as string | undefined },
}));

vi.mock("@/shared/lib/prisma", () => ({
  prisma: {
    user: { count: mocks.userCount },
    pushSubscription: { count: mocks.webCount },
    nativePushToken: { count: mocks.appCount },
  },
}));
vi.mock("@/features/push/server/push.server", () => ({
  isPushConfigured: mocks.isPushConfigured,
  isNativePushConfigured: mocks.isNativePushConfigured,
}));
vi.mock("@/env", () => ({ env: mocks.env }));

import { announcementAudience } from "./announcement-audience.server";

const NOW = new Date("2026-10-09T10:00:00.000Z");
const NOT_BANNED = { OR: [{ banned: null }, { banned: false }, { banExpires: { lt: NOW } }] };

beforeEach(() => {
  // members, push members, e-mail (verified), e-mail (unverified): in the order of the calls
  mocks.userCount.mockReset().mockResolvedValueOnce(1250).mockResolvedValueOnce(310).mockResolvedValueOnce(42).mockResolvedValueOnce(3);
  mocks.webCount.mockReset().mockResolvedValue(200);
  mocks.appCount.mockReset().mockResolvedValue(150);
  mocks.isPushConfigured.mockReset().mockReturnValue(true);
  mocks.isNativePushConfigured.mockReset().mockReturnValue(false);
  mocks.env.SMTP_HOST = "smtp.example.com";
});

describe("announcementAudience", () => {
  it("counts the members, the devices and the e-mail opt-ins, and what is configured", async () => {
    expect(await announcementAudience(NOW)).toEqual({
      members: 1250,
      pushMembers: 310,
      pushDevices: { web: 200, app: 150 },
      emailMembers: 42,
      emailUnverified: 3,
      configured: { webPush: true, appPush: false, email: true },
    });
  });

  it("uses the sending's own rules: no banned account, a device for the push, opted in and confirmed for the e-mail", async () => {
    await announcementAudience(NOW);
    expect(mocks.userCount.mock.calls.map(([args]) => args.where)).toEqual([
      NOT_BANNED,
      { AND: [NOT_BANNED, { OR: [{ pushSubscriptions: { some: {} } }, { nativePushTokens: { some: {} } }] }] },
      { AND: [NOT_BANNED, { newsEmailOptIn: true, emailVerified: true }] },
      { AND: [NOT_BANNED, { newsEmailOptIn: true, emailVerified: false }] },
    ]);
    expect(mocks.webCount).toHaveBeenCalledWith({ where: { user: NOT_BANNED } });
    expect(mocks.appCount).toHaveBeenCalledWith({ where: { user: NOT_BANNED } });
  });

  it("says when no e-mail server is set", async () => {
    mocks.env.SMTP_HOST = undefined;
    expect((await announcementAudience(NOW)).configured.email).toBe(false);
  });
});
