"use server";

import { z } from "zod";

import { deleteAccount } from "../server/delete-account.server";

import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";

/** Why a deletion was refused, shown in the member's language (account.delete.error_*). */
export type DeleteAccountError = "EMAIL_MISMATCH" | "ADMIN" | "BILLING";

/**
 * The member deletes their own account (profile). They confirm by typing their email address. An administrator is
 * removed by another administrator, never by themself (the site must keep one).
 */
export const deleteMyAccountAction = authenticatedActionClient
  .schema(z.object({ confirmEmail: z.string().trim().max(320) }))
  .action(async ({ parsedInput, ctx }) => {
    if (parsedInput.confirmEmail.toLowerCase() !== ctx.user.email.toLowerCase()) throw new ActionError("EMAIL_MISMATCH");
    if (ctx.user.role === "admin") throw new ActionError("ADMIN");
    try {
      await deleteAccount(ctx.user.id);
    } catch (error) {
      console.error("[account] self deletion failed", error);
      throw new ActionError("BILLING");
    }
    return { ok: true };
  });
