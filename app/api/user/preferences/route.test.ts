import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { PUT } from "./route";

import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";

const mocks = vi.hoisted(() => ({
  prisma: { user: { findUnique: vi.fn(), update: vi.fn() }, $executeRaw: vi.fn(), $transaction: vi.fn() },
  userId: null as string | null,
}));
// Hoisted above the imports by vitest
vi.mock("@/shared/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/shared/api/mobile-auth", () => ({
  getMobileCompatibleSession: async () => (mocks.userId ? { user: { id: mocks.userId, email: "member@example.test" } } : null),
}));

// What the mobile app sends today (no consent key, no training profile)
const MOBILE_BODY = { goals: ["build_muscle"], fitnessLevel: "beginner", equipment: ["dumbbell"], muscles: ["chest"], duration: 45, weeklyFrequency: 3 };
const BODY_DATA = { sex: "female", birthYear: 1994, heightCm: 168, weightKg: 61.5 };
const NO_BODY_DATA = { sex: null, birthYear: null, heightCm: null, weightKg: null };

const put = (body: unknown) =>
  PUT(new NextRequest("http://localhost/api/user/preferences", { method: "PUT", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));
const stored = () => mocks.prisma.user.update.mock.calls[0][0].data.onboardingPreferences as Record<string, unknown>;
const scrubbedUsers = () => mocks.prisma.$executeRaw.mock.calls.map(([query]) => (query as { values: unknown[] }).values);

beforeEach(() => {
  mocks.userId = "user-a";
  mocks.prisma.user.findUnique.mockReset().mockResolvedValue({ onboardingPreferences: { accountType: "individual", disciplines: ["boxing"] } });
  mocks.prisma.user.update.mockReset().mockResolvedValue({});
  mocks.prisma.$executeRaw.mockReset().mockResolvedValue(0);
  mocks.prisma.$transaction.mockReset().mockImplementation(async (operations: unknown[]) => Promise.all(operations));
});

describe("PUT /api/user/preferences", () => {
  it("answers 401 without a session and 400 for an invalid body, storing nothing", async () => {
    mocks.userId = null;
    expect((await put(MOBILE_BODY)).status).toBe(401);
    mocks.userId = "user-a";
    expect((await put({ ...MOBILE_BODY, weeklyFrequency: 9 })).status).toBe(400);
    expect(mocks.prisma.user.update).not.toHaveBeenCalled();
  });

  it("stores the body data with the consent, keeps the stored keys and answers { success: true }", async () => {
    const response = await put({ ...MOBILE_BODY, ...BODY_DATA, healthDataConsent: true });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    expect(mocks.prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "user-a" } }));
    expect(stored()).toEqual({ accountType: "individual", disciplines: ["boxing"], ...MOBILE_BODY, ...BODY_DATA, healthDataConsent: true });
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
    expect(mocks.prisma.$executeRaw).not.toHaveBeenCalled();
  });

  it("does not store the body data without the consent, and takes the weight out of the runs", async () => {
    expect((await put({ ...MOBILE_BODY, ...BODY_DATA })).status).toBe(200);
    expect(stored()).toMatchObject({ ...MOBILE_BODY, ...NO_BODY_DATA });
    expect(mocks.prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(scrubbedUsers()).toEqual([["user-a"]]);
  });

  it("clears the stored body data when the consent is withdrawn", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: { ...MOBILE_BODY, ...BODY_DATA, healthDataConsent: true } });
    await put({ ...MOBILE_BODY, healthDataConsent: false });
    expect(stored()).toMatchObject({ ...NO_BODY_DATA, healthDataConsent: false });
    expect(scrubbedUsers()).toEqual([["user-a"]]);
  });

  it("follows the stored consent when the client does not send the key", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: { healthDataConsent: true, weightKg: 70 } });
    await put({ ...MOBILE_BODY, heightCm: 180 });
    expect(stored()).toMatchObject({ healthDataConsent: true, heightCm: 180, weightKg: 70 });
    expect(mocks.prisma.$executeRaw).not.toHaveBeenCalled();

    mocks.prisma.user.update.mockClear();
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: { healthDataConsent: false } });
    await put({ ...MOBILE_BODY, heightCm: 180 });
    expect(stored()).toMatchObject({ healthDataConsent: false, ...NO_BODY_DATA });
  });

  it("never changes the account type: the stored one stays", async () => {
    expect((await put({ ...MOBILE_BODY, accountType: "coach" })).status).toBe(200);
    expect(stored().accountType).toBe("individual");

    mocks.prisma.user.update.mockClear();
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: null });
    await put({ ...MOBILE_BODY, accountType: "coach" });
    expect(stored()).not.toHaveProperty("accountType");
    expect(parseFitnessProfile(stored()).accountType).toBe("individual");

    mocks.prisma.user.update.mockClear();
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: { accountType: "coach" } });
    await put({ ...MOBILE_BODY, accountType: "individual" });
    expect(stored().accountType).toBe("coach");
  });
});
