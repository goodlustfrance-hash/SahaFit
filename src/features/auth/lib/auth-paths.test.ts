import { describe, expect, it } from "vitest";

import { authPathOf, isClosedAuthPath } from "./auth-paths";

describe("closed better-auth endpoints", () => {
  it("are closed whatever the spelling of the address", () => {
    for (const path of [
      "/api/auth/admin/set-role",
      "/api/auth/admin/set-role/",
      "/api/auth/Admin/list-users",
      "/api/auth//admin/remove-user",
      "/api/auth/%61dmin/impersonate-user",
      "/api/auth/link-social",
      "/api/auth/LINK-SOCIAL/",
      "/api/auth/sign-up/email",
      "/api/auth/%E0%A4%A",
    ]) {
      expect({ path, closed: isClosedAuthPath(path) }).toEqual({ path, closed: true });
    }
  });

  it("leave the endpoints the app uses open", () => {
    for (const path of [
      "/api/auth/sign-in/email",
      "/api/auth/sign-in/social",
      "/api/auth/get-session",
      "/api/auth/sign-out",
      "/api/auth/update-user",
      "/api/auth/forget-password",
      "/api/auth/reset-password",
      "/api/auth/verify-email",
      "/api/auth/callback/google",
    ]) {
      expect({ path, closed: isClosedAuthPath(path) }).toEqual({ path, closed: false });
    }
    expect(authPathOf("/api/auth/Update-User/")).toBe("/update-user");
  });
});
