import { afterEach, describe, expect, it, vi } from "vitest";

import {
  acceptProgramInvitation,
  declineProgramInvitation,
  normalizeEmail,
  pendingInvitationsFor,
  recordProgramInvitation,
} from "./program-invitations";

import { notBannedOwnerWhere } from "@/features/programs/lib/banned-owner";

/** The programs the fake invitations point to (their slug and title, as the invitation's `program` relation gives them) */
const PROGRAMS: Record<string, { slug: string; title: string }> = {
  p1: { slug: "force", title: "Force" },
  p2: { slug: "cardio", title: "Cardio" },
};

/** Just enough of Prisma, in memory, for the invitations and enrollments. */
function fakeDb() {
  const invitations: { id: string; email: string; programId: string; coachId: string; createdAt: Date }[] = [];
  const enrollments: { userId: string; programId: string }[] = [];
  const participants = new Map<string, number>();
  const matches = (row: (typeof invitations)[number], where: any) =>
    (where.id === undefined || row.id === where.id) && (where.email === undefined || row.email === where.email);
  const db = {
    programInvitation: {
      upsert: async ({ where, create, update }: any) => {
        const found = invitations.find(
          (row) => row.email === where.email_programId.email && row.programId === where.email_programId.programId,
        );
        if (found) Object.assign(found, update);
        else invitations.push({ id: `inv${invitations.length + 1}`, createdAt: new Date(), ...create });
      },
      findFirst: async ({ where }: any) => {
        const row = invitations.find((invitation) => matches(invitation, where));
        return row ? { ...row, program: PROGRAMS[row.programId] } : null;
      },
      deleteMany: (args: any) => {
        const remove = () => {
          const gone = invitations.filter((row) => matches(row, args.where));
          for (const row of gone) invitations.splice(invitations.indexOf(row), 1);
          return { count: gone.length };
        };
        // Awaited alone (decline) or run inside a transaction (accept)
        return Object.assign(Promise.resolve().then(remove), { run: remove });
      },
    },
    userProgramEnrollment: {
      findUnique: async ({ where }: any) =>
        enrollments.find((row) => row.userId === where.userId_programId.userId && row.programId === where.userId_programId.programId) ??
        null,
      create: ({ data }: any) => ({ run: () => enrollments.push(data) }),
    },
    program: {
      update: ({ where }: any) => ({ run: () => participants.set(where.id, (participants.get(where.id) ?? 0) + 1) }),
    },
    $transaction: async (steps: { run: () => unknown }[]) => steps.map((step) => step.run()),
  };
  return { db: db as any, invitations, enrollments, participants };
}

describe("programs a coach sends", () => {
  it("keeps one invitation per address and program, whatever the case of the address", async () => {
    const { db, invitations } = fakeDb();
    await recordProgramInvitation(db, { email: " Amina@Example.com ", programId: "p1", coachId: "c1" });
    await recordProgramInvitation(db, { email: "amina@example.com", programId: "p1", coachId: "c1" });
    expect(invitations).toHaveLength(1);
    expect(invitations[0].email).toBe("amina@example.com");
    expect(normalizeEmail(" A@B.C ")).toBe("a@b.c");
  });

  it("enrolls the member only when they accept, once, and forgets the invitation", async () => {
    const { db, invitations, enrollments, participants } = fakeDb();
    await recordProgramInvitation(db, { email: "amina@example.com", programId: "p1", coachId: "c1" });
    await recordProgramInvitation(db, { email: "amina@example.com", programId: "p2", coachId: "c2" });
    expect(enrollments).toEqual([]);

    expect(await acceptProgramInvitation(db, { id: "u1", email: "Amina@example.com" }, "inv1")).toEqual({
      status: "accepted",
      programId: "p1",
      answered: { coachId: "c1", program: { id: "p1", slug: "force", title: "Force" } },
    });
    expect(enrollments).toEqual([{ userId: "u1", programId: "p1" }]);
    expect(participants.get("p1")).toBe(1);
    expect(invitations.map((row) => row.id)).toEqual(["inv2"]);
  });

  it("does not enroll twice a member who already follows the program", async () => {
    const { db, invitations, enrollments, participants } = fakeDb();
    enrollments.push({ userId: "u1", programId: "p1" });
    await recordProgramInvitation(db, { email: "amina@example.com", programId: "p1", coachId: "c1" });
    expect((await acceptProgramInvitation(db, { id: "u1", email: "amina@example.com" }, "inv1")).status).toBe("accepted");
    expect(enrollments).toHaveLength(1);
    expect(participants.size).toBe(0);
    expect(invitations).toHaveLength(0);
  });

  it("declines without enrolling, and says whose invitation it was for the coach's notification", async () => {
    const { db, invitations, enrollments } = fakeDb();
    await recordProgramInvitation(db, { email: "amina@example.com", programId: "p1", coachId: "c1" });
    expect(await declineProgramInvitation(db, { id: "u1", email: "amina@example.com" }, "inv1")).toEqual({
      coachId: "c1",
      program: { id: "p1", slug: "force", title: "Force" },
    });
    expect(enrollments).toEqual([]);
    expect(invitations).toEqual([]);
    expect(await declineProgramInvitation(db, { id: "u1", email: "amina@example.com" }, "inv1")).toBeNull();
  });

  it("tells only the request that removed the invitation that it answered it (a double tap tells the coach once)", async () => {
    const { db, invitations } = fakeDb();
    await recordProgramInvitation(db, { email: "amina@example.com", programId: "p1", coachId: "c1" });
    // Both requests read the invitation before either one removes it
    const [first, second] = await Promise.all([
      acceptProgramInvitation(db, { id: "u1", email: "amina@example.com" }, "inv1"),
      acceptProgramInvitation(db, { id: "u1", email: "amina@example.com" }, "inv1"),
    ]);
    expect([first, second].map((result) => result.status === "accepted" && result.answered !== null)).toEqual([true, false]);
    expect(invitations).toEqual([]);

    await recordProgramInvitation(db, { email: "amina@example.com", programId: "p2", coachId: "c2" });
    const declines = await Promise.all([
      declineProgramInvitation(db, { id: "u1", email: "amina@example.com" }, "inv1"),
      declineProgramInvitation(db, { id: "u1", email: "amina@example.com" }, "inv1"),
    ]);
    expect(declines.filter(Boolean)).toHaveLength(1);
  });

  it("enrolls nobody in the program of a coach banned since the invitation was sent, and keeps the invitation", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-17T10:00:00Z"));
    const { db, invitations, enrollments, participants } = fakeDb();
    await recordProgramInvitation(db, { email: "amina@example.com", programId: "p1", coachId: "c1" });
    // What the database answers for it: the banned coach's program does not pass the filter
    const findFirst = vi.spyOn(db.programInvitation, "findFirst").mockResolvedValueOnce(null);
    expect(await acceptProgramInvitation(db, { id: "u1", email: "Amina@example.com" }, "inv1")).toEqual({ status: "not_found" });
    expect((findFirst.mock.calls[0][0] as any).where).toEqual({
      id: "inv1",
      email: "amina@example.com",
      program: notBannedOwnerWhere(new Date("2026-10-17T10:00:00Z")),
    });
    expect(enrollments).toEqual([]);
    expect(participants.size).toBe(0);
    expect(invitations.map((row) => row.id)).toEqual(["inv1"]);
  });

  it("lets nobody answer an invitation sent to another address", async () => {
    const { db, invitations, enrollments } = fakeDb();
    await recordProgramInvitation(db, { email: "amina@example.com", programId: "p1", coachId: "c1" });
    expect(await acceptProgramInvitation(db, { id: "u2", email: "intruder@example.com" }, "inv1")).toEqual({ status: "not_found" });
    expect(await declineProgramInvitation(db, { id: "u2", email: "intruder@example.com" }, "inv1")).toBeNull();
    expect(enrollments).toEqual([]);
    expect(invitations).toHaveLength(1);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lists the invitations to the member's address, for programs still offered that they do not follow, from coaches not blocked", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-17T10:00:00Z"));
    let query: any;
    const db = {
      programInvitation: {
        findMany: async (args: any) => {
          query = args;
          return [
            {
              id: "inv1",
              coachId: "c1",
              program: { id: "p1", slug: "force", title: "Force" },
              coach: { firstName: "Karim", lastName: "Coach", name: "k" },
            },
            { id: "inv2", coachId: "c2", program: { id: "p2", slug: "cardio", title: "Cardio" }, coach: { firstName: "", lastName: "", name: "Lina" } },
          ];
        },
      },
    } as any;

    const pending = await pendingInvitationsFor(db, { id: "u1", email: " Amina@Example.com " }, "p1");
    expect(query.where).toEqual({
      email: "amina@example.com",
      programId: "p1",
      program: {
        visibility: "PUBLISHED",
        isActive: true,
        enrollments: { none: { userId: "u1" } },
        // Nor a program of a coach banned since
        AND: [notBannedOwnerWhere(new Date("2026-10-17T10:00:00Z"))],
      },
      coach: { blockedBy: { none: { memberId: "u1" } } },
    });
    expect(pending.map((invitation) => [invitation.id, invitation.coachId, invitation.coachName, invitation.program.title])).toEqual([
      ["inv1", "c1", "Karim Coach", "Force"],
      ["inv2", "c2", "Lina", "Cardio"],
    ]);
  });
});
