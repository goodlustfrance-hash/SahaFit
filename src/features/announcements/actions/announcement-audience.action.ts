"use server";

import { UserRole } from "@prisma/client";

import { announcementAudience } from "./announcement-audience.server";

import type { AnnouncementAudience } from "./announcement-audience.server";

import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";

/**
 * Admin → Annonces: the numbers shown in the confirmation before publishing, read again at that moment (the page may
 * have been open for a while). Admins only, like the other actions of the page.
 */

const adminActionClient = authenticatedActionClient.use(async ({ next, ctx }) => {
  if (ctx.user.role !== UserRole.admin) throw new ActionError("Réservé aux administrateurs.");
  return next({ ctx });
});

export const getAnnouncementAudienceAction = adminActionClient.action(
  async (): Promise<{ audience: AnnouncementAudience }> => ({ audience: await announcementAudience() }),
);
