"use server";

import sharp from "sharp";

import { logoImageFormat } from "./logo-image-format";

import { prisma } from "@/shared/lib/prisma";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { getAccess } from "@/features/billing/server/access.server";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

const MAX_LOGO_SIZE = 2 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const DEFAULT_COACH_IMAGE = "/sahafit-icon.png";

export type CoachLogoResult = { logoUrl: string | null } | { error: "NOT_A_COACH" | "INVALID_FILE" | "TOO_LARGE" | "SAVE_FAILED" };

/** Coaches only: everybody else is rejected before we touch the file or the database. */
async function requireCoach() {
  const sessionUser = await serverAuth();
  if (!sessionUser) throw new Error("NOT_A_COACH");

  const user = await prisma.user.findUnique({ where: { id: sessionUser.id }, select: { onboardingPreferences: true } });
  const accountType = parseFitnessProfile(user?.onboardingPreferences).accountType;
  if (accountType !== "coach") throw new Error("NOT_A_COACH");
  // The logo is part of the coach plans
  if ((await getAccess(sessionUser.id)).coachPlan === null) throw new Error("NOT_A_COACH");

  return sessionUser;
}

/**
 * Resizes the uploaded logo to fit inside 256x256, stores it as a PNG data URL on the coach's
 * user row, and pushes it onto every ProgramCoach row of the programs this coach owns so that
 * programs already sent to clients pick up the new branding too.
 */
export async function saveCoachLogoAction(formData: FormData): Promise<CoachLogoResult> {
  try {
    const user = await requireCoach();

    const file = formData.get("logo");
    if (!(file instanceof File) || file.size === 0) return { error: "INVALID_FILE" };
    if (!ALLOWED_LOGO_TYPES.includes(file.type)) return { error: "INVALID_FILE" };
    if (file.size > MAX_LOGO_SIZE) return { error: "TOO_LARGE" };

    const buffer = Buffer.from(await file.arrayBuffer());
    // The declared type proves nothing: sharp only gets the bytes once they are really PNG, JPEG or WebP
    if (!logoImageFormat(buffer)) return { error: "INVALID_FILE" };
    const resized = await sharp(buffer).resize(256, 256, { fit: "inside" }).png().toBuffer();
    const dataUrl = `data:image/png;base64,${resized.toString("base64")}`;

    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { coachLogo: dataUrl } }),
      prisma.programCoach.updateMany({ where: { program: { ownerId: user.id } }, data: { image: dataUrl } }),
    ]);

    return { logoUrl: dataUrl };
  } catch (error) {
    console.error(error);
    return { error: error instanceof Error && error.message === "NOT_A_COACH" ? "NOT_A_COACH" : "SAVE_FAILED" };
  }
}

/** Clears the coach's logo and resets every ProgramCoach row of their programs back to the default icon. */
export async function removeCoachLogoAction(): Promise<CoachLogoResult> {
  try {
    const user = await requireCoach();

    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { coachLogo: null } }),
      prisma.programCoach.updateMany({ where: { program: { ownerId: user.id } }, data: { image: DEFAULT_COACH_IMAGE } }),
    ]);

    return { logoUrl: null };
  } catch (error) {
    console.error(error);
    return { error: error instanceof Error && error.message === "NOT_A_COACH" ? "NOT_A_COACH" : "SAVE_FAILED" };
  }
}
