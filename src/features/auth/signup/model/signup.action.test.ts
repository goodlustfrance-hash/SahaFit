import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signUpEmail: vi.fn(),
  userFindUnique: vi.fn(),
  userUpdate: vi.fn(),
  incrementUsage: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "Mozilla/5.0", "x-real-ip": "203.0.113.7" }) }));
vi.mock("locales/server", () => ({ getI18n: async () => (key: string) => key, getCurrentLocale: async () => "fr" }));
vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/shared/lib/analytics/server", () => ({ setupAnalytics: vi.fn() }));
vi.mock("@/shared/lib/analytics/events", () => ({ LogEvents: {} }));
vi.mock("@/features/auth/server/signup-limit", () => ({ takeSignUp: () => true }));
vi.mock("@/features/usage/server/usage.server", () => ({ incrementUsage: mocks.incrementUsage }));
vi.mock("@/features/auth/lib/better-auth", () => ({ auth: { api: { signUpEmail: mocks.signUpEmail } } }));
vi.mock("@/shared/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.userFindUnique, update: mocks.userUpdate } } }));

import { signUpAction } from "./signup.action";

const form = {
  firstName: "Lina",
  lastName: "Benali",
  email: "Lina@Example.com",
  password: "motdepasse",
  verifyPassword: "motdepasse",
  accountType: "individual" as const,
  next: "/fr/programs/x",
  source: "instagram",
};

describe("sign-up with an e-mail and a password", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.userFindUnique.mockResolvedValue(null);
    mocks.userUpdate.mockResolvedValue({});
    mocks.signUpEmail.mockResolvedValue({ token: null, user: { id: "u1", email: "lina@example.com" } });
  });

  it("creates the account without choosing its role, and counts the sign-up", async () => {
    const result = await signUpAction(form);
    expect(result?.serverError).toBeUndefined();
    const body = mocks.signUpEmail.mock.calls[0][0].body;
    expect(body).not.toHaveProperty("role");
    expect(body).toMatchObject({ email: "Lina@Example.com", firstName: "Lina", callbackURL: "/onboarding?next=%2Ffr%2Fprograms%2Fx", locale: "fr" });
    expect(mocks.userFindUnique).toHaveBeenCalledWith({ where: { email: "lina@example.com" }, select: { id: true } });
    expect(mocks.userUpdate).toHaveBeenCalledWith({ where: { id: "u1" }, data: { onboardingPreferences: { accountType: "individual" } } });
    expect(mocks.incrementUsage).toHaveBeenCalledWith("signup_source", "instagram");
  });

  it("says that the e-mail already exists, never counted as a sign-up (better-auth 1.6 would answer with a made-up account)", async () => {
    mocks.userFindUnique.mockResolvedValue({ id: "u0" });
    const result = await signUpAction(form);
    expect(result?.serverError).toBe("backend_errors.EMAIL_ALREADY_EXISTS");
    expect(mocks.signUpEmail).not.toHaveBeenCalled();
    expect(mocks.userUpdate).not.toHaveBeenCalled();
    expect(mocks.incrementUsage).not.toHaveBeenCalled();
  });

  it("still reads better-auth's own refusal of an existing address, under its old and new codes", async () => {
    for (const code of ["USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"]) {
      mocks.signUpEmail.mockRejectedValueOnce(Object.assign(new Error("User already exists."), { body: { code } }));
      expect((await signUpAction(form))?.serverError).toBe("backend_errors.EMAIL_ALREADY_EXISTS");
    }
    mocks.signUpEmail.mockRejectedValueOnce(Object.assign(new Error("Field not allowed to be set"), { body: { code: "FIELD_NOT_ALLOWED" } }));
    expect((await signUpAction(form))?.serverError).toBe("error.generic_error");
    expect(mocks.incrementUsage).not.toHaveBeenCalled();
  });
});
