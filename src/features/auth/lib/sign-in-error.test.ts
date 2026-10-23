import { describe, expect, it } from "vitest";
import zhCN from "locales/zh-CN";
import ru from "locales/ru";
import pt from "locales/pt";
import fr from "locales/fr";
import es from "locales/es";
import en from "locales/en";
import ar from "locales/ar";

import { idTokenRefusalOf, signInErrorMessageKey, signInPagePath, signInRefusalOf } from "./sign-in-error";

import { isRelativeAuthCallback } from "@/features/auth/lib/app-google-handoff";

describe("a refused Google or Apple sign-in", () => {
  it("is explained on the sign-in page when an unconfirmed e-mail account has the address", () => {
    // Website and the store app's browser tab: better-auth's errorCallbackURL gets ?error=account_not_linked
    expect(signInRefusalOf("account_not_linked")).toBe("account_not_linked");
    expect(signInErrorMessageKey("account_not_linked")).toBe("error.account_not_linked");
    // The phone's Google or Apple sheet: better-auth answers the ID token with this error
    expect(idTokenRefusalOf({ code: "OAUTH_LINK_ERROR", message: "account not linked" })).toBe("account_not_linked");
    // In every language: confirm the address with the link, or sign in with the password to get a new one
    for (const messages of [fr, en, es, pt, ru, zhCN, ar]) expect(messages.error.account_not_linked.length).toBeGreaterThan(60);
  });

  it("keeps saying that a suspended account is suspended, whatever better-auth calls it", () => {
    for (const code of ["banned", "BANNED_USER"]) {
      expect(signInRefusalOf(code)).toBe("banned");
      expect(signInErrorMessageKey(code)).toBe("error.account_banned");
    }
    expect(idTokenRefusalOf({ code: "BANNED_USER", message: "You have been banned from this application." })).toBe("banned");
  });

  it("only says that the sign-in failed for any other reason, and nothing when Google's page was closed", () => {
    for (const code of ["google_app", "invalid_code", "please_restart_the_process", "unable_to_link_account", "x"]) {
      expect(signInRefusalOf(code)).toBeNull();
      expect(signInErrorMessageKey(code)).toBe("error.signin_failed");
    }
    expect(idTokenRefusalOf({ code: "OAUTH_LINK_ERROR", message: "unable to create user" })).toBeNull();
    expect(idTokenRefusalOf({ code: "INVALID_TOKEN", message: "Invalid token" })).toBeNull();
    expect(idTokenRefusalOf(null)).toBeNull();
    for (const none of [null, undefined, "", "access_denied"]) expect(signInErrorMessageKey(none)).toBeNull();
  });

  it("leads to the sign-in page in the page's language, keeping the page to come back to", () => {
    expect(signInPagePath("fr")).toBe("/fr/auth/signin");
    expect(signInPagePath("en", { next: "/en/programs/x?week=2" })).toBe("/en/auth/signin?redirect=%2Fen%2Fprograms%2Fx%3Fweek%3D2");
    expect(signInPagePath("ar", { next: null, error: "account_not_linked" })).toBe("/ar/auth/signin?error=account_not_linked");
    // In a form better-auth accepts as an errorCallbackURL (a relative address)
    expect(isRelativeAuthCallback(signInPagePath("zh-CN", { next: "/zh-CN/tools/chef-ia" }))).toBe(true);
  });
});
