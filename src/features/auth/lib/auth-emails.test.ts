import { describe, expect, it } from "vitest";
import { render } from "@react-email/components";
import { VerifyEmail } from "@emails/VerifyEmail";
import { AUTH_EMAIL_TEXTS, authEmailTexts } from "@emails/utils/auth-email-texts";
import { ResetPasswordEmail } from "@emails/ResetPasswordEmail";

const keysOf = (value: unknown, prefix = ""): string[] =>
  typeof value === "string" ? [prefix] : Object.entries(value as object).flatMap(([key, child]) => keysOf(child, prefix ? `${prefix}.${key}` : key));

describe("account e-mails", () => {
  it("have every text in the 7 languages", () => {
    const french = keysOf(AUTH_EMAIL_TEXTS.fr).sort();
    for (const [locale, texts] of Object.entries(AUTH_EMAIL_TEXTS)) {
      expect({ locale, keys: keysOf(texts).sort() }).toEqual({ locale, keys: french });
      for (const key of keysOf(texts)) expect(key.split(".").reduce((o: any, k) => o[k], texts).trim()).not.toBe("");
    }
  });

  it("are written in the member's language, French when it is unknown", async () => {
    const english = await render(VerifyEmail({ url: "https://saha-fit.com/api/auth/verify-email?token=t", locale: "en" }));
    expect(english).toContain("Confirm my e-mail address");
    expect(english).toContain("lang=\"en\"");
    const arabic = await render(ResetPasswordEmail({ url: "https://saha-fit.com/x", locale: "ar" }));
    expect(arabic).toContain("dir=\"rtl\"");
    expect(arabic).toContain(AUTH_EMAIL_TEXTS.ar.reset.button);
    expect(authEmailTexts("de")).toBe(AUTH_EMAIL_TEXTS.fr);
    expect(authEmailTexts(null)).toBe(AUTH_EMAIL_TEXTS.fr);
    // Names every object has are not languages
    expect(authEmailTexts("constructor")).toBe(AUTH_EMAIL_TEXTS.fr);
    expect(authEmailTexts("toString")).toBe(AUTH_EMAIL_TEXTS.fr);
  }, 20_000);
});
