import { describe, expect, it } from "vitest";

import { acceptableSignUpName } from "./sign-up-name";

import type { SessionUser } from "@/entities/user/types/session-user";

import { displayName } from "@/entities/user/lib/display-name";

/** What Google's mapProfileToUser gives better-auth (better-auth.ts) */
const google = (name: string, firstName: string, lastName: string, email = "karim.benali@gmail.com") => ({
  name,
  firstName,
  lastName,
  email,
  image: "https://lh3.googleusercontent.com/a/photo",
  emailVerified: true,
  role: "user",
});

describe("the names of a new account", () => {
  it("keeps a normal Google name as it is", () => {
    const user = google("Karim Benali", "Karim", "Benali");
    expect(acceptableSignUpName(user)).toBe(user);
  });

  it("names the account the way the header shows a nameless one instead of an objectionable name, without blocking the sign-up", () => {
    for (const user of [
      google("Karim Salope", "Karim", "Salope"),
      google("Karim", "Fils de pute", ""),
      google("Karim", "", "ENCULÉ"),
      google("Сука Иванов", "", ""),
    ]) {
      const named = acceptableSignUpName(user);
      expect(named).toEqual({ ...user, name: "Karim benali", firstName: "", lastName: "" });
      // Never the address itself: the name is the coach's name of their programs, invitations and link previews
      expect(named.name).not.toContain("@");
      expect(displayName({ ...named, name: "" } as SessionUser)).toBe(named.name);
    }
  });

  it("leaves the name empty when the address is objectionable too", () => {
    expect(acceptableSignUpName(google("Salope", "", "", "salope@gmail.com"))).toMatchObject({ name: "", firstName: "", lastName: "" });
  });

  it("leaves the other fields alone, and an account without names (Apple) untouched", () => {
    const replaced = acceptableSignUpName(google("Connard", "Connard", ""));
    expect(replaced).toMatchObject({
      email: "karim.benali@gmail.com",
      image: "https://lh3.googleusercontent.com/a/photo",
      emailVerified: true,
      role: "user",
    });

    const apple = { name: "amina@privaterelay.appleid.com", firstName: "", lastName: "", email: "amina@privaterelay.appleid.com" };
    expect(acceptableSignUpName(apple)).toBe(apple);
    expect(acceptableSignUpName({ name: "putain", email: undefined })).toEqual({ name: "", email: undefined, firstName: "", lastName: "" });
  });
});
