import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAccess: vi.fn(),
  prisma: {
    exercise: { create: vi.fn() },
    programSessionExercise: { findUnique: vi.fn(), update: vi.fn() },
  },
}));

// The action client hands back the handler itself: the test calls it with the signed-in member as its context
vi.mock("@/shared/api/safe-actions", () => {
  const client = { schema: () => client, action: (handler: unknown) => handler };
  return { ActionError: class ActionError extends Error {}, authenticatedActionClient: client };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/shared/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/features/billing/server/access.server", () => ({ getAccess: mocks.getAccess }));

import { createCoachExerciseAction, updateProgramExerciseMediaAction } from "./coach-exercise.action";

type User = { id: string; role: string };
type Run<I> = (args: { parsedInput: I; ctx: { user: User } }) => Promise<unknown>;
const create = createCoachExerciseAction as unknown as Run<{ name: string; description: string; video: string; imageUrl: string }>;
const setMedia = updateProgramExerciseMediaAction as unknown as Run<{ programSessionExerciseId: string; video: string; imageUrl: string }>;

const coach: User = { id: "coach-1", role: "user" };
const ADILO = "<iframe src=\"https://adilo.bigcommand.com/watch/AbC123\" allowfullscreen></iframe>";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAccess.mockResolvedValue({ coachPlan: "coach_pro" });
  mocks.prisma.exercise.create.mockImplementation(async ({ data }: { data: unknown }) => ({ id: "ex-1", ...(data as object), attributes: [] }));
  mocks.prisma.programSessionExercise.findUnique.mockResolvedValue({
    id: "pse-1",
    session: { week: { program: { ownerId: "coach-1", slug: "mon-programme" } } },
  });
  mocks.prisma.programSessionExercise.update.mockImplementation(async ({ data }: { data: object }) => ({ id: "pse-1", ...data }));
});

describe("createCoachExerciseAction", () => {
  it("creates a custom exercise of the coach, with the video's player address", async () => {
    await create({ parsedInput: { name: "Pompes lestées", description: "", video: ADILO, imageUrl: "https://cdn.example/photo.jpg" }, ctx: { user: coach } });
    expect(mocks.prisma.exercise.create.mock.calls[0][0].data).toMatchObject({
      name: "Pompes lestées",
      description: null,
      fullVideoUrl: "https://adilo.bigcommand.com/watch/AbC123",
      fullVideoImageUrl: "https://cdn.example/photo.jpg",
      isCustom: true,
      ownerId: "coach-1",
    });
  });

  it("stores the instructions as text, never as HTML of the coach", async () => {
    await create({
      parsedInput: { name: "Pompes", description: "Dos droit\n<img src=x onerror=\"alert(1)\">", video: "", imageUrl: "" },
      ctx: { user: coach },
    });
    expect(mocks.prisma.exercise.create.mock.calls[0][0].data.description).toBe(
      "Dos droit<br />&lt;img src=x onerror=&quot;alert(1)&quot;&gt;",
    );
  });

  it("is refused without a coach plan", async () => {
    mocks.getAccess.mockResolvedValue({ coachPlan: null });
    await expect(create({ parsedInput: { name: "Pompes", description: "", video: "", imageUrl: "" }, ctx: { user: coach } })).rejects.toThrow("NOT_ALLOWED");
    expect(mocks.prisma.exercise.create).not.toHaveBeenCalled();
  });

  it("refuses an insult in the name or the instructions, except from an administrator", async () => {
    await expect(create({ parsedInput: { name: "Pompes de connard", description: "", video: "", imageUrl: "" }, ctx: { user: coach } })).rejects.toThrow(
      "OBJECTIONABLE_TEXT",
    );
    await expect(create({ parsedInput: { name: "Pompes", description: "Allez salope", video: "", imageUrl: "" }, ctx: { user: coach } })).rejects.toThrow(
      "OBJECTIONABLE_TEXT",
    );
    expect(mocks.prisma.exercise.create).not.toHaveBeenCalled();
    await create({ parsedInput: { name: "Pompes de connard", description: "", video: "", imageUrl: "" }, ctx: { user: { id: "admin-1", role: "admin" } } });
    expect(mocks.prisma.exercise.create).toHaveBeenCalledTimes(1);
  });

  it("refuses a video of another site and a photo that is not an image", async () => {
    await expect(
      create({ parsedInput: { name: "Pompes", description: "", video: "https://example.com/v", imageUrl: "" }, ctx: { user: coach } }),
    ).rejects.toThrow("INVALID_VIDEO_URL");
    await expect(
      create({ parsedInput: { name: "Pompes", description: "", video: "", imageUrl: "http://cdn.example/photo.jpg" }, ctx: { user: coach } }),
    ).rejects.toThrow("INVALID_IMAGE_URL");
  });
});

describe("updateProgramExerciseMediaAction", () => {
  it("sets the owner's video and photo, and clears them with empty fields", async () => {
    await setMedia({ parsedInput: { programSessionExerciseId: "pse-1", video: "https://vimeo.com/76979871", imageUrl: "" }, ctx: { user: coach } });
    expect(mocks.prisma.programSessionExercise.update.mock.calls[0][0].data).toEqual({ videoUrl: "https://player.vimeo.com/video/76979871", imageUrl: null });
    await setMedia({ parsedInput: { programSessionExerciseId: "pse-1", video: "", imageUrl: "" }, ctx: { user: coach } });
    expect(mocks.prisma.programSessionExercise.update.mock.calls[1][0].data).toEqual({ videoUrl: null, imageUrl: null });
  });

  it("is refused on another member's program", async () => {
    await expect(
      setMedia({ parsedInput: { programSessionExerciseId: "pse-1", video: "", imageUrl: "" }, ctx: { user: { id: "someone", role: "user" } } }),
    ).rejects.toThrow("NOT_ALLOWED");
    expect(mocks.prisma.programSessionExercise.update).not.toHaveBeenCalled();
  });

  it("lets an administrator change any program", async () => {
    mocks.getAccess.mockResolvedValue({ coachPlan: null });
    await setMedia({ parsedInput: { programSessionExerciseId: "pse-1", video: "", imageUrl: "" }, ctx: { user: { id: "admin", role: "admin" } } });
    expect(mocks.prisma.programSessionExercise.update).toHaveBeenCalled();
  });
});
