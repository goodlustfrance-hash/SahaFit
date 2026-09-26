import { describe, expect, it } from "vitest";

import { claimProgramInvitations, normalizeEmail, recordProgramInvitation } from "./program-invitations";

/** Just enough of Prisma, in memory, for the invitations and enrollments. */
function fakeDb() {
  const invitations: { id: string; email: string; programId: string; coachId: string; createdAt: Date }[] = [];
  const enrollments: { userId: string; programId: string }[] = [];
  const participants = new Map<string, number>();
  const db = {
    programInvitation: {
      upsert: async ({ where, create, update }: any) => {
        const found = invitations.find(
          (row) => row.email === where.email_programId.email && row.programId === where.email_programId.programId,
        );
        if (found) Object.assign(found, update);
        else invitations.push({ id: `inv${invitations.length + 1}`, createdAt: new Date(), ...create });
      },
      findMany: async ({ where }: any) => invitations.filter((row) => row.email === where.email),
      deleteMany: async ({ where }: any) => {
        for (const id of where.id.in)
          invitations.splice(
            invitations.findIndex((row) => row.id === id),
            1,
          );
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
    $transaction: async (steps: { run: () => void }[]) => steps.forEach((step) => step.run()),
  };
  return { db: db as any, invitations, enrollments, participants };
}

describe("programs sent to an address without an account", () => {
  it("keeps one invitation per address and program, whatever the case of the address", async () => {
    const { db, invitations } = fakeDb();
    await recordProgramInvitation(db, { email: " Amina@Example.com ", programId: "p1", coachId: "c1" });
    await recordProgramInvitation(db, { email: "amina@example.com", programId: "p1", coachId: "c1" });
    expect(invitations).toHaveLength(1);
    expect(invitations[0].email).toBe("amina@example.com");
    expect(normalizeEmail(" A@B.C ")).toBe("a@b.c");
  });

  it("enrolls the person who signs up with that address, then forgets the invitations", async () => {
    const { db, invitations, enrollments, participants } = fakeDb();
    await recordProgramInvitation(db, { email: "amina@example.com", programId: "p1", coachId: "c1" });
    await recordProgramInvitation(db, { email: "amina@example.com", programId: "p2", coachId: "c2" });
    await recordProgramInvitation(db, { email: "other@example.com", programId: "p1", coachId: "c1" });

    expect(await claimProgramInvitations(db, { id: "u1", email: "Amina@example.com" })).toBe(2);
    expect(enrollments).toEqual([
      { userId: "u1", programId: "p1" },
      { userId: "u1", programId: "p2" },
    ]);
    expect(participants.get("p1")).toBe(1);
    expect(invitations.map((row) => row.email)).toEqual(["other@example.com"]);
  });

  it("does nothing without invitations, and does not enroll twice", async () => {
    const { db, enrollments } = fakeDb();
    expect(await claimProgramInvitations(db, { id: "u1", email: "nobody@example.com" })).toBe(0);
    enrollments.push({ userId: "u1", programId: "p1" });
    await recordProgramInvitation(db, { email: "amina@example.com", programId: "p1", coachId: "c1" });
    expect(await claimProgramInvitations(db, { id: "u1", email: "amina@example.com" })).toBe(0);
    expect(enrollments).toHaveLength(1);
  });
});
