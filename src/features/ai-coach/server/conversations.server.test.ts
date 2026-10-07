import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  aiUsageDay: { aggregate: vi.fn(), upsert: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn() },
  aiMessage: { findMany: vi.fn() },
}));
vi.mock("@/shared/lib/prisma", () => ({ prisma }));

import { loadModelHistory, messagesUsed, refundMessage, reserveMessage } from "./conversations.server";

const now = new Date("2026-10-05T18:00:00Z");
const today = new Date("2026-10-05T00:00:00Z");
const monthStart = new Date("2026-10-01T00:00:00Z");
const once = { limit: 20, period: "once" as const };
const month = { limit: 100, period: "month" as const };

/** The usage rows: the sums of the days before today, and today's row (read again after an increment). */
function rows(before: { messages: number; monthMessages: number }, ...todays: Array<{ messages: number; monthMessages: number }>) {
  prisma.aiUsageDay.aggregate.mockResolvedValue({ _sum: before });
  for (const row of todays) prisma.aiUsageDay.findUnique.mockResolvedValueOnce(row);
  prisma.aiUsageDay.findUnique.mockResolvedValue(todays.at(-1) ?? null);
}

beforeEach(() => {
  vi.resetAllMocks();
  prisma.aiUsageDay.upsert.mockResolvedValue({});
  prisma.aiUsageDay.updateMany.mockResolvedValue({ count: 1 });
});

describe("Coach IA allowance in the database", () => {
  it("offered once: every message so far counts, today's row capped by what the days before left", async () => {
    rows({ messages: 15, monthMessages: 0 }, { messages: 3, monthMessages: 0 });
    const reservation = await reserveMessage("u1", once, now);
    expect(prisma.aiUsageDay.aggregate).toHaveBeenCalledWith({
      where: { userId: "u1", day: { lt: today } },
      _sum: { messages: true, monthMessages: true },
    });
    expect(prisma.aiUsageDay.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", day: today, messages: { lt: 5 } },
      data: { messages: { increment: 1 } },
    });
    expect(reservation).toEqual({ ok: true, used: 18, day: today });
  });

  it("offered once and all used on earlier days: refused without touching the counter", async () => {
    rows({ messages: 20, monthMessages: 0 }, { messages: 0, monthMessages: 0 });
    const reservation = await reserveMessage("u1", once, now);
    expect(prisma.aiUsageDay.updateMany).not.toHaveBeenCalled();
    expect(reservation).toMatchObject({ ok: false, used: 20 });
  });

  it("Premium month: only the messages taken from the month's allowance count, not the free ones sent before", async () => {
    // 20 free messages sent this month (messages), 10 Premium ones (monthMessages)
    rows({ messages: 30, monthMessages: 10 }, { messages: 2, monthMessages: 2 });
    const reservation = await reserveMessage("u1", month, now);
    expect(prisma.aiUsageDay.aggregate).toHaveBeenCalledWith({
      where: { userId: "u1", day: { gte: monthStart, lt: today } },
      _sum: { messages: true, monthMessages: true },
    });
    expect(prisma.aiUsageDay.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", day: today, monthMessages: { lt: 90 } },
      data: { messages: { increment: 1 }, monthMessages: { increment: 1 } },
    });
    expect(reservation).toEqual({ ok: true, used: 12, day: today });
  });

  it("gives the message back when a request of the day before went over the limit at midnight", async () => {
    // Before: 99 of the month; this one takes today's first, and a request of yesterday finished meanwhile
    prisma.aiUsageDay.aggregate.mockResolvedValueOnce({ _sum: { messages: 99, monthMessages: 99 } });
    prisma.aiUsageDay.aggregate.mockResolvedValue({ _sum: { messages: 100, monthMessages: 100 } });
    prisma.aiUsageDay.findUnique.mockResolvedValue({ messages: 1, monthMessages: 1 });
    const reservation = await reserveMessage("u1", month, now);
    expect(prisma.aiUsageDay.updateMany).toHaveBeenLastCalledWith({
      where: { userId: "u1", day: today, monthMessages: { gt: 0 } },
      data: { messages: { decrement: 1 }, monthMessages: { decrement: 1 } },
    });
    expect(reservation.ok).toBe(false);
  });

  it("not counted (admin): always taken, in all messages only", async () => {
    rows({ messages: 0, monthMessages: 0 }, { messages: 1, monthMessages: 0 });
    await reserveMessage("u1", { limit: null, period: "month" }, now);
    expect(prisma.aiUsageDay.aggregate).not.toHaveBeenCalled();
    expect(prisma.aiUsageDay.updateMany).toHaveBeenCalledWith({ where: { userId: "u1", day: today }, data: { messages: { increment: 1 } } });
  });

  it("refunds to the day the message was taken on, from the counter it came from", async () => {
    const yesterday = new Date("2026-10-04T00:00:00Z");
    await refundMessage("u1", month, yesterday);
    expect(prisma.aiUsageDay.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", day: yesterday, monthMessages: { gt: 0 } },
      data: { messages: { decrement: 1 }, monthMessages: { decrement: 1 } },
    });
    await refundMessage("u1", once, yesterday);
    expect(prisma.aiUsageDay.updateMany).toHaveBeenLastCalledWith({
      where: { userId: "u1", day: yesterday, messages: { gt: 0 } },
      data: { messages: { decrement: 1 } },
    });
  });

  it("reads what was used for each allowance", async () => {
    rows({ messages: 30, monthMessages: 10 }, { messages: 2, monthMessages: 1 });
    expect(await messagesUsed("u1", once, now)).toBe(32);
    expect(await messagesUsed("u1", month, now)).toBe(11);
  });
});

describe("loadModelHistory", () => {
  it("keeps the buttons apart from the answers, and cleans a button an old answer wrote as text", async () => {
    // Newest first, as the query reads them
    prisma.aiMessage.findMany.mockResolvedValueOnce([
      { role: "user", content: "Le [Bouton : Démarrer] ne marche pas, et [Buttons shown: hiit] ?", modules: null },
      { role: "assistant", content: "Ajuste tes macros.\n\n[Buttons shown: calorie_calculator]", modules: null },
      { role: "assistant", content: "Va voir le module Combat.", modules: [{ module: "combat", label: "Ouvrir Combat" }] },
      { role: "user", content: "Je veux boxer", modules: null },
    ]);
    await expect(loadModelHistory("c1")).resolves.toEqual([
      { role: "user", content: "Je veux boxer" },
      { role: "assistant", content: "Va voir le module Combat.", modules: [{ module: "combat", label: "Ouvrir Combat" }] },
      { role: "assistant", content: "Ajuste tes macros." },
      // The member's words are never touched
      { role: "user", content: "Le [Bouton : Démarrer] ne marche pas, et [Buttons shown: hiit] ?" },
    ]);
  });
});
