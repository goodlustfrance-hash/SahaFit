import { beforeEach, describe, expect, it, vi } from "vitest";

import { rateWorkoutSessionForUser } from "./workout-session.server";

const mocks = vi.hoisted(() => ({
  rows: [] as Array<{ id: string; userId: string; rating: number | null }>,
  updateMany: vi.fn(),
}));

vi.mock("@/shared/lib/prisma", () => ({
  prisma: {
    workoutSession: {
      updateMany: (args: { where: { id: string; userId: string }; data: { rating: number | null } }) => {
        mocks.updateMany(args);
        const matching = mocks.rows.filter((row) => row.id === args.where.id && row.userId === args.where.userId);
        for (const row of matching) row.rating = args.data.rating;
        return Promise.resolve({ count: matching.length });
      },
    },
  },
}));

beforeEach(() => {
  mocks.rows = [
    { id: "hiit-a", userId: "user-a", rating: null },
    { id: "hiit-b", userId: "user-b", rating: 2 },
  ];
  mocks.updateMany.mockClear();
});

describe("rateWorkoutSessionForUser", () => {
  it("sets and clears the feeling of the owner's session, filtering on the owner", async () => {
    expect(await rateWorkoutSessionForUser("user-a", "hiit-a", 4)).toBe(true);
    expect(mocks.rows[0].rating).toBe(4);
    expect(mocks.updateMany).toHaveBeenLastCalledWith({ where: { id: "hiit-a", userId: "user-a" }, data: { rating: 4 } });
    expect(await rateWorkoutSessionForUser("user-a", "hiit-a", null)).toBe(true);
    expect(mocks.rows[0].rating).toBeNull();
  });

  it("never touches another user's session and never creates one", async () => {
    expect(await rateWorkoutSessionForUser("user-a", "hiit-b", 5)).toBe(false);
    expect(mocks.rows[1].rating).toBe(2);
    expect(await rateWorkoutSessionForUser("user-a", "hiit-missing", 5)).toBe(false);
    expect(mocks.rows).toHaveLength(2);
  });
});
