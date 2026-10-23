import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ signUpEmail: vi.fn(), userFindUnique: vi.fn() }));

vi.mock("@/features/auth/server/signup-limit", () => ({ takeSignUp: () => true }));
vi.mock("@/features/auth/lib/better-auth", () => ({ auth: { api: { signUpEmail: mocks.signUpEmail } } }));
vi.mock("@/shared/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.userFindUnique } } }));

import { POST } from "./route";

const signUp = (body: unknown) =>
  POST(new NextRequest("https://saha-fit.com/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

const app = { email: "Karim@Example.com", password: "motdepasse", firstName: "Karim", lastName: "B", locale: "en" };

describe("POST /api/auth/signup (store app)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.userFindUnique.mockResolvedValue(null);
    mocks.signUpEmail.mockResolvedValue({ token: null, user: { id: "u1", email: "karim@example.com" } });
  });

  it("creates the account without choosing its role", async () => {
    const response = await signUp(app);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ user: { id: "u1", email: "karim@example.com" }, token: null });
    const body = mocks.signUpEmail.mock.calls[0][0].body;
    expect(body).not.toHaveProperty("role");
    expect(body).toMatchObject({ email: "Karim@Example.com", name: "Karim B", locale: "en" });
  });

  it("answers 409 EMAIL_ALREADY_EXISTS for an address that has an account, without creating anything", async () => {
    mocks.userFindUnique.mockResolvedValue({ id: "u0" });
    const response = await signUp(app);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "EMAIL_ALREADY_EXISTS" });
    expect(mocks.userFindUnique).toHaveBeenCalledWith({ where: { email: "karim@example.com" }, select: { id: true } });
    expect(mocks.signUpEmail).not.toHaveBeenCalled();
  });

  it("still answers 409 when better-auth itself refuses the address", async () => {
    mocks.signUpEmail.mockRejectedValue(Object.assign(new Error("User already exists. Use another email."), { body: { code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" } }));
    expect((await signUp(app)).status).toBe(409);
    mocks.signUpEmail.mockRejectedValue(new Error("database down"));
    expect((await signUp(app)).status).toBe(500);
  });
});
