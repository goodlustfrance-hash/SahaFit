import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  programFindUnique: vi.fn(),
  programFindUniqueOrThrow: vi.fn(),
  programFindFirst: vi.fn(),
  programUpdate: vi.fn(),
  coachDeleteMany: vi.fn(),
  coachCreateMany: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
// SahaFit's Blob store: abc123xyz.public.blob.vercel-storage.com
vi.mock("@/env", () => ({ env: { BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_abc123xyz_s3cr3t" } }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/features/auth/lib/better-auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));
vi.mock("@/shared/lib/prisma", () => {
  const program = {
    findUnique: mocks.programFindUnique,
    findUniqueOrThrow: mocks.programFindUniqueOrThrow,
    findFirst: mocks.programFindFirst,
    update: mocks.programUpdate,
  };
  const programCoach = { deleteMany: mocks.coachDeleteMany, createMany: mocks.coachCreateMany };
  return { prisma: { program, $transaction: (run: (tx: unknown) => unknown) => run({ program, programCoach }) } };
});

import { rejectsOwnerImages } from "../lib/program-permissions";
import { updateProgram } from "./update-program.action";

import { IMAGE_NOT_HOSTED_REJECTION } from "@/features/programs/lib/sahafit-image";

const COVER = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/Barbell_Squat/0.jpg";
const LOGO = "data:image/png;base64,iVBORw0KGgo=";
const STORE = "https://abc123xyz.public.blob.vercel-storage.com";
/** Any Vercel account's own store */
const OTHER_STORE = "https://otherstore.public.blob.vercel-storage.com";

const signedIn = (role: "admin" | "user") =>
  mocks.getSession.mockResolvedValue({ user: { id: role === "admin" ? "admin" : "coach", role } });

const form = (image: string, coachImage: string) =>
  ({
    title: "Force",
    titleEn: "Strength",
    titleEs: "Fuerza",
    titlePt: "Força",
    titleRu: "Сила",
    titleZhCn: "力量",
    description: "",
    descriptionEn: "",
    descriptionEs: "",
    descriptionPt: "",
    descriptionRu: "",
    descriptionZhCn: "",
    category: "fitness",
    image,
    level: "BEGINNER",
    type: "BODYWEIGHT",
    durationWeeks: 4,
    sessionsPerWeek: 3,
    sessionDurationMin: 45,
    equipment: [],
    isPremium: false,
    coaches: [{ id: "c1", name: "Karim", image: coachImage, order: 0 }],
  }) as unknown as Parameters<typeof updateProgram>[1];

describe("the pictures of a program edited by its owner", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.programFindUnique.mockResolvedValue({ ownerId: "coach" });
    // A generated program: the generator's cover and the coach's logo
    mocks.programFindUniqueOrThrow.mockResolvedValue({
      ownerId: "coach",
      slug: "force-p1",
      slugEn: "strength-p1",
      slugEs: "fuerza-p1",
      slugPt: "forca-p1",
      slugRu: "sila-p1",
      slugZhCn: "li-liang-p1",
      title: "Force",
      titleEn: "Strength",
      titleEs: "Fuerza",
      titlePt: "Força",
      titleRu: "Сила",
      titleZhCn: "力量",
      image: COVER,
      coaches: [{ image: LOGO }],
    });
    mocks.programFindFirst.mockResolvedValue(null);
    mocks.programUpdate.mockImplementation(async ({ data }) => ({ id: "p1", ...data }));
  });

  it("refuses a cover or a coach photo from another site, and saves nothing", async () => {
    signedIn("user");
    await expect(updateProgram("p1", form("https://evil.example/pixel.png", LOGO))).resolves.toEqual(IMAGE_NOT_HOSTED_REJECTION);
    await expect(updateProgram("p1", form(COVER, "http://169.254.169.254/latest/meta-data/"))).resolves.toEqual(IMAGE_NOT_HOSTED_REJECTION);
    await expect(updateProgram("p1", form(`${OTHER_STORE}/library/pixel.png`, LOGO))).resolves.toEqual(IMAGE_NOT_HOSTED_REJECTION);
    expect(mocks.programUpdate).not.toHaveBeenCalled();
    expect(mocks.coachCreateMany).not.toHaveBeenCalled();
  });

  it("saves the pictures the program already has, none, or SahaFit's own", async () => {
    signedIn("user");
    await expect(updateProgram("p1", form(COVER, LOGO))).resolves.toMatchObject({ id: "p1", image: COVER });
    await expect(updateProgram("p1", form("/images/pilates/cover.webp", ""))).resolves.toMatchObject({
      image: "/images/pilates/cover.webp",
    });
    await expect(updateProgram("p1", form(`${STORE}/library/cover.jpg`, "/sahafit-icon.png"))).resolves.toMatchObject({ id: "p1" });
    expect(mocks.programUpdate).toHaveBeenCalledTimes(3);
  });

  it("does not check an administrator's", async () => {
    signedIn("admin");
    await expect(updateProgram("p1", form("https://media.example/cover.jpg", "https://media.example/coach.jpg"))).resolves.toMatchObject({
      image: "https://media.example/cover.jpg",
    });
    expect(mocks.coachCreateMany).toHaveBeenCalledWith({
      data: [{ programId: "p1", name: "Karim", image: "https://media.example/coach.jpg", order: 0 }],
    });
  });
});

describe("the owner's pictures rule", () => {
  it("keeps what is stored, an empty one and SahaFit's own; refuses the rest, never an administrator's", () => {
    expect(rejectsOwnerImages({ role: "user" }, [COVER, LOGO, ""], [COVER, LOGO])).toBe(false);
    expect(rejectsOwnerImages({ role: null }, ["/images/x.png", `${STORE}/library/x.png`], [])).toBe(false);
    expect(rejectsOwnerImages({ role: "user" }, [COVER], [])).toBe(true);
    expect(rejectsOwnerImages({ role: "user" }, [LOGO], [])).toBe(true);
    expect(rejectsOwnerImages({ role: "user" }, [`${OTHER_STORE}/library/x.png`], [])).toBe(true);
    expect(rejectsOwnerImages({ role: "admin" }, ["https://evil.example/x.png"], [])).toBe(false);
  });
});
