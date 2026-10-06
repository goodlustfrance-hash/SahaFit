import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  ownerType: "coach" as string,
  blocked: false,
  student: false,
  students: 0,
  maxStudents: 5 as number | null,
  premium: false,
  invited: false,
}));

vi.mock("@/shared/lib/prisma", () => ({
  prisma: { user: { findUnique: async () => ({ onboardingPreferences: { accountType: mocks.ownerType } }) } },
}));
vi.mock("@/features/coach/model/coach-blocks", () => ({ hasBlocked: async () => mocks.blocked }));
vi.mock("@/features/coach/model/coach-seats", () => ({
  isStudentOf: async (_coach: string, who: { userId?: string; email?: string }) => (who.email ? mocks.invited : mocks.student),
  countStudents: async () => mocks.students,
}));
vi.mock("./access.server", () => ({
  hasPremium: async () => mocks.premium,
  getAccess: async () => ({ coachPlan: "coach_pro", maxStudents: mocks.maxStudents }),
}));

import { programEnrollGate } from "./program-access.server";

const coachProgram = { ownerId: "coach", level: "INTERMEDIATE" as const };

describe("programEnrollGate", () => {
  beforeEach(() => Object.assign(mocks, { ownerType: "coach", blocked: false, student: false, students: 0, maxStudents: 5, premium: false, invited: false }));

  it("asks for the member's yes before joining a coach's program by link", async () => {
    await expect(programEnrollGate("member", coachProgram)).resolves.toBe("needs_consent");
    await expect(programEnrollGate("member", coachProgram, { coachConsent: true })).resolves.toBe("ok");
  });

  it("never joins a coach the member blocked, even with a yes", async () => {
    mocks.blocked = true;
    await expect(programEnrollGate("member", coachProgram, { coachConsent: true })).resolves.toBe("blocked");
  });

  it("does not ask again a member who already follows the coach", async () => {
    mocks.student = true;
    await expect(programEnrollGate("member", coachProgram)).resolves.toBe("ok");
  });

  it("still needs a free seat once the member said yes", async () => {
    mocks.students = 5;
    await expect(programEnrollGate("member", coachProgram, { coachConsent: true })).resolves.toBe("coach_full");
  });

  it("lets an invited member in on the seat their invitation holds, after their yes", async () => {
    mocks.students = 5;
    mocks.invited = true;
    await expect(programEnrollGate("member", coachProgram, { email: "alice@x.fr" })).resolves.toBe("needs_consent");
    await expect(programEnrollGate("member", coachProgram, { coachConsent: true, email: "alice@x.fr" })).resolves.toBe("ok");
  });

  it("keeps the catalogue and members' programs as they were", async () => {
    await expect(programEnrollGate("member", { ownerId: null, level: "BEGINNER" })).resolves.toBe("ok");
    await expect(programEnrollGate("member", { ownerId: null, level: "ADVANCED" })).resolves.toBe("premium");
    mocks.ownerType = "individual";
    await expect(programEnrollGate("member", coachProgram)).resolves.toBe("ok");
    await expect(programEnrollGate("coach", coachProgram)).resolves.toBe("ok");
  });
});
