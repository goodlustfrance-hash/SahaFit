"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";

import { authenticatedActionClient } from "@/shared/api/safe-actions";
import { setNewsEmailOptIn } from "@/features/announcements/server/news-email.server";

/**
 * The profile's "Recevoir les nouveautés par e-mail": the member turns the announcement e-mails on or off (off by
 * default; each e-mail's unsubscribe link turns it off too).
 */
export const setNewsEmailOptInAction = authenticatedActionClient
  .schema(z.object({ optIn: z.boolean() }))
  .action(async ({ parsedInput, ctx }): Promise<{ optIn: boolean }> => {
    const optIn = await setNewsEmailOptIn(ctx.user.id, parsedInput.optIn);
    revalidatePath("/[locale]/profile", "page");
    return { optIn };
  });
