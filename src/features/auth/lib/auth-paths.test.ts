import { describe, expect, it } from "vitest";
import { admin } from "better-auth/plugins";
import { requestPasswordReset, sendVerificationEmail, setPassword, updateSession, verifyPassword } from "better-auth/api";

import { ADMIN_PLUGIN_PATHS, authPathOf, CLOSED_AUTH_PATHS, EMAIL_SENDING_PATHS, isClosedAuthPath, LIVE_SESSION_PATHS } from "./auth-paths";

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
      "/api/auth/admin/get-user",
      "/api/auth/admin/update-user",
      "/api/auth/update-session",
      "/api/auth/Verify-Password",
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
      "/api/auth/request-password-reset",
      "/api/auth/reset-password",
      "/api/auth/verify-email",
      "/api/auth/callback/google",
    ]) {
      expect({ path, closed: isClosedAuthPath(path) }).toEqual({ path, closed: false });
    }
    expect(authPathOf("/api/auth/Update-User/")).toBe("/update-user");
  });

  it("name every endpoint of the admin plugin, so that better-auth closes them too (disabledPaths)", () => {
    const paths = Object.values(admin().endpoints).map((endpoint) => endpoint.path);
    expect(paths.filter((path) => !ADMIN_PLUGIN_PATHS.includes(path))).toEqual([]);
  });

  it("close the session update and the password check of better-auth, which nothing in the app calls", () => {
    expect(CLOSED_AUTH_PATHS).toEqual(expect.arrayContaining([updateSession().path, verifyPassword.path]));
  });
});

describe("guarded better-auth endpoints", () => {
  it("limit the e-mails of the password reset request and of the confirmation e-mail", () => {
    for (const endpoint of [requestPasswordReset, sendVerificationEmail]) expect(EMAIL_SENDING_PATHS.has(endpoint.path)).toBe(true);
    expect(EMAIL_SENDING_PATHS.has("/forget-password")).toBe(false);
  });

  it("only list account endpoints reachable over HTTP: setting a first password is server-only", () => {
    expect((setPassword as { path?: string }).path).toBeUndefined();
    expect(LIVE_SESSION_PATHS.has("/set-password")).toBe(false);
    expect(LIVE_SESSION_PATHS.has("/change-password")).toBe(true);
  });
});
