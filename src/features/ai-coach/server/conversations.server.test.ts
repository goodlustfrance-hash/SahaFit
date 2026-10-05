import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  aiUsageDay: { aggregate: vi.fn(), upsert: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn() },
}));
vi.mock("@/shared/lib/prisma", () => ({ prisma }));

import { messagesUsed, reserveMessage } from "./conversations.server";

const now = new Date("2026-10-05T18:00:00Z");
const today = new Date("2026-10-05T00:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  prisma.aiUsageDay.upsert.mockResolvedValue({});
  prisma.aiUsageDay.updateMany.mockResolvedValue({ count: 1 });
  prisma.aiUsageDay.findUnique.mockResolvedValue({ messages: 3 });
  prisma.aiUsageDay.aggregate.mockResolvedValue({ _sum: { messages: 15 } });
});

describe("Coach IA allowance in the database", () => {
  it("offered once: today's row may only take what the days before left", async () => {
    const reservation = await reserveMessage("u1", { limit: 20, period: "once" }, now);
    expect(prisma.aiUsageDay.aggregate).toHaveBeenCalledWith({ where: { userId: "u1", day: { lt: today } }, _sum: { messages: true } });
    expect(prisma.aiUsageDay.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", day: today, messages: { lt: 5 } },
      data: { messages: { increment: 1 } },
    });
    expect(reservation).toEqual({ ok: true, used: 18 });
  });

  it("offered once and all used on earlier days: refused without touching the counter", async () => {
    prisma.aiUsageDay.aggregate.mockResolvedValue({ _sum: { messages: 20 } });
    prisma.aiUsageDay.findUnique.mockResolvedValue({ messages: 0 });
    const reservation = await reserveMessage("u1", { limit: 20, period: "once" }, now);
    expect(prisma.aiUsageDay.updateMany).not.toHaveBeenCalled();
    expect(reservation).toEqual({ ok: false, used: 20 });
  });

  it("each month (Premium): the days of the month before today, then today's row", async () => {
    const reservation = await reserveMessage("u1", { limit: 100, period: "month" }, now);
    expect(prisma.aiUsageDay.aggregate).toHaveBeenCalledWith({
      where: { userId: "u1", day: { gte: new Date("2026-10-01T00:00:00Z"), lt: today } },
      _sum: { messages: true },
    });
    expect(prisma.aiUsageDay.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", day: today, messages: { lt: 85 } },
      data: { messages: { increment: 1 } },
    });
    expect(reservation.used).toBe(18);
  });

  it("not counted (admin): always taken", async () => {
    await reserveMessage("u1", { limit: null, period: "month" }, now);
    expect(prisma.aiUsageDay.updateMany).toHaveBeenCalledWith({ where: { userId: "u1", day: today }, data: { messages: { increment: 1 } } });
  });

  it("reads what was used: every message for an offered allowance, the month's for Premium", async () => {
    expect(await messagesUsed("u1", { limit: 20, period: "once" }, now)).toBe(18);
    expect(prisma.aiUsageDay.aggregate).toHaveBeenLastCalledWith({ where: { userId: "u1", day: { lt: today } }, _sum: { messages: true } });
    expect(await messagesUsed("u1", { limit: 100, period: "month" }, now)).toBe(18);
    expect(prisma.aiUsageDay.aggregate).toHaveBeenLastCalledWith({
      where: { userId: "u1", day: { gte: new Date("2026-10-01T00:00:00Z"), lt: today } },
      _sum: { messages: true },
    });
  });
});
