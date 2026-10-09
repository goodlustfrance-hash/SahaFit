import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createTransport: vi.fn(),
  sendMail: vi.fn(),
  env: { SMTP_HOST: "smtp.test" as string | undefined, SMTP_PORT: 587, SMTP_SECURE: false } as Record<string, unknown>,
}));

vi.mock("nodemailer", () => ({
  default: {
    createTransport: (options: unknown) => {
      mocks.createTransport(options);
      return { sendMail: mocks.sendMail };
    },
  },
}));
vi.mock("@react-email/components", () => ({ render: async () => "<p>html</p>" }));
vi.mock("@/env", () => ({ env: mocks.env }));

import { sendEmail, SMTP_TIMEOUTS } from "./sendEmail";

describe("sendEmail", () => {
  beforeEach(() => {
    mocks.sendMail.mockReset().mockResolvedValue({ messageId: "m1" });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("waits a bounded time on the server, well within the time limit of a Vercel function", () => {
    expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining(SMTP_TIMEOUTS));
    for (const ms of Object.values(SMTP_TIMEOUTS)) expect(ms).toBeLessThanOrEqual(20_000);
  });

  it("passes the extra headers on (the mailbox's one-click unsubscribe)", async () => {
    const headers = { "List-Unsubscribe": "<https://x.test/u>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
    await sendEmail({ to: "a@b.c", subject: "S", text: "T", headers });
    expect(mocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: "a@b.c", subject: "S", text: "T", headers }));
  });

  it("says so when no server is configured, and passes the server's error on", async () => {
    mocks.env.SMTP_HOST = undefined;
    await expect(sendEmail({ to: "a@b.c", subject: "S", text: "T" })).rejects.toThrow("SMTP_NOT_CONFIGURED");
    mocks.env.SMTP_HOST = "smtp.test";
    mocks.sendMail.mockRejectedValueOnce(Object.assign(new Error("Connection timeout"), { code: "ETIMEDOUT" }));
    await expect(sendEmail({ to: "a@b.c", subject: "S", text: "T" })).rejects.toMatchObject({ code: "ETIMEDOUT" });
  });
});
