"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { del } from "@vercel/blob";
import { UserRole } from "@prisma/client";

import { isReservedBlobUrl, isVercelBlobUrl } from "../model/upload-rules";
import { mediaStorageToken } from "../lib/media-storage";

import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";

const deleteMediaSchema = z.object({ url: z.string().max(2048) });

/**
 * Deletes one file of the media library (admin only). Exercises still pointing at it lose that media. Never a file of
 * the Android app (android/: the APKs and latest.json that saha-fit.com/android and the app's updates read).
 */
export const deleteMediaAction = authenticatedActionClient.schema(deleteMediaSchema).action(async ({ parsedInput, ctx }) => {
  if (ctx.user.role !== UserRole.admin) throw new ActionError("FORBIDDEN");
  const token = mediaStorageToken();
  if (!token) throw new ActionError("STORAGE_NOT_CONFIGURED");
  if (!isVercelBlobUrl(parsedInput.url)) throw new ActionError("INVALID_URL");
  if (isReservedBlobUrl(parsedInput.url)) throw new ActionError("PROTECTED_FILE");

  try {
    await del(parsedInput.url, { token });
  } catch (error) {
    console.error("Media library: delete failed", error);
    throw new ActionError("DELETE_FAILED");
  }

  revalidatePath("/[locale]/admin/media", "page");
  return { url: parsedInput.url };
});
