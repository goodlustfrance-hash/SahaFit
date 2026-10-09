import { describe, expect, it, vi } from "vitest";

import { blockCoach, blockedCoachesOf, hasBlocked, unblockCoach } from "./coach-blocks";

/**
 * Each query returns what it was asked, and the test reads the steps the transaction was given. The block's insert
 * answers as Postgres would: one row when the block is new, none when it already existed.
 */
function fakeDb({
  coach = { id: "c1", firstName: "Karim", lastName: "B", name: "k" },
  enrollments = [] as { id: string; programId: string }[],
  alreadyBlocked = false,
} = {}) {
  const step = (model: string, action: string) => vi.fn((args: unknown) => ({ model, action, args }));
  return {
    user: { findUnique: vi.fn(async () => coach) },
    userProgramEnrollment: { findMany: vi.fn(async () => enrollments), deleteMany: step("enrollment", "deleteMany") },
    coachBlock: {
      createMany: step("block", "createMany"),
      deleteMany: vi.fn(async () => ({ count: 1 })),
      findUnique: vi.fn(async () => null as { id: string } | null),
      findMany: vi.fn(async () => [
        { coachId: "c1", createdAt: new Date("2026-10-02T10:00:00Z"), coach: { firstName: "Karim", lastName: "B", name: "k" } },
        { coachId: "c2", createdAt: new Date("2026-10-01T10:00:00Z"), coach: { firstName: "", lastName: "", name: "Lina" } },
      ]),
    },
    programInvitation: { deleteMany: step("invitation", "deleteMany") },
    program: { updateMany: step("program", "updateMany") },
    $transaction: vi.fn(async (steps: { action: string }[]) =>
      steps.map((step) => (step.action === "createMany" ? { count: alreadyBlocked ? 0 : 1 } : step)),
    ),
  };
}

const member = { id: "u1", email: " Amina@Example.com " };

describe("a member blocks a coach", () => {
  it("records the block, drops the coach's invitations to them and leaves the coach's programs, in one transaction", async () => {
    const db = fakeDb({ enrollments: [{ id: "e1", programId: "p1" }, { id: "e2", programId: "p2" }] });
    await expect(blockCoach(db as never, member, "c1")).resolves.toEqual({
      status: "blocked",
      leftPrograms: 2,
      created: true,
      coach: { id: "c1", name: "Karim B" },
    });

    expect(db.userProgramEnrollment.findMany).toHaveBeenCalledWith({
      where: { userId: "u1", program: { ownerId: "c1" } },
      select: { id: true, programId: true },
    });
    const steps = db.$transaction.mock.calls[0][0];
    expect(steps).toEqual([
      { model: "block", action: "createMany", args: { data: [{ memberId: "u1", coachId: "c1" }], skipDuplicates: true } },
      { model: "invitation", action: "deleteMany", args: { where: { coachId: "c1", email: "amina@example.com" } } },
      { model: "enrollment", action: "deleteMany", args: { where: { id: { in: ["e1", "e2"] } } } },
      {
        model: "program",
        action: "updateMany",
        args: { where: { id: "p1", participantCount: { gt: 0 } }, data: { participantCount: { decrement: 1 } } },
      },
      {
        model: "program",
        action: "updateMany",
        args: { where: { id: "p2", participantCount: { gt: 0 } }, data: { participantCount: { decrement: 1 } } },
      },
    ]);
  });

  it("says when the coach was already blocked, so that the admins are not told twice", async () => {
    const db = fakeDb({ alreadyBlocked: true, coach: { id: "c2", firstName: "", lastName: "", name: "Lina" } });
    await expect(blockCoach(db as never, member, "c2")).resolves.toEqual({
      status: "blocked",
      leftPrograms: 0,
      created: false,
      coach: { id: "c2", name: "Lina" },
    });
  });

  it("refuses to block oneself or an account that does not exist", async () => {
    const db = fakeDb({ coach: null as never });
    await expect(blockCoach(db as never, member, "u1")).resolves.toEqual({ status: "not_found" });
    await expect(blockCoach(db as never, member, "ghost")).resolves.toEqual({ status: "not_found" });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("unblocks, tells whether a block exists, and lists the blocked coaches by name", async () => {
    const db = fakeDb();
    await expect(unblockCoach(db as never, "u1", "c1")).resolves.toBe(true);
    expect(db.coachBlock.deleteMany).toHaveBeenCalledWith({ where: { memberId: "u1", coachId: "c1" } });

    await expect(hasBlocked(db as never, "u1", "c1")).resolves.toBe(false);
    db.coachBlock.findUnique.mockResolvedValueOnce({ id: "b1" });
    await expect(hasBlocked(db as never, "u1", "c1")).resolves.toBe(true);

    expect((await blockedCoachesOf(db as never, "u1")).map((coach) => [coach.coachId, coach.name])).toEqual([
      ["c1", "Karim B"],
      ["c2", "Lina"],
    ]);
  });
});
