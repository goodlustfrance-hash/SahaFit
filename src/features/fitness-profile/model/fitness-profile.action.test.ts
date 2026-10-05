import { beforeEach, describe, expect, it, vi } from "vitest";

import { emptyFitnessProfile } from "./fitness-profile.schema";
import { saveFitnessProfileAction } from "./fitness-profile.action";

import type { FitnessProfile } from "./fitness-profile.schema";

const mocks = vi.hoisted(() => ({
  prisma: { user: { findUnique: vi.fn(), update: vi.fn() }, $executeRaw: vi.fn(), $transaction: vi.fn() },
}));

// Hoisted above the imports by vitest. The action client hands back the handler itself: the test calls it with the
// signed-in member as its context
vi.mock("@/shared/api/safe-actions", () => {
  const client = { schema: () => client, action: (handler: unknown) => handler };
  return { authenticatedActionClient: client };
});
vi.mock("@/shared/lib/prisma", () => ({ prisma: mocks.prisma }));

type Handler = (args: { parsedInput: FitnessProfile; ctx: { user: { id: string } } }) => Promise<FitnessProfile>;
const save = (profile: Partial<FitnessProfile>) =>
  (saveFitnessProfileAction as unknown as Handler)({ parsedInput: { ...emptyFitnessProfile, ...profile }, ctx: { user: { id: "user-a" } } });
const stored = () => mocks.prisma.user.update.mock.calls[0][0].data.onboardingPreferences as Record<string, unknown>;

const BODY_DATA = { sex: "female" as const, birthYear: 1994, heightCm: 168, weightKg: 61.5 };

beforeEach(() => {
  mocks.prisma.user.findUnique.mockReset().mockResolvedValue({ onboardingPreferences: { equipment: ["dumbbell"], notificationTime: "08:00" } });
  mocks.prisma.user.update.mockReset().mockResolvedValue({});
  mocks.prisma.$executeRaw.mockReset().mockResolvedValue(0);
  mocks.prisma.$transaction.mockReset().mockImplementation(async (operations: unknown[]) => Promise.all(operations));
});

describe("saveFitnessProfileAction", () => {
  it("stores the body data with the consent, next to the keys of the mobile app", async () => {
    const profile = await save({ ...BODY_DATA, goal: "stay_fit", healthDataConsent: true });
    expect(profile).toMatchObject({ ...BODY_DATA, goal: "stay_fit", healthDataConsent: true });
    expect(stored()).toMatchObject({ ...BODY_DATA, equipment: ["dumbbell"], muscles: [], notificationTime: "08:00", goals: ["stay_fit"] });
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("clears the body data without the consent and takes the weight out of the runs in the same transaction", async () => {
    const profile = await save({ ...BODY_DATA, healthDataConsent: false });
    expect(profile).toMatchObject({ sex: null, birthYear: null, heightCm: null, weightKg: null, healthDataConsent: false });
    expect(stored()).toMatchObject({ sex: null, birthYear: null, heightCm: null, weightKg: null });
    expect(mocks.prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mocks.prisma.$executeRaw.mock.calls.map(([query]) => (query as { values: unknown[] }).values)).toEqual([["user-a"]]);
  });

  it("never makes the account a coach one: a coach plan or an administrator does", async () => {
    const profile = await save({ accountType: "coach" });
    expect(profile.accountType).toBe("individual");
    expect(stored().accountType).toBe("individual");
  });

  it("keeps a coach account a coach one", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: { accountType: "coach" } });
    const profile = await save({ accountType: "individual" });
    expect(profile.accountType).toBe("coach");
  });
});
