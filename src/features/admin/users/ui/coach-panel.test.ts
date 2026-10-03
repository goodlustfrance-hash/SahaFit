import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

const mocks = vi.hoisted(() => ({
  programs: vi.fn(),
  enrollments: vi.fn(),
  enrollmentCount: vi.fn(),
  invitations: vi.fn(),
  invitationCount: vi.fn(),
  blockCount: vi.fn(),
  getAccess: vi.fn(),
  countStudents: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children: unknown; className?: string }) =>
    createElement("a", { href, className }, children as never),
}));
vi.mock("@/shared/lib/prisma", () => ({
  prisma: {
    program: { findMany: mocks.programs },
    userProgramEnrollment: { findMany: mocks.enrollments, count: mocks.enrollmentCount },
    programInvitation: { findMany: mocks.invitations, count: mocks.invitationCount },
    coachBlock: { count: mocks.blockCount },
  },
}));
vi.mock("@/features/billing/server/access.server", () => ({ getAccess: mocks.getAccess }));
vi.mock("@/features/coach/model/coach-seats", () => ({ countStudents: mocks.countStudents }));

import { CoachPanel } from "./coach-panel";

const at = (day: number) => new Date(Date.UTC(2026, 9, day, 10));
const program = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id,
  slug: `slug-${id}`,
  title,
  visibility: "PUBLISHED",
  isActive: true,
  durationWeeks: 4,
  sessionsPerWeek: 3,
  createdAt: at(1),
  _count: { enrollments: 1, invitations: 0 },
  ...extra,
});
const amina = { id: "u2", email: "amina@example.com", name: "amina", firstName: "Amina", lastName: "B" };

const html = async () => renderToStaticMarkup((await CoachPanel({ userId: "coach" })) ?? createElement("div"));

describe("admin page of a coach: programs and students", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.programs.mockResolvedValue([
      program("p1", "Force 4 semaines", { _count: { enrollments: 1, invitations: 1 } }),
      program("p2", "Cardio brouillon", { visibility: "DRAFT", _count: { enrollments: 0, invitations: 0 } }),
    ]);
    mocks.enrollments.mockResolvedValue([
      { enrolledAt: at(3), completedAt: null, completedSessions: 2, program: { title: "Force 4 semaines" }, user: amina },
      { enrolledAt: at(2), completedAt: at(20), completedSessions: 12, program: { title: "Cardio brouillon" }, user: amina },
    ]);
    mocks.enrollmentCount.mockResolvedValue(2);
    mocks.invitations.mockResolvedValue([{ id: "i1", email: "new@example.com", createdAt: at(4), program: { title: "Force 4 semaines" } }]);
    mocks.invitationCount.mockResolvedValue(1);
    mocks.blockCount.mockResolvedValue(0);
    mocks.countStudents.mockResolvedValue(2);
    mocks.getAccess.mockResolvedValue({ coachPlan: "coach_pro", maxStudents: 30 });
  });

  it("lists the programs, the members who follow them once each, and the invitations not answered", async () => {
    const markup = await html();
    expect(markup).toContain("Élèves : 2 / 30 places");
    expect(markup).toContain("href=\"/programs/slug-p1\"");
    // An unpublished program is named without a link that would end on a 404
    expect(markup).not.toContain("href=\"/programs/slug-p2\"");
    expect(markup).toContain("hors ligne");
    expect(markup).toContain("Membres inscrits (1");
    expect(markup.match(/href="\/admin\/users\/u2"/g)).toHaveLength(1);
    expect(markup).toContain("2 séances faites");
    expect(markup).toContain("terminé");
    expect(markup).toContain("Invitations sans réponse (1)");
    expect(markup).toContain("new@example.com");
    // Only the coach's own rows are read, never their enrollment in their own program
    expect(mocks.enrollments.mock.calls[0][0].where).toEqual({ program: { ownerId: "coach" }, userId: { not: "coach" } });
  });

  it("shows nothing for an account without programs or invitations", async () => {
    mocks.programs.mockResolvedValue([]);
    mocks.enrollments.mockResolvedValue([]);
    mocks.invitations.mockResolvedValue([]);
    expect(await CoachPanel({ userId: "coach" })).toBeNull();
  });

  it("tells the admin how many members blocked the account", async () => {
    expect(await html()).not.toContain("Bloqué par");
    mocks.blockCount.mockResolvedValue(3);
    expect(await html()).toContain("Bloqué par 3 membres.");
  });

  it("says when the account has no coach plan", async () => {
    mocks.getAccess.mockResolvedValue({ coachPlan: null, maxStudents: 0 });
    expect(await html()).toContain("pas de formule Coach en cours");
  });
});
