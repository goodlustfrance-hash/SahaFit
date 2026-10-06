import { describe, expect, it, vi } from "vitest";

vi.mock("@/shared/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/shared/lib/mail/sendEmail", () => ({ sendEmail: vi.fn() }));

import { coachReportEmail } from "./coach-report.server";

describe("e-mail of a reported coach program", () => {
  it("gives the team the program, the coach with their admin page, the member and the reason", () => {
    const { subject, text } = coachReportEmail(
      {
        member: { id: "u1", email: "amina@example.com" },
        program: { id: "p1", slug: "force-4", title: "Force 4 semaines", coach: { id: "c1", email: "karim@example.com", name: "Karim B" } },
        reason: "  Propos insultants  ",
        date: new Date("2026-10-03T08:00:00Z"),
      },
      "https://saha-fit.com",
    );
    expect(subject).toBe("SahaFit – programme de coach signalé (Karim B)");
    expect(text).toContain("Programme : Force 4 semaines");
    expect(text).toContain("Lien : https://saha-fit.com/fr/programs/force-4");
    expect(text).toContain("Coach : Karim B (karim@example.com)");
    expect(text).toContain("https://saha-fit.com/fr/admin/users/c1");
    expect(text).toMatch(/Gérer le programme \(le passer en brouillon\) : https:\/\/saha-fit\.com\/fr\/admin\/programs\/[^/]+\/edit/);
    expect(text).toContain("Membre : u1 (amina@example.com)");
    expect(text).toContain("Raison : Propos insultants");
  });

  it("says when no reason was given", () => {
    const { text } = coachReportEmail(
      {
        member: { id: "u1", email: "a@b.c" },
        program: { id: "p1", slug: "s", title: "T", coach: { id: "c1", email: "c@d.e", name: "C" } },
        date: new Date(),
      },
      "https://saha-fit.com",
    );
    expect(text).toContain("Raison : (non précisée)");
  });
});
