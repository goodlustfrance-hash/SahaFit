import { describe, expect, it, vi } from "vitest";

import { signupMethod, signupMethodKey, signupProvider } from "./signup-notification";

vi.mock("@/shared/lib/prisma", () => ({ prisma: { user: { count: async () => 0 } } }));
vi.mock("@/shared/lib/mail/sendEmail", () => ({ sendEmail: async () => undefined }));

describe("sign-up method", () => {
  it("tells the e-mail form, Google and Apple apart", () => {
    expect(signupMethodKey("/sign-up/email")).toBe("email");
    // Google on the website comes back through its callback; in the apps it is an identity token, like Apple's
    expect(signupMethodKey("/callback/:id", "google")).toBe("google");
    expect(signupMethodKey("/sign-in/social", "google")).toBe("google");
    expect(signupMethodKey("/sign-in/social", "apple")).toBe("apple");
    expect(signupMethodKey("/callback/:id")).toBe("google");
    expect(signupMethodKey("/admin/create-user")).toBe("other");
    expect(signupMethodKey(undefined)).toBe("other");
  });

  it("names it for the admin's e-mail", () => {
    expect(signupMethod("/sign-up/email")).toBe("E-mail et mot de passe");
    expect(signupMethod("/sign-in/social", "apple")).toBe("Apple");
    expect(signupMethod("/callback/:id", "google")).toBe("Google");
    expect(signupMethod("/admin/create-user")).toBe("/admin/create-user");
    expect(signupMethod(undefined)).toBe("Inconnue");
  });

  it("reads the provider from better-auth's endpoint context", () => {
    expect(signupProvider({ path: "/sign-in/social", body: { provider: "apple", idToken: { token: "…" } } })).toBe("apple");
    expect(signupProvider({ path: "/callback/:id", params: { id: "google" } })).toBe("google");
    expect(signupProvider({ path: "/sign-up/email", body: { email: "a@b.c" } })).toBeUndefined();
    expect(signupProvider(null)).toBeUndefined();
  });
});
