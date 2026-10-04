import { describe, expect, it, vi } from "vitest";

vi.mock("../lib/auth-client", () => ({ authClient: {} }));

import { appleNameUpdate } from "./apple-sign-in";

describe("appleNameUpdate", () => {
  it("names a new Apple account (named after its e-mail) with the name the phone gave", () => {
    expect(appleNameUpdate({ givenName: " Lina ", familyName: "Benali" }, { name: "x7@privaterelay.appleid.com", email: "x7@privaterelay.appleid.com" })).toEqual({
      name: "Lina Benali",
      firstName: "Lina",
      lastName: "Benali",
    });
    expect(appleNameUpdate({ givenName: "Lina", familyName: null }, { name: "", email: "a@b.c" })).toEqual({ name: "Lina", firstName: "Lina", lastName: "" });
  });

  it("keeps the name of an account that already has one (an e-mail or Google account linked to Apple)", () => {
    expect(appleNameUpdate({ givenName: "Lina", familyName: "Benali" }, { name: "Lina B.", email: "lina@mail.fr" })).toBeNull();
  });

  it("changes nothing when the phone gave no name (every sign-in after the first)", () => {
    expect(appleNameUpdate({ givenName: null, familyName: "  " }, { name: "a@b.c", email: "a@b.c" })).toBeNull();
    expect(appleNameUpdate(null, { name: "a@b.c", email: "a@b.c" })).toBeNull();
  });
});
