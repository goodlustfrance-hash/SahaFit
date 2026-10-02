import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@react-email/components";
import { ProgramSentEmail } from "@emails/ProgramSentEmail";
import { NewSignupEmail } from "@emails/NewSignupEmail";

import { notifyNewSignup, signupMethod, signupName, SIGNUP_NOTIFICATION_RECIPIENTS } from "@/features/auth/lib/signup-notification";

// No database nor SMTP server in tests: the e-mail sent is recorded instead
const sent = vi.hoisted(() => ({ calls: [] as { to: string; subject: string; text: string }[], fail: false }));
vi.mock("@/shared/lib/prisma", () => ({ prisma: { user: { count: async () => 42 } } }));
vi.mock("@/shared/lib/mail/sendEmail", () => ({
  sendEmail: async (payload: { to: string; subject: string; text: string }) => {
    if (sent.fail) throw new Error("SMTP_NOT_CONFIGURED");
    sent.calls.push(payload);
  },
}));

describe("program sent by a coach", () => {
  it("shows the SahaFit logo, the coach's logo and name, and the link", async () => {
    const html = await render(
      ProgramSentEmail({
        coachName: "Karim Coach",
        programTitle: "Force 8 semaines",
        programUrl: "https://saha-fit.com/fr/programs/force-8",
        step: "open",
        coachLogoCid: "coach-logo",
      }),
    );
    expect(html).toContain("sahafit-logo-splash.png");
    expect(html).toContain("cid:coach-logo");
    expect(html).toContain("Karim Coach");
    expect(html).toContain("https://saha-fit.com/fr/programs/force-8");
    expect(html).toContain("Voir mon programme");
  });

  it("has no coach image without a logo, and asks a new client to sign up", async () => {
    const html = await render(
      ProgramSentEmail({ coachName: "Karim", programTitle: "Cardio", programUrl: "https://x.test/p", step: "sign_up", coachLogoCid: null }),
    );
    expect(html).not.toContain("cid:");
    expect(html).toContain("Créer mon compte et voir le programme");
  });

  it("asks a member with an account to accept the invitation", async () => {
    const html = await render(
      ProgramSentEmail({ coachName: "Karim", programTitle: "Cardio", programUrl: "https://x.test/p", step: "accept", coachLogoCid: null }),
    );
    expect(html).toContain("Voir et accepter le programme");
    expect(html).toContain("tant que tu n&#x27;as pas accepté");
  });
});

describe("new sign-up notification", () => {
  it("goes to the admin and the contact address, with the name and e-mail", async () => {
    expect(SIGNUP_NOTIFICATION_RECIPIENTS).toEqual(["goodlustfrance@gmail.com", "contact@saha-fit.com"]);
    const html = await render(NewSignupEmail({ name: "Amina B", email: "amina@example.com", method: "Google", date: "26/09/2026 18:00 UTC", total: 42 }));
    expect(html).toContain("Amina B");
    expect(html).toContain("amina@example.com");
    expect(html).toContain("Google");
  });

  it("names the person and the way they signed up", () => {
    expect(signupName({ email: "a@b.c", firstName: "Amina", lastName: "B", name: "x" })).toBe("Amina B");
    expect(signupName({ email: "a@b.c", name: "Sam" })).toBe("Sam");
    expect(signupName({ email: "a@b.c" })).toBe("(sans nom)");
    expect(signupMethod("/sign-up/email")).toBe("E-mail et mot de passe");
    expect(signupMethod("/callback/:id")).toBe("Google");
    expect(signupMethod(undefined)).toBe("Inconnue");
  });

  describe("when somebody signs up", () => {
    beforeEach(() => {
      sent.calls = [];
      sent.fail = false;
    });

    it("e-mails both addresses at once", async () => {
      await notifyNewSignup({ email: "amina@example.com", firstName: "Amina", lastName: "B", createdAt: new Date("2026-09-26T18:00:00Z") }, "/sign-up/email");
      expect(sent.calls).toHaveLength(1);
      expect(sent.calls[0].to).toBe("goodlustfrance@gmail.com, contact@saha-fit.com");
      expect(sent.calls[0].subject).toBe("Nouvelle inscription SahaFit : Amina B");
      expect(sent.calls[0].text).toContain("amina@example.com");
      expect(sent.calls[0].text).toContain("Nombre de comptes : 42");
    });

    it("never fails the sign-up when the e-mail cannot leave", async () => {
      sent.fail = true;
      await expect(notifyNewSignup({ email: "x@example.com" }, "/callback/:id")).resolves.toBeUndefined();
    });
  });
});
