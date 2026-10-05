import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAccess: vi.fn(),
  spendCredits: vi.fn(),
  refundCredits: vi.fn(),
  creditBalance: vi.fn(),
  prisma: {
    fridgeUsage: { findUnique: vi.fn(), upsert: vi.fn(), updateMany: vi.fn() },
    aiUsageDay: { aggregate: vi.fn(), findUnique: vi.fn(), upsert: vi.fn(), updateMany: vi.fn() },
  },
}));
vi.mock("@/shared/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/features/billing/server/access.server", () => ({ getAccess: mocks.getAccess }));
vi.mock("@/features/ai-credits/server/credits.server", () => ({
  spendCredits: mocks.spendCredits,
  refundCredits: mocks.refundCredits,
  creditBalance: mocks.creditBalance,
}));

import { refundFridgeUse, reserveFridgeUse } from "./fridge-quota.server";

const premium = { premium: true, source: "stripe", trialOnly: false };
const trial = { premium: true, source: "store", trialOnly: true };
const free = { premium: false, source: null, trialOnly: false };
const { prisma } = mocks;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.creditBalance.mockResolvedValue(0);
  mocks.spendCredits.mockResolvedValue(false);
  prisma.fridgeUsage.findUnique.mockResolvedValue({ analyses: 2, menus: 2 });
  prisma.fridgeUsage.upsert.mockResolvedValue({});
  prisma.fridgeUsage.updateMany.mockResolvedValue({ count: 0 });
  prisma.aiUsageDay.aggregate.mockResolvedValue({ _sum: { chefUses: 20 } });
  prisma.aiUsageDay.findUnique.mockResolvedValue({ chefUses: 4 });
  prisma.aiUsageDay.upsert.mockResolvedValue({});
  prisma.aiUsageDay.updateMany.mockResolvedValue({ count: 1 });
});

describe("Chef IA allowance", () => {
  it("Premium: takes a use of the month, capped by what the days before left", async () => {
    mocks.getAccess.mockResolvedValue(premium);
    const reservation = await reserveFridgeUse("u1", "analyses");
    expect(reservation.paidWith).toBe("monthly");
    expect(prisma.aiUsageDay.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ userId: "u1", chefUses: { lt: 10 } }), data: { chefUses: { increment: 1 } } }),
    );
    expect(reservation.allowance.monthly).toEqual({ left: 6, limit: 30 });
  });

  it("Premium: the month used up, credits pay", async () => {
    mocks.getAccess.mockResolvedValue(premium);
    prisma.aiUsageDay.aggregate.mockResolvedValue({ _sum: { chefUses: 30 } });
    mocks.spendCredits.mockResolvedValue(true);
    const reservation = await reserveFridgeUse("u1", "menus");
    expect(prisma.aiUsageDay.updateMany).not.toHaveBeenCalled();
    expect(mocks.spendCredits).toHaveBeenCalledWith("u1", 5);
    expect(reservation).toMatchObject({ ok: true, paidWith: "credits" });
  });

  it("trial: a smaller allowance of the month", async () => {
    mocks.getAccess.mockResolvedValue(trial);
    prisma.aiUsageDay.aggregate.mockResolvedValue({ _sum: { chefUses: 0 } });
    prisma.aiUsageDay.findUnique.mockResolvedValue({ chefUses: 10 });
    prisma.aiUsageDay.updateMany.mockResolvedValue({ count: 0 });
    const reservation = await reserveFridgeUse("u1", "analyses");
    expect(prisma.aiUsageDay.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ chefUses: { lt: 10 } }) }));
    expect(reservation).toMatchObject({ ok: false, paidWith: null });
    expect(reservation.allowance.monthly).toEqual({ left: 0, limit: 10 });
  });

  it("free account: the uses offered once, never the month's", async () => {
    mocks.getAccess.mockResolvedValue(free);
    prisma.fridgeUsage.updateMany.mockResolvedValue({ count: 1 });
    const reservation = await reserveFridgeUse("u1", "analyses");
    expect(reservation.paidWith).toBe("free");
    expect(prisma.aiUsageDay.updateMany).not.toHaveBeenCalled();
    expect(reservation.allowance.monthly).toBeNull();
  });

  it("gives a failed Premium use back to the row it was taken from, even after midnight", async () => {
    mocks.getAccess.mockResolvedValue(premium);
    const reserved = new Date("2026-10-04T00:00:00Z");
    await refundFridgeUse("u1", "analyses", "monthly", reserved);
    expect(prisma.aiUsageDay.updateMany).toHaveBeenCalledWith({ where: { userId: "u1", day: reserved, chefUses: { gt: 0 } }, data: { chefUses: { decrement: 1 } } });
    expect(prisma.fridgeUsage.updateMany).not.toHaveBeenCalled();
  });

  it("gives back a use of the month that a request of the day before pushed over the limit", async () => {
    mocks.getAccess.mockResolvedValue(premium);
    prisma.aiUsageDay.aggregate.mockResolvedValueOnce({ _sum: { chefUses: 29 } }).mockResolvedValue({ _sum: { chefUses: 30 } });
    prisma.aiUsageDay.findUnique.mockResolvedValue({ chefUses: 1 });
    mocks.spendCredits.mockResolvedValue(true);
    const reservation = await reserveFridgeUse("u1", "analyses");
    expect(prisma.aiUsageDay.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ chefUses: { gt: 0 } }), data: { chefUses: { decrement: 1 } } }),
    );
    expect(reservation.paidWith).not.toBe("monthly");
  });
});
