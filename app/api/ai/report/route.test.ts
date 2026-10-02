import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { POST } from "./route";

import { AI_REPORT_LIMITS } from "@/features/ai-report/model/ai-report";

const mocks = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  findFirst: vi.fn(),
  sendEmail: vi.fn(),
}));

vi.mock("@/shared/api/mobile-auth", () => ({
  getMobileCompatibleSession: async () => (mocks.user ? { user: mocks.user } : null),
}));
vi.mock("@/shared/lib/prisma", () => ({ prisma: { aiMessage: { findFirst: mocks.findFirst } } }));
vi.mock("@/shared/lib/mail/sendEmail", () => ({ sendEmail: mocks.sendEmail }));

/** Saved messages, with the member who owns their conversation. */
const MESSAGES = [
  { id: "answer-a", role: "assistant", content: "Saute le dîner, ce sera plus rapide.", userId: "user-a" },
  { id: "question-a", role: "user", content: "Que manger ce soir ?", userId: "user-a" },
  { id: "answer-b", role: "assistant", content: "La réponse donnée à un autre membre.", userId: "user-b" },
];

interface MessageWhere {
  id: string;
  role: string;
  conversation: { userId: string };
}

const signIn = (id: string) => {
  mocks.user = { id, email: `${id}@example.test` };
};

const post = (body: unknown, contentType = "application/json") =>
  POST(
    new NextRequest("http://localhost/api/ai/report", {
      method: "POST",
      headers: { "content-type": contentType },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

/** The one e-mail sent by the last request. */
const sentEmail = () => {
  expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
  return mocks.sendEmail.mock.calls[0][0] as { from: string; to: string; subject: string; text: string };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-02T12:34:56Z"));
  mocks.user = null;
  mocks.sendEmail.mockReset().mockResolvedValue({});
  // Prisma as the route queries it: an answer of the coach, in a conversation of this member
  mocks.findFirst.mockReset().mockImplementation(async ({ where }: { where: MessageWhere }) => {
    const row = MESSAGES.find(
      (message) => message.id === where.id && message.role === where.role && message.userId === where.conversation.userId,
    );
    return row ? { content: row.content } : null;
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/ai/report", () => {
  it("answers 401 without a session and sends nothing", async () => {
    const response = await post({ source: "chef", excerpt: "Un menu" });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "UNAUTHORIZED" });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("answers 400 for an invalid report and sends nothing", async () => {
    signIn("user-invalid");
    const invalid = [
      {},
      { source: "coach" },
      { source: "doctor", excerpt: "Un texte" },
      { source: "chef", excerpt: "   " },
      { source: "chef", excerpt: "x".repeat(AI_REPORT_LIMITS.excerptMax + 1) },
      { source: "chef", excerpt: "Un menu", reason: "x".repeat(AI_REPORT_LIMITS.reasonMax + 1) },
      // The Chef IA keeps nothing: no message id to give
      { source: "chef", excerpt: "Un menu", messageId: "answer-a" },
      { source: "coach", excerpt: "Une réponse", messageId: "x".repeat(65) },
    ];
    for (const body of invalid) {
      const response = await post(body);
      expect({ body, status: response.status }).toEqual({ body, status: 400 });
    }
    expect((await post("{not json")).status).toBe(400);
    // A cross-site form post never reaches the handler
    expect((await post(JSON.stringify({ source: "chef", excerpt: "Un menu" }), "text/plain")).status).toBe(415);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("refuses a coach message of another member, or the member's own question, with 404", async () => {
    signIn("user-a");
    for (const messageId of ["answer-b", "question-a", "unknown"]) {
      const response = await post({ source: "coach", messageId, excerpt: "Texte inventé par l'app" });
      expect({ messageId, status: response.status }).toEqual({ messageId, status: 404 });
    }
    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: { id: "answer-b", role: "assistant", conversation: { userId: "user-a" } },
      select: { content: true },
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("e-mails a coach answer once to the contact address, with the saved text rather than the app's", async () => {
    signIn("user-a");
    const response = await post({ source: "coach", messageId: "answer-a", excerpt: "Texte modifié par l'app", reason: "  Conseil dangereux  " });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });

    const email = sentEmail();
    expect(email.to).toBe("contact@saha-fit.com");
    expect(email.from).toBe("SahaFit <contact@saha-fit.com>");
    expect(email.subject).toBe("SahaFit – contenu IA signalé (Coach IA)");
    expect(email.text).toContain("Source : Coach IA");
    expect(email.text).toContain("Membre : user-a (user-a@example.test)");
    expect(email.text).toContain("Message : answer-a");
    expect(email.text).toContain("Date : 02/10/2026 12:34:56 UTC");
    expect(email.text).toContain("Raison : Conseil dangereux");
    expect(email.text).toContain("(tel qu'enregistré)");
    expect(email.text).not.toContain("non vérifié");
    expect(email.text).toContain("Saute le dîner, ce sera plus rapide.");
    expect(email.text).not.toContain("Texte modifié par l'app");
  });

  it("e-mails a coach answer without id as unverified, never as something the coach said", async () => {
    signIn("user-a");
    const response = await post({ source: "coach", excerpt: "Une réponse arrêtée en cours de route" });
    expect(response.status).toBe(200);

    const email = sentEmail();
    expect(email.text).toContain("Message : —");
    expect(email.text).toContain("non rattachée à un message enregistré");
    expect(email.text).toContain("Contenu signalé (envoyé par l'app, non vérifié) :\nUne réponse arrêtée en cours de route");
    expect(email.text).not.toContain("(tel qu'enregistré)");
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("e-mails a Chef IA result as sent by the app, labelled unverified, without a reason", async () => {
    signIn("user-chef");
    const response = await post({ source: "chef", excerpt: "lunch: Poulet au curry (520 kcal)" });
    expect(response.status).toBe(200);

    const email = sentEmail();
    expect(email.subject).toBe("SahaFit – contenu IA signalé (Chef IA)");
    expect(email.text).toContain("Message : —");
    expect(email.text).toContain("Raison : (non précisée)");
    expect(email.text).toContain("Contenu signalé (envoyé par l'app, non vérifié) :\nlunch: Poulet au curry (520 kcal)");
    expect(email.text).not.toContain("(tel qu'enregistré)");
    expect(email.text).not.toContain("non rattachée");
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("answers 503 when the e-mail cannot leave, so the app says it failed", async () => {
    signIn("user-smtp");
    mocks.sendEmail.mockRejectedValue(new Error("SMTP_NOT_CONFIGURED"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await post({ source: "chef", excerpt: "Un menu" });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "NOT_SENT" });
  });

  it("allows 10 reports an hour per member, then answers 429 without sending", async () => {
    signIn("user-busy");
    for (let index = 0; index < AI_REPORT_LIMITS.perHour; index += 1) {
      expect((await post({ source: "chef", excerpt: `Menu ${index}` })).status).toBe(200);
    }
    expect(mocks.sendEmail).toHaveBeenCalledTimes(AI_REPORT_LIMITS.perHour);

    const refused = await post({ source: "chef", excerpt: "Un menu de trop" });
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ error: "RATE_LIMITED" });
    expect(mocks.sendEmail).toHaveBeenCalledTimes(AI_REPORT_LIMITS.perHour);

    // Another member is not held back, and the hour passes
    signIn("user-other");
    expect((await post({ source: "chef", excerpt: "Un menu" })).status).toBe(200);
    signIn("user-busy");
    vi.setSystemTime(new Date("2026-10-02T13:35:00Z"));
    expect((await post({ source: "chef", excerpt: "Un menu, une heure plus tard" })).status).toBe(200);
  });
});
