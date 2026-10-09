import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

const mocks = vi.hoisted(() => ({ markBellRead: vi.fn(), user: null as { id: string } | null }));
vi.mock("@/entities/user/model/get-server-session-user", () => ({ serverAuth: async () => mocks.user }));
vi.mock("@/features/notifications/server/bell.server", () => ({ markBellRead: mocks.markBellRead }));

const post = (body: unknown) =>
  POST(new Request("http://localhost/api/notifications/read", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  mocks.user = { id: "member-1" };
  mocks.markBellRead.mockReset().mockResolvedValue(undefined);
});

describe("POST /api/notifications/read", () => {
  it("answers 401 without a session and 400 for an empty request", async () => {
    mocks.user = null;
    expect((await post({ all: true })).status).toBe(401);
    mocks.user = { id: "member-1" };
    expect((await post({})).status).toBe(400);
    expect((await POST(new Request("http://localhost/api/notifications/read", { method: "POST", body: "not json" }))).status).toBe(400);
    expect(mocks.markBellRead).not.toHaveBeenCalled();
  });

  it("marks what the member saw, for that member", async () => {
    const response = await post({ notificationIds: ["n1"], announcementIds: ["a1"] });
    expect(await response.json()).toEqual({ ok: true });
    expect(mocks.markBellRead).toHaveBeenCalledWith("member-1", { notificationIds: ["n1"], announcementIds: ["a1"] });
    await post({ all: true });
    expect(mocks.markBellRead).toHaveBeenLastCalledWith("member-1", { all: true });
  });
});
