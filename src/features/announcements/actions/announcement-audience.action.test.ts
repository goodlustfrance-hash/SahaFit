import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ announcementAudience: vi.fn() }));

/** A stand-in for next-safe-action that keeps what matters here: the middlewares (the admin check) run before the handler. */
vi.mock("@/shared/api/safe-actions", () => {
  type Middleware = (args: { ctx: unknown; next: (args: { ctx: unknown }) => Promise<unknown> }) => Promise<unknown>;
  type Handler = (args: { parsedInput: unknown; ctx: unknown }) => Promise<unknown>;
  const client = (middlewares: Middleware[]) => ({
    use: (middleware: Middleware) => client([...middlewares, middleware]),
    action: (handler: Handler) => async (input: unknown, user: { id: string; role: string }) => {
      const run = (index: number, ctx: unknown): Promise<unknown> =>
        index < middlewares.length
          ? middlewares[index]({ ctx, next: ({ ctx: nextCtx }) => run(index + 1, nextCtx) })
          : handler({ parsedInput: input, ctx });
      return run(0, { user });
    },
  });
  return { ActionError: class ActionError extends Error {}, authenticatedActionClient: client([]) };
});
vi.mock("./announcement-audience.server", () => ({ announcementAudience: mocks.announcementAudience }));

import { getAnnouncementAudienceAction } from "./announcement-audience.action";

type Call = (input: unknown, user: { id: string; role: string }) => Promise<unknown>;
const call = getAnnouncementAudienceAction as unknown as Call;

beforeEach(() => {
  mocks.announcementAudience.mockReset().mockResolvedValue({ members: 3 });
});

describe("getAnnouncementAudienceAction", () => {
  it("refuses a member before counting anything", async () => {
    await expect(call(undefined, { id: "member-1", role: "user" })).rejects.toThrow("Réservé aux administrateurs.");
    expect(mocks.announcementAudience).not.toHaveBeenCalled();
  });

  it("gives an admin the numbers", async () => {
    expect(await call(undefined, { id: "admin-1", role: "admin" })).toEqual({ audience: { members: 3 } });
  });
});
