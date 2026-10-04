import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ user: null as { id: string } | null, record: vi.fn() }));
vi.mock("@/shared/api/mobile-auth", () => ({
  getMobileCompatibleSession: async () => (mocks.user ? { user: mocks.user } : null),
}));
vi.mock("@/features/fridge/server/fridge-consent.server", () => ({ recordFridgeConsent: mocks.record }));

import { POST } from "./route";

const post = () => POST(new NextRequest("http://localhost/api/nutrition/fridge/consent", { method: "POST" }));

beforeEach(() => {
  mocks.user = { id: "u1" };
  mocks.record.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("POST /api/nutrition/fridge/consent", () => {
  it("records the signed-in member's agreement", async () => {
    const response = await post();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(mocks.record).toHaveBeenCalledWith("u1");
  });

  it("answers 401 to a visitor and 503 when the agreement cannot be saved", async () => {
    mocks.user = null;
    expect((await post()).status).toBe(401);
    expect(mocks.record).not.toHaveBeenCalled();
    mocks.user = { id: "u1" };
    mocks.record.mockRejectedValue(new Error("down"));
    const response = await post();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "CONSENT_UNAVAILABLE" });
  });
});
