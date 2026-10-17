import { describe, expect, it } from "vitest";

import { acceptableSignUpName } from "./sign-up-name";

/** What Google's mapProfileToUser gives better-auth (better-auth.ts) */
const google = (name: string, firstName: string, lastName: string) => ({
  name,
  firstName,
  lastName,
  email: "karim@example.com",
  image: "https://lh3.googleusercontent.com/a/photo",
  emailVerified: true,
  role: "user",
});

describe("the names of a new account", () => {
  it("keeps a normal Google name as it is", () => {
    const user = google("Karim Benali", "Karim", "Benali");
    expect(acceptableSignUpName(user)).toBe(user);
  });

  it("replaces an objectionable one by what a nameless account has, without blocking the sign-up", () => {
    for (const user of [
      google("Karim Salope", "Karim", "Salope"),
      google("Karim", "Fils de pute", ""),
      google("Karim", "", "ENCULÉ"),
      google("Сука Иванов", "", ""),
    ]) {
      expect(acceptableSignUpName(user)).toEqual({ ...user, name: "karim@example.com", firstName: "", lastName: "" });
    }
  });

  it("leaves the other fields alone, and an account without names (Apple) untouched", () => {
    const replaced = acceptableSignUpName(google("Connard", "Connard", ""));
    expect(replaced).toMatchObject({
      email: "karim@example.com",
      image: "https://lh3.googleusercontent.com/a/photo",
      emailVerified: true,
      role: "user",
    });

    const apple = { name: "amina@privaterelay.appleid.com", firstName: "", lastName: "", email: "amina@privaterelay.appleid.com" };
    expect(acceptableSignUpName(apple)).toBe(apple);
    expect(acceptableSignUpName({ name: "putain", email: undefined })).toEqual({ name: "", email: undefined, firstName: "", lastName: "" });
  });
});
