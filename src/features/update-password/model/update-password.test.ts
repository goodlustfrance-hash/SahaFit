import { beforeEach, describe, expect, it, vi } from "vitest";

import { updateUserPassword } from "./update-password.action";

import { legacyPasswordHash } from "@/features/auth/lib/password-hash";

const SECRET = "test-secret-for-password-hashes-0123456789";

const mocks = vi.hoisted(() => ({ findFirst: vi.fn(), update: vi.fn(), deleteSessions: vi.fn() }));

// Hoisted above the imports by vitest
vi.mock("@/env", () => ({ env: { BETTER_AUTH_SECRET: "test-secret-for-password-hashes-0123456789" } }));
vi.mock("@/shared/lib/prisma", () => ({
  prisma: { account: { findFirst: mocks.findFirst }, user: { update: mocks.update }, session: { deleteMany: mocks.deleteSessions } },
}));
vi.mock("@/shared/api/safe-actions", () => ({ ActionError: class ActionError extends Error {} }));
vi.mock("@/shared/api/mobile-safe-actions", () => ({ mobileAuthenticatedActionClient: { schema: () => ({ action: () => undefined }) } }));

const newPasswordWritten = () => mocks.update.mock.calls[0][0].data.accounts.update.data.password as string;

describe("updateUserPassword", () => {
  beforeEach(() => {
    mocks.findFirst.mockReset();
    mocks.update.mockReset().mockResolvedValue({ id: "u1" });
    mocks.deleteSessions.mockReset().mockResolvedValue({ count: 0 });
  });

  it("signs out every other device, keeping the current session", async () => {
    mocks.findFirst.mockResolvedValue({ id: "acc1", password: legacyPasswordHash("OldPassword1!", SECRET) });
    await updateUserPassword("u1", "OldPassword1!", "NewPassword1!", "NewPassword1!", "current-token");
    expect(mocks.deleteSessions).toHaveBeenCalledWith({ where: { userId: "u1", token: { not: "current-token" } } });
  }, 20_000);

  it("accepts the current password on a legacy hash and stores the new one as scrypt", async () => {
    mocks.findFirst.mockResolvedValue({ id: "acc1", password: legacyPasswordHash("OldPassword1!", SECRET) });
    await updateUserPassword("u1", "OldPassword1!", "NewPassword1!", "NewPassword1!");
    expect(mocks.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "u1", providerId: "credential" } }));
    expect(newPasswordWritten()).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);
  }, 20_000);

  it("refuses a wrong current password", async () => {
    mocks.findFirst.mockResolvedValue({ id: "acc1", password: legacyPasswordHash("OldPassword1!", SECRET) });
    await expect(updateUserPassword("u1", "Nope1234!", "NewPassword1!", "NewPassword1!")).rejects.toThrow("INVALID_CURRENT_PASSWORD");
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.deleteSessions).not.toHaveBeenCalled();
  });

  it("refuses an account without a password (Google sign-in) instead of failing", async () => {
    mocks.findFirst.mockResolvedValue(null);
    await expect(updateUserPassword("u1", "OldPassword1!", "NewPassword1!", "NewPassword1!")).rejects.toThrow("INVALID_CURRENT_PASSWORD");
  });
});
