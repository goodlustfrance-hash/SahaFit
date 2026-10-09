import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  publishAnnouncement: vi.fn(),
  deliverAnnouncement: vi.fn(),
  translateAnnouncement: vi.fn(),
  setNewsEmailOptIn: vi.fn(),
}));

/**
 * A stand-in for next-safe-action that keeps what matters here: the middlewares (the admin check) run before the
 * handler, the input goes through the schema, and an error reaches the caller.
 */
vi.mock("@/shared/api/safe-actions", () => {
  type Middleware = (args: { ctx: unknown; next: (args: { ctx: unknown }) => Promise<unknown> }) => Promise<unknown>;
  type Handler = (args: { parsedInput: unknown; ctx: unknown }) => Promise<unknown>;
  const client = (middlewares: Middleware[], schema?: { parse: (input: unknown) => unknown }) => ({
    use: (middleware: Middleware) => client([...middlewares, middleware], schema),
    schema: (next: { parse: (input: unknown) => unknown }) => client(middlewares, next),
    action: (handler: Handler) => async (input: unknown, user: { id: string; role: string }) => {
      const run = (index: number, ctx: unknown): Promise<unknown> =>
        index < middlewares.length
          ? middlewares[index]({ ctx, next: ({ ctx: nextCtx }) => run(index + 1, nextCtx) })
          : handler({ parsedInput: schema ? schema.parse(input) : input, ctx });
      return run(0, { user });
    },
  });
  return { ActionError: class ActionError extends Error {}, authenticatedActionClient: client([]) };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/announcements/server/announcements.server", () => ({
  AnnouncementError: class AnnouncementError extends Error {},
  publishAnnouncement: mocks.publishAnnouncement,
  saveAnnouncement: vi.fn(),
  unpublishAnnouncement: vi.fn(),
  deleteAnnouncement: vi.fn(),
}));
vi.mock("@/features/announcements/server/deliver-announcement.server", () => ({ deliverAnnouncement: mocks.deliverAnnouncement }));
vi.mock("@/features/announcements/server/translate-announcement.server", () => ({
  AnnouncementTranslationError: class AnnouncementTranslationError extends Error {},
  translateAnnouncement: mocks.translateAnnouncement,
}));
vi.mock("@/features/announcements/server/news-email.server", () => ({ setNewsEmailOptIn: mocks.setNewsEmailOptIn }));

import { setNewsEmailOptInAction } from "./news-email-opt-in.action";
import { publishAnnouncementAction, translateAnnouncementAction } from "./announcement-admin.action";

type Call = (input: unknown, user: { id: string; role: string }) => Promise<unknown>;
const ADMIN = { id: "admin-1", role: "admin" };
const MEMBER = { id: "member-1", role: "user" };

beforeEach(() => {
  mocks.publishAnnouncement.mockReset().mockResolvedValue({ id: "ann-1", status: "published" });
  mocks.deliverAnnouncement.mockReset().mockResolvedValue({ id: "ann-1", done: true });
  mocks.translateAnnouncement.mockReset().mockResolvedValue({ en: { title: "T", body: "B" } });
  mocks.setNewsEmailOptIn.mockReset().mockImplementation(async (_id: string, optIn: boolean) => optIn);
});

describe("announcement admin actions", () => {
  it("refuses a member, before anything is published or sent", async () => {
    await expect((publishAnnouncementAction as unknown as Call)({ id: "ann-1", push: true, email: true }, MEMBER)).rejects.toThrow(
      "Réservé aux administrateurs.",
    );
    await expect((translateAnnouncementAction as unknown as Call)({ title: "T", body: "B" }, MEMBER)).rejects.toThrow(
      "Réservé aux administrateurs.",
    );
    expect(mocks.publishAnnouncement).not.toHaveBeenCalled();
    expect(mocks.translateAnnouncement).not.toHaveBeenCalled();
  });

  it("publishes for an admin with the sendings asked, then starts them within the time budget", async () => {
    const result = await (publishAnnouncementAction as unknown as Call)({ id: "ann-1", push: true, email: false }, ADMIN);
    expect(mocks.publishAnnouncement).toHaveBeenCalledWith("ann-1", { push: true, email: false });
    expect(mocks.deliverAnnouncement).toHaveBeenCalledWith("ann-1", { deadline: expect.any(Number) });
    expect(result).toEqual({ announcement: { id: "ann-1", status: "published" }, progress: { id: "ann-1", done: true } });
  });

  it("translates the French title and text for an admin", async () => {
    expect(await (translateAnnouncementAction as unknown as Call)({ title: " Titre ", body: "Texte" }, ADMIN)).toEqual({
      translations: { en: { title: "T", body: "B" } },
    });
    expect(mocks.translateAnnouncement).toHaveBeenCalledWith({ title: "Titre", body: "Texte" });
  });
});

describe("setNewsEmailOptInAction", () => {
  it("turns the news e-mails on or off for the signed-in member only", async () => {
    expect(await (setNewsEmailOptInAction as unknown as Call)({ optIn: true }, MEMBER)).toEqual({ optIn: true });
    expect(mocks.setNewsEmailOptIn).toHaveBeenCalledWith("member-1", true);
  });
});
