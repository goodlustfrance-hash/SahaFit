import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  enrollmentFindFirst: vi.fn(),
  programSessionGate: vi.fn(),
  progressFindUnique: vi.fn(),
  sessionFindUnique: vi.fn(),
}));

vi.mock("@/shared/api/mobile-auth", () => ({ getMobileCompatibleSession: mocks.getSession }));
vi.mock("@/features/billing/server/program-access.server", () => ({ programSessionGate: mocks.programSessionGate }));
vi.mock("@/shared/lib/prisma", () => ({
  prisma: {
    userProgramEnrollment: { findFirst: mocks.enrollmentFindFirst },
    userSessionProgress: { findUnique: mocks.progressFindUnique },
    programSession: { findUnique: mocks.sessionFindUnique },
  },
}));

import { POST } from "./route";

import { notBannedOwnerWhere } from "@/features/programs/lib/banned-owner";

const now = new Date("2026-10-17T10:00:00Z");

const start = () =>
  POST(
    new NextRequest("http://localhost/api/programs/session-progress/start", {
      method: "POST",
      body: JSON.stringify({ enrollmentId: "e1", sessionId: "s1" }),
    }),
  );

/** The apps' JSON start, the same rule as the website's (start-program-session.action.ts) */
describe("POST /api/programs/session-progress/start", () => {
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
    const response = await start();
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Enrollment not found" });
    expect(mocks.enrollmentFindFirst.mock.calls[0][0].where).toEqual({ id: "e1", userId: "u1", program: notBannedOwnerWhere(now) });
    expect(mocks.sessionFindUnique).not.toHaveBeenCalled();
  });
});
