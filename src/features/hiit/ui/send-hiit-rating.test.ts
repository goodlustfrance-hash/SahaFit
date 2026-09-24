import { beforeEach, describe, expect, it, vi } from "vitest";

import { sendHiitRating } from "./send-hiit-rating";

const mocks = vi.hoisted(() => ({ action: vi.fn() }));

vi.mock("@/features/workout-session/actions/rate-workout-session.action", () => ({
  rateWorkoutSessionAction: (input: unknown) => mocks.action(input),
}));

beforeEach(() => {
  mocks.action.mockReset();
});

describe("sendHiitRating", () => {
  it("sends the feeling (or null) of the session and answers ok once the server copy is updated", async () => {
    mocks.action.mockResolvedValue({ data: { success: true, updated: true } });
    expect(await sendHiitRating("hiit-1", 4)).toBe("ok");
    expect(mocks.action).toHaveBeenLastCalledWith({ id: "hiit-1", rating: 4 });
    expect(await sendHiitRating("hiit-1", null)).toBe("ok");
    expect(mocks.action).toHaveBeenLastCalledWith({ id: "hiit-1", rating: null });
  });

  it("answers not_found when the account has no such session, or the input can never be accepted", async () => {
    mocks.action.mockResolvedValue({ data: { success: true, updated: false } });
    expect(await sendHiitRating("hiit-2", 3)).toBe("not_found");
    mocks.action.mockResolvedValue({ validationErrors: { id: { _errors: ["too long"] } } });
    expect(await sendHiitRating("hiit-2", 3)).toBe("not_found");
  });

  it("answers failed when signed out, offline or on a server error, so the feeling is sent again later", async () => {
    mocks.action.mockResolvedValue({ serverError: "Not authenticated" });
    expect(await sendHiitRating("hiit-3", 5)).toBe("failed");
    mocks.action.mockResolvedValue(undefined);
    expect(await sendHiitRating("hiit-3", 5)).toBe("failed");
    mocks.action.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await sendHiitRating("hiit-3", 5)).toBe("failed");
  });
});
