import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

const mocks = vi.hoisted(() => ({
  serverAuth: vi.fn(),
  getAccess: vi.fn(),
  userFindUnique: vi.fn(),
  userUpdate: vi.fn(),
  programCoachUpdateMany: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/entities/user/model/get-server-session-user", () => ({ serverAuth: mocks.serverAuth }));
vi.mock("@/features/billing/server/access.server", () => ({ getAccess: mocks.getAccess }));
vi.mock("@/shared/lib/prisma", () => ({
  prisma: {
    user: { findUnique: mocks.userFindUnique, update: mocks.userUpdate },
    programCoach: { updateMany: mocks.programCoachUpdateMany },
    $transaction: mocks.transaction,
  },
}));

import { saveCoachLogoAction } from "./coach-logo.action";

const upload = (content: Uint8Array, type: string) => {
  const formData = new FormData();
  formData.append("logo", new File([content], "logo", { type }));
  return saveCoachLogoAction(formData);
};

/** A real 600x300 picture, so the test also runs the installed sharp the way the action does */
const picture = (format: "png" | "jpeg" | "webp") =>
  sharp({ create: { width: 600, height: 300, channels: 4, background: { r: 230, g: 120, b: 20, alpha: 1 } } })
    .toFormat(format)
    .toBuffer();

describe("a coach uploads a logo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.serverAuth.mockResolvedValue({ id: "coach" });
    mocks.userFindUnique.mockResolvedValue({ onboardingPreferences: { accountType: "coach" } });
    mocks.getAccess.mockResolvedValue({ coachPlan: "pro" });
    mocks.transaction.mockResolvedValue([]);
  });

  it.each(["png", "jpeg", "webp"] as const)("stores a %s logo as a PNG that fits inside 256x256", async (format) => {
    const result = await upload(await picture(format), `image/${format}`);

    expect(result).toEqual({ logoUrl: expect.stringMatching(/^data:image\/png;base64,/) });
    const stored = Buffer.from((result as { logoUrl: string }).logoUrl.split(",")[1], "base64");
    expect(await sharp(stored).metadata()).toMatchObject({ format: "png", width: 256, height: 128 });
    expect(mocks.userUpdate).toHaveBeenCalledWith({ where: { id: "coach" }, data: { coachLogo: (result as { logoUrl: string }).logoUrl } });
  });

  it("never hands an SVG sent as a PNG to sharp's decoders", async () => {
    const svg = new TextEncoder().encode("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\"><rect width=\"10\" height=\"10\"/></svg>");

    expect(await upload(svg, "image/png")).toEqual({ error: "INVALID_FILE" });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("refuses a GIF sent as a JPEG", async () => {
    const gif = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#000" } })
      .gif()
      .toBuffer();

    expect(await upload(gif, "image/jpeg")).toEqual({ error: "INVALID_FILE" });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("still refuses a declared type outside PNG, JPEG and WebP", async () => {
    expect(await upload(await picture("png"), "image/svg+xml")).toEqual({ error: "INVALID_FILE" });
  });

  it("refuses a member without a coach plan before reading the file", async () => {
    mocks.getAccess.mockResolvedValue({ coachPlan: null });

    expect(await upload(await picture("png"), "image/png")).toEqual({ error: "NOT_A_COACH" });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});
