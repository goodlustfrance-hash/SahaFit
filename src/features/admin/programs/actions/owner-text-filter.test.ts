import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  programFindUnique: vi.fn(),
  weekFindUnique: vi.fn(),
  weekUpdate: vi.fn(),
  sessionFindUnique: vi.fn(),
  exerciseFindUnique: vi.fn(),
  exerciseCreate: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/features/auth/lib/better-auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));
vi.mock("@/shared/lib/prisma", () => ({
  prisma: {
    program: { findUnique: mocks.programFindUnique },
    programWeek: { findUnique: mocks.weekFindUnique, update: mocks.weekUpdate },
    programSession: { findUnique: mocks.sessionFindUnique },
    programSessionExercise: { findUnique: mocks.exerciseFindUnique, create: mocks.exerciseCreate },
  },
}));

import { inEveryLanguage, rejectsOwnerText } from "../lib/program-permissions";
import { updateWeek } from "./update-week.action";
import { updateProgram } from "./update-program.action";
import { addExerciseToSession } from "./add-exercise.action";

import { OBJECTIONABLE_TEXT_REJECTION } from "@/features/coach/model/objectionable-text-messages";

const signedIn = (role: "admin" | "user") =>
  mocks.getSession.mockResolvedValue({ user: { id: role === "admin" ? "admin" : "coach", role } });

const week = (title: string) => ({
  title,
  titleEn: "Week 1",
  titleEs: "Semana 1",
  titlePt: "Semana 1",
  titleRu: "Неделя 1",
  titleZhCn: "第 1 周",
  description: "On monte la charge.",
});

describe("the word filter on a program edited by its owner", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The coach owns the program
    mocks.weekFindUnique.mockResolvedValue({ program: { ownerId: "coach" } });
    mocks.sessionFindUnique.mockResolvedValue({ week: { program: { ownerId: "coach" } } });
    mocks.programFindUnique.mockResolvedValue({ ownerId: "coach" });
    mocks.weekUpdate.mockImplementation(async ({ data }) => ({ id: "w1", ...data }));
  });

  it("refuses the save of a week whose text has an objectionable word, in any language column", async () => {
    signedIn("user");
    await expect(updateWeek("w1", week("Semaine des connasses"))).resolves.toEqual(OBJECTIONABLE_TEXT_REJECTION);
    await expect(updateWeek("w1", { ...week("Semaine 1"), descriptionRu: "сука" })).resolves.toEqual(OBJECTIONABLE_TEXT_REJECTION);
    expect(mocks.weekUpdate).not.toHaveBeenCalled();

    await expect(updateWeek("w1", week("Semaine 1"))).resolves.toMatchObject({ id: "w1", title: "Semaine 1" });
    expect(mocks.weekUpdate).toHaveBeenCalledTimes(1);
  });

  it("refuses the notes of an exercise, and the coaches' names of a program", async () => {
    signedIn("user");
    const notes = {
      sessionId: "s1",
      exerciseId: "e1",
      order: 0,
      instructions: "Pas de pitié, fils de pute",
      instructionsEn: "",
      suggestedSets: [],
    };
    await expect(addExerciseToSession(notes)).resolves.toEqual(OBJECTIONABLE_TEXT_REJECTION);
    expect(mocks.exerciseCreate).not.toHaveBeenCalled();

    const program = {
      ...week("Force"),
      descriptionEn: "",
      descriptionEs: "",
      descriptionPt: "",
      descriptionRu: "",
      descriptionZhCn: "",
      category: "custom",
      image: "",
      level: "BEGINNER",
      type: "STRENGTH",
      durationWeeks: 4,
      sessionsPerWeek: 3,
      sessionDurationMin: 45,
      equipment: [],
      isPremium: false,
      coaches: [{ id: "c1", name: "Coach Salope", image: "", order: 0 }],
    } as unknown as Parameters<typeof updateProgram>[1];
    await expect(updateProgram("p1", program)).resolves.toEqual(OBJECTIONABLE_TEXT_REJECTION);
  });

  it("does not check an administrator (the SahaFit catalogue)", async () => {
    signedIn("admin");
    await expect(updateWeek("w1", week("Semaine des connasses"))).resolves.toMatchObject({ id: "w1" });
  });
});

describe("the helpers of the word filter", () => {
  it("read a field in the six language columns of a program model", () => {
    expect(
      inEveryLanguage({ ...week("Semaine 1"), descriptionEn: "Up", other: "x", descriptionZhCn: undefined }, "title", "description"),
    ).toEqual(["Semaine 1", "Week 1", "Semana 1", "Semana 1", "Неделя 1", "第 1 周", "On monte la charge.", "Up"]);
  });

  it("refuse an owner's objectionable text, never an administrator's", () => {
    expect(rejectsOwnerText({ role: "user" }, ["Force", "putain"])).toBe(true);
    expect(rejectsOwnerText({ role: null }, ["putain"])).toBe(true);
    expect(rejectsOwnerText({ role: "user" }, ["Force", null, undefined])).toBe(false);
    expect(rejectsOwnerText({ role: "admin" }, ["putain"])).toBe(false);
  });
});
