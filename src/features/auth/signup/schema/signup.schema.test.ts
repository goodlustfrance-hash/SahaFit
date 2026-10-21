import { describe, expect, it } from "vitest";

import { signUpSchema } from "./signup.schema";

const form = {
  firstName: "Léa",
  lastName: "Martin",
  email: "lea@example.test",
  password: "motdepasse",
  verifyPassword: "motdepasse",
  accountType: "individual",
};

describe("signUpSchema source", () => {
  it("carries the source of the visitor's link", () => {
    expect(signUpSchema.parse({ ...form, source: "instagram" }).source).toBe("instagram");
    expect(signUpSchema.parse(form).source).toBeUndefined();
  });

  it("drops a source that cannot be one instead of failing the sign-up", () => {
    const parsed = signUpSchema.safeParse({ ...form, source: "x".repeat(500) });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.source).toBeUndefined();
    expect(signUpSchema.safeParse({ ...form, source: 42 }).success).toBe(true);
  });
});
