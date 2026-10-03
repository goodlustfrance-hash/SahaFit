import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { POST } from "./route";

import type { PlateEstimate } from "@/features/fridge/model/fridge-schema";
import type { FridgeAllowance } from "@/features/fridge/model/fridge-quota";

import { FridgeAiError } from "@/features/fridge/server/fridge-ai.server";

const mocks = vi.hoisted(() => ({
  user: null as { id: string } | null,
  reserve: vi.fn(),
  refund: vi.fn(),
  analyzePlate: vi.fn(),
  detectIngredients: vi.fn(),
  planMeals: vi.fn(),
}));

vi.mock("@/shared/api/mobile-auth", () => ({
  getMobileCompatibleSession: async () => (mocks.user ? { user: mocks.user } : null),
}));
vi.mock("@/features/fridge/server/fridge-quota.server", () => ({ reserveFridgeUse: mocks.reserve, refundFridgeUse: mocks.refund }));
// The real FridgeAiError, the calls to Claude replaced
vi.mock("@/features/fridge/server/fridge-ai.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/fridge/server/fridge-ai.server")>()),
  analyzePlate: mocks.analyzePlate,
  detectIngredients: mocks.detectIngredients,
  planMeals: mocks.planMeals,
}));

const PHOTO = { mediaType: "image/jpeg", data: "A".repeat(200) };
const AFTER: FridgeAllowance = { unlimited: false, analysesLeft: 1, menusLeft: 2 };
const REFUNDED: FridgeAllowance = { unlimited: false, analysesLeft: 2, menusLeft: 2 };

const ESTIMATE: PlateEstimate = {
  name: "Poulet et riz",
  description: "Un blanc de poulet grillé avec du riz.",
  portion: "environ 300 g",
  components: [
    { name: "riz blanc", quantity: "150 g", calories: 195, proteinG: 4, carbsG: 43, fatG: 0 },
    { name: "blanc de poulet", quantity: "120 g", calories: 198, proteinG: 37, carbsG: 0, fatG: 5 },
  ],
  total: { calories: 393, proteinG: 41, carbsG: 43, fatG: 5 },
  confidence: "high",
  note: "",
};

/** Each test signs in its own member: the hourly limit of the route is kept in memory. */
const signIn = (id: string) => {
  mocks.user = { id };
};

const post = (body: unknown) =>
  POST(
    new NextRequest("http://localhost/api/nutrition/fridge", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  mocks.user = null;
  mocks.reserve.mockReset().mockResolvedValue({ ok: true, allowance: AFTER });
  mocks.refund.mockReset().mockResolvedValue(REFUNDED);
  mocks.analyzePlate.mockReset().mockResolvedValue(ESTIMATE);
  mocks.detectIngredients.mockReset();
  mocks.planMeals.mockReset();
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("POST /api/nutrition/fridge, plate mode", () => {
  it("estimates a plate on 1 or 2 photos and spends a photo analysis", async () => {
    signIn("user-plate");
    const response = await post({ mode: "plate", locale: "fr", images: [PHOTO, PHOTO] });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ...ESTIMATE, allowance: AFTER });
    expect(mocks.reserve).toHaveBeenCalledWith("user-plate", "analyses");
    expect(mocks.analyzePlate).toHaveBeenCalledWith({ mode: "plate", locale: "fr", images: [PHOTO, PHOTO] });
    expect(mocks.refund).not.toHaveBeenCalled();
    expect(mocks.detectIngredients).not.toHaveBeenCalled();

    // Counts and timing in the logs, never the food
    const logged = vi.mocked(console.info).mock.calls.map((call) => String(call[0])).join("\n");
    expect(logged).toContain("[fridge] plate ok: 2 photo(s), 2 component(s)");
    expect(logged).not.toContain("Poulet");
  });

  it("answers 200 with no component when no food was seen, the use spent like an empty detection", async () => {
    signIn("user-no-food");
    const empty: PlateEstimate = { ...ESTIMATE, components: [], total: { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 }, note: "Un clavier." };
    mocks.analyzePlate.mockResolvedValue(empty);
    const response = await post({ mode: "plate", locale: "en", images: [PHOTO] });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ...empty, allowance: AFTER });
    expect(mocks.refund).not.toHaveBeenCalled();
  });

  it("gives the analysis back when the estimate fails", async () => {
    signIn("user-refused");
    mocks.analyzePlate.mockRejectedValue(new FridgeAiError("refused", "The request was declined"));
    const response = await post({ mode: "plate", locale: "fr", images: [PHOTO] });
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "REFUSED", allowance: REFUNDED });
    expect(mocks.refund).toHaveBeenCalledWith("user-refused", "analyses");
  });

  it("refuses a third photo before counting anything", async () => {
    signIn("user-three");
    const response = await post({ mode: "plate", locale: "fr", images: [PHOTO, PHOTO, PHOTO] });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "INVALID_INPUT" });
    expect(mocks.reserve).not.toHaveBeenCalled();
    expect(mocks.analyzePlate).not.toHaveBeenCalled();
  });

  it("answers 402 without calling Claude once the free analyses are used", async () => {
    signIn("user-quota");
    const used: FridgeAllowance = { unlimited: false, analysesLeft: 0, menusLeft: 1 };
    mocks.reserve.mockResolvedValue({ ok: false, allowance: used });
    const response = await post({ mode: "plate", locale: "fr", images: [PHOTO] });
    expect(response.status).toBe(402);
    expect(await response.json()).toEqual({ error: "QUOTA_EXCEEDED", allowance: used });
    expect(mocks.analyzePlate).not.toHaveBeenCalled();
  });
});
