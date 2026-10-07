import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({ fridgeUsage: { findUnique: vi.fn(), upsert: vi.fn() } }));
vi.mock("@/shared/lib/prisma", () => ({ prisma }));

import { FRIDGE_PROVIDER_DISCLOSED_AT, hasFridgeConsent, recordFridgeConsent } from "./fridge-consent.server";

beforeEach(() => vi.clearAllMocks());

describe("Chef IA consent", () => {
  it("is given only once the date of the agreement is kept", async () => {
    prisma.fridgeUsage.findUnique.mockResolvedValueOnce(null);
    await expect(hasFridgeConsent("u1")).resolves.toBe(false);
    prisma.fridgeUsage.findUnique.mockResolvedValueOnce({ consentAt: null });
    await expect(hasFridgeConsent("u1")).resolves.toBe(false);
    prisma.fridgeUsage.findUnique.mockResolvedValueOnce({ consentAt: new Date("2026-10-08T10:00:00Z") });
    await expect(hasFridgeConsent("u1")).resolves.toBe(true);
    expect(prisma.fridgeUsage.findUnique).toHaveBeenCalledWith({ where: { userId: "u1" }, select: { consentAt: true } });
  });

  it("is asked again of a member who accepted the card that named a single provider, even earlier on the release day", async () => {
    prisma.fridgeUsage.findUnique.mockResolvedValueOnce({ consentAt: new Date("2026-10-04T10:00:00Z") });
    await expect(hasFridgeConsent("u1")).resolves.toBe(false);
    prisma.fridgeUsage.findUnique.mockResolvedValueOnce({ consentAt: new Date(FRIDGE_PROVIDER_DISCLOSED_AT.getTime() - 60_000) });
    await expect(hasFridgeConsent("u1")).resolves.toBe(false);
    prisma.fridgeUsage.findUnique.mockResolvedValueOnce({ consentAt: FRIDGE_PROVIDER_DISCLOSED_AT });
    await expect(hasFridgeConsent("u1")).resolves.toBe(true);
  });

  it("is recorded on the member's row, created if needed, without touching the allowance", async () => {
    const now = new Date("2026-10-04T10:00:00Z");
    await recordFridgeConsent("u1", now);
    expect(prisma.fridgeUsage.upsert).toHaveBeenCalledWith({ where: { userId: "u1" }, create: { userId: "u1", consentAt: now }, update: { consentAt: now } });
  });

  it("lets a database failure through: the API then keeps the tool closed", async () => {
    prisma.fridgeUsage.findUnique.mockRejectedValueOnce(new Error("down"));
    await expect(hasFridgeConsent("u1")).rejects.toThrow("down");
  });
});
