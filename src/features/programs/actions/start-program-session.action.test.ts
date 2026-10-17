import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  enrollmentFindFirst: vi.fn(),
  programSessionGate: vi.fn(),
  progressFindUnique: vi.fn(),
  sessionFindUnique: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/auth/lib/better-auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));
vi.mock("@/features/billing/server/program-access.server", () => ({ programSessionGate: mocks.programSessionGate }));
vi.mock("@/shared/lib/prisma", () => ({
  prisma: {
    userProgramEnrollment: { findFirst: mocks.enrollmentFindFirst },
    userSessionProgress: { findUnique: mocks.progressFindUnique },
    programSession: { findUnique: mocks.sessionFindUnique },
  },
}));

import { notBannedOwnerWhere } from "../lib/banned-owner";
import { startProgramSession } from "./start-program-session.action";

const now = new Date("2026-10-17T10:00:00Z");

describe("a member starts a session of a program they follow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(now);
    mocks.getSession.mockResolvedValue({ user: { id: "u1" } });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not find the enrollment once the program's coach is banned: none of its sessions is sent", async () => {
    mocks.enrollmentFindFirst.mockResolvedValue(null);
    await expect(startProgramSession("e1", "s1")).rejects.toThrow("Enrollment not found");
    expect(mocks.enrollmentFindFirst.mock.calls[0][0].where).toEqual({ id: "e1", userId: "u1", program: notBannedOwnerWhere(now) });
    expect(mocks.programSessionGate).not.toHaveBeenCalled();
    expect(mocks.sessionFindUnique).not.toHaveBeenCalled();
  });
});
