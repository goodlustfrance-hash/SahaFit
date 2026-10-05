import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const prisma = vi.hoisted(() => ({
  $transaction: vi.fn(),
  user: { findUnique: vi.fn(), update: vi.fn((args: unknown) => ({ update: args })), updateMany: vi.fn() },
  aiCreditPurchase: { create: vi.fn((args: unknown) => ({ create: args })), findMany: vi.fn() },
}));
const store = vi.hoisted(() => ({ fetchStoreCustomer: vi.fn(), syncStoreSubscriptions: vi.fn() }));
vi.mock("@/shared/lib/prisma", () => ({ prisma }));
vi.mock("@/features/billing/server/store.server", () => store);

import { creditBalance, grantCredits, refundCredits, spendCredits } from "./credits.server";
import { syncStoreCredits, syncStorePurchases } from "./credits-store.server";

beforeEach(() => {
  vi.clearAllMocks();
  prisma.$transaction.mockImplementation(async (operations: unknown[]) => operations);
  prisma.aiCreditPurchase.findMany.mockResolvedValue([]);
});

describe("credit balance", () => {
  it("reads the balance, 0 for an unknown member", async () => {
    prisma.user.findUnique.mockResolvedValueOnce({ aiCredits: 42 }).mockResolvedValueOnce(null);
    expect(await creditBalance("u1")).toBe(42);
    expect(await creditBalance("u2")).toBe(0);
  });

  it("spends only what the balance covers, in one conditional update", async () => {
    prisma.user.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    expect(await spendCredits("u1", 5)).toBe(true);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({ where: { id: "u1", aiCredits: { gte: 5 } }, data: { aiCredits: { decrement: 5 } } });
    expect(await spendCredits("u1", 5)).toBe(false);
  });

  it("gives credits back", async () => {
    prisma.user.updateMany.mockResolvedValue({ count: 1 });
    await refundCredits("u1", 1);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({ where: { id: "u1" }, data: { aiCredits: { increment: 1 } } });
  });
});

describe("grantCredits", () => {
  const grant = { userId: "u1", source: "stripe" as const, externalId: "cs_1", pack: "credits_300", credits: 300, amountCents: 699, currency: "eur" };

  it("records the purchase and adds its credits in one transaction", async () => {
    expect(await grantCredits(grant)).toBe("granted");
    expect(prisma.aiCreditPurchase.create).toHaveBeenCalledWith({
      data: { userId: "u1", source: "stripe", externalId: "cs_1", pack: "credits_300", credits: 300, amountCents: 699, currency: "eur" },
    });
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { aiCredits: { increment: 300 } } });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("credits a payment once: a retried webhook is a duplicate", async () => {
    prisma.$transaction.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "test" }));
    expect(await grantCredits(grant)).toBe("duplicate");
  });

  it("lets any other database failure through", async () => {
    prisma.$transaction.mockRejectedValueOnce(new Error("connection lost"));
    await expect(grantCredits(grant)).rejects.toThrow("connection lost");
  });
});

describe("store credits", () => {
  const nonSubscriptions = {
    sahafit_credits_100: [
      { id: "rc1", store_transaction_id: "GPA.1", store: "play_store" },
      { id: "rc2", store_transaction_id: "GPA.2", store: "play_store" },
    ],
  };

  it("credits only the store transactions not credited yet", async () => {
    prisma.aiCreditPurchase.findMany.mockResolvedValue([{ externalId: "play_store:GPA.1" }]);
    expect(await syncStoreCredits("u1", nonSubscriptions)).toBe(100);
    expect(prisma.aiCreditPurchase.create).toHaveBeenCalledTimes(1);
    expect(prisma.aiCreditPurchase.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: "u1", source: "play_store", externalId: "play_store:GPA.2", pack: "credits_100", credits: 100 }),
    });
  });

  it("reads RevenueCat once for the subscriptions and the credits", async () => {
    const customer = { subscriptions: {}, nonSubscriptions };
    store.fetchStoreCustomer.mockResolvedValue(customer);
    store.syncStoreSubscriptions.mockResolvedValue(0);
    expect(await syncStorePurchases("u1")).toEqual({ subscriptions: 0, credits: 200 });
    expect(store.fetchStoreCustomer).toHaveBeenCalledTimes(1);
    expect(store.syncStoreSubscriptions).toHaveBeenCalledWith("u1", customer);
  });

  it("does nothing without a credit pack", async () => {
    expect(await syncStoreCredits("u1", {})).toBe(0);
    expect(prisma.aiCreditPurchase.findMany).not.toHaveBeenCalled();
  });
});
