"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { UserRole } from "@prisma/client";

import { announcementInputSchema, ANNOUNCEMENT_BODY_MAX, ANNOUNCEMENT_TITLE_MAX } from "./announcement";

import type { DeliveryProgress } from "../server/deliver-announcement.server";
import type { AdminAnnouncement } from "../server/announcements.server";
import type { AnnouncementText, TranslatedLocale } from "./announcement";

import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";
import { AnnouncementTranslationError, translateAnnouncement } from "@/features/announcements/server/translate-announcement.server";
import { deliverAnnouncement } from "@/features/announcements/server/deliver-announcement.server";
import {
  AnnouncementError,
  deleteAnnouncement,
  publishAnnouncement,
  saveAnnouncement,
  unpublishAnnouncement,
} from "@/features/announcements/server/announcements.server";

/**
 * Admin → Annonces: write, translate, publish (with the push and e-mail sendings), unpublish and delete the
 * announcements to the members. Admins only: the role is read from the database by the session on each request. The
 * page that calls these must allow 60 s (export const maxDuration = 60): the translation and each part of a sending
 * take up to about 50 s.
 */

const adminActionClient = authenticatedActionClient.use(async ({ next, ctx }) => {
  if (ctx.user.role !== UserRole.admin) throw new ActionError("Réservé aux administrateurs.");
  return next({ ctx });
});

const PAGE = "/[locale]/admin/announcements";
const refresh = () => {
  revalidatePath(PAGE, "page");
};

/** A sending goes on for this long per call, then the page calls continueAnnouncementDeliveryAction while it is not done */
const DELIVERY_BUDGET_MS = 40_000;

/** Our own refusals reach the admin as they are (French); anything else stays the generic error */
async function asAdminError<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AnnouncementError || error instanceof AnnouncementTranslationError) throw new ActionError(error.message);
    throw error;
  }
}

const idSchema = z.object({ id: z.string().min(1) });

/** Creates a draft (without id) or saves the form. Returns the announcement as saved. */
export const saveAnnouncementAction = adminActionClient
  .schema(announcementInputSchema)
  .action(async ({ parsedInput, ctx }): Promise<{ announcement: AdminAnnouncement }> => {
    const announcement = await asAdminError(() => saveAnnouncement(ctx.user.id, parsedInput));
    refresh();
    return { announcement };
  });

/** "Traduire": the six translations of the French title and text, for the form (nothing is saved). */
export const translateAnnouncementAction = adminActionClient
  .schema(
    z.object({
      title: z.string().trim().min(1, "Écris d'abord le titre en français.").max(ANNOUNCEMENT_TITLE_MAX),
      body: z.string().trim().min(1, "Écris d'abord le texte en français.").max(ANNOUNCEMENT_BODY_MAX),
    }),
  )
  .action(
    async ({ parsedInput }): Promise<{ translations: Partial<Record<TranslatedLocale, AnnouncementText>> }> => ({
      translations: await asAdminError(() => translateAnnouncement(parsedInput)),
    }),
  );

/**
 * Publishes the announcement (saved before: the page saves the form first) and starts the sendings asked: `push` to
 * every member's devices, `email` to the members who opted in. Returns where the sending stands; while `done` is false
 * and nothing is blocked, the page calls continueAnnouncementDeliveryAction.
 */
export const publishAnnouncementAction = adminActionClient
  .schema(idSchema.extend({ push: z.boolean(), email: z.boolean() }))
  .action(async ({ parsedInput }): Promise<{ announcement: AdminAnnouncement; progress: DeliveryProgress | null }> => {
    const announcement = await asAdminError(() =>
      publishAnnouncement(parsedInput.id, { push: parsedInput.push, email: parsedInput.email }),
    );
    refresh();
    const progress = await deliverAnnouncement(parsedInput.id, { deadline: Date.now() + DELIVERY_BUDGET_MS });
    return { announcement, progress };
  });

/** Goes on with a sending that did not finish (time limit, the page closed, the e-mail server back). */
export const continueAnnouncementDeliveryAction = adminActionClient
  .schema(idSchema)
  .action(async ({ parsedInput }): Promise<{ progress: DeliveryProgress | null }> => {
    const progress = await deliverAnnouncement(parsedInput.id, { deadline: Date.now() + DELIVERY_BUDGET_MS });
    if (!progress) throw new ActionError("Annonce introuvable.");
    refresh();
    return { progress };
  });

export const unpublishAnnouncementAction = adminActionClient
  .schema(idSchema)
  .action(async ({ parsedInput }): Promise<{ announcement: AdminAnnouncement }> => {
    const announcement = await asAdminError(() => unpublishAnnouncement(parsedInput.id));
    refresh();
    return { announcement };
  });

export const deleteAnnouncementAction = adminActionClient.schema(idSchema).action(async ({ parsedInput }): Promise<{ deleted: true }> => {
  await asAdminError(() => deleteAnnouncement(parsedInput.id));
  refresh();
  return { deleted: true };
});
