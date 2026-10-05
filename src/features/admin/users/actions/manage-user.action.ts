"use server";

import { randomUUID } from "node:crypto";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Prisma, UserRole } from "@prisma/client";

import {
  BAN_DURATIONS,
  banExpiresFor,
  PREMIUM_GRANTS,
  premiumUntilFor,
  PROTECTION_MESSAGES,
  protectionFor,
  type BanDuration,
  type UserAdminChange,
} from "../model/user-admin";

import { prisma } from "@/shared/lib/prisma";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";
import { ACCOUNT_TYPES } from "@/features/fitness-profile/model/fitness-profile.schema";
import { coachGrantKey } from "@/features/billing/model/coach-grant";
import { grantCredits } from "@/features/ai-credits/server/credits.server";
import { deleteAccount, StripeCancellationError } from "@/features/account/server/delete-account.server";

/** Every action here is for admins only; the role is read from the database by the session on each request. */
const adminActionClient = authenticatedActionClient.use(async ({ next, ctx }) => {
  if (ctx.user.role !== UserRole.admin) throw new ActionError("Réservé aux administrateurs.");
  return next({ ctx });
});

const userId = z.object({ userId: z.string().min(1) });

async function loadTarget(id: string) {
  const target = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true, onboardingPreferences: true } });
  if (!target) throw new ActionError("Utilisateur introuvable.");
  return target;
}

function assertAllowed(actor: { id: string }, target: { id: string; email: string }, change: UserAdminChange) {
  const reason = protectionFor(actor, target, change);
  if (reason) throw new ActionError(PROTECTION_MESSAGES[reason]);
}

function refresh(id: string) {
  revalidatePath("/[locale]/admin/users", "page");
  revalidatePath(`/[locale]/admin/users/${id}`, "page");
  revalidatePath("/[locale]/admin/dashboard", "page");
}

export const setUserRoleAction = adminActionClient
  .schema(userId.extend({ role: z.nativeEnum(UserRole) }))
  .action(async ({ parsedInput, ctx }) => {
    const target = await loadTarget(parsedInput.userId);
    assertAllowed(ctx.user, target, "role");
    await prisma.user.update({ where: { id: target.id }, data: { role: parsedInput.role } });
    refresh(target.id);
    return { role: parsedInput.role };
  });

export const setAccountTypeAction = adminActionClient
  .schema(userId.extend({ accountType: z.enum(ACCOUNT_TYPES) }))
  .action(async ({ parsedInput, ctx }) => {
    const target = await loadTarget(parsedInput.userId);
    assertAllowed(ctx.user, target, "account_type");
    // The account type lives in the onboarding JSON: keep every other key (profile, mobile app preferences)
    const current = target.onboardingPreferences;
    const preferences = current && typeof current === "object" && !Array.isArray(current) ? current : {};
    await prisma.user.update({
      where: { id: target.id },
      data: { onboardingPreferences: { ...preferences, accountType: parsedInput.accountType } as Prisma.InputJsonValue },
    });
    refresh(target.id);
    return { accountType: parsedInput.accountType };
  });

export const setPremiumAccessAction = adminActionClient
  .schema(
    userId.extend({
      grant: z.enum([...PREMIUM_GRANTS, "none", "custom"]),
      /** Last day of the access (YYYY-MM-DD), for grant "custom" */
      until: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    const target = await loadTarget(parsedInput.userId);
    assertAllowed(ctx.user, target, "premium");
    const now = new Date();

    let data: { isPremium: boolean; premiumUntil: Date | null };
    if (parsedInput.grant === "none") {
      data = { isPremium: false, premiumUntil: null };
    } else if (parsedInput.grant === "custom") {
      if (!parsedInput.until) throw new ActionError("Choisis une date de fin.");
      // The access runs until the end of the chosen day (Paris is UTC+1/+2: 22:59 UTC is still that day there)
      const until = new Date(`${parsedInput.until}T21:59:59.000Z`);
      if (Number.isNaN(until.getTime()) || until.getTime() <= now.getTime()) throw new ActionError("La date de fin doit être dans le futur.");
      data = { isPremium: true, premiumUntil: until };
    } else {
      data = { isPremium: true, premiumUntil: premiumUntilFor(parsedInput.grant, now) };
    }

    await prisma.user.update({ where: { id: target.id }, data });
    refresh(target.id);
    return { isPremium: data.isPremium, premiumUntil: data.premiumUntil?.toISOString() ?? null };
  });

/** A coach plan for life without a subscription (the store reviewers' test account, a partner coach), or none. */
export const setCoachGrantAction = adminActionClient
  .schema(userId.extend({ plan: z.enum(["coach_starter", "coach_pro", "coach_elite", "none"]) }))
  .action(async ({ parsedInput, ctx }) => {
    const target = await loadTarget(parsedInput.userId);
    assertAllowed(ctx.user, target, "premium");
    const key = coachGrantKey(target.id);
    if (parsedInput.plan === "none") {
      await prisma.license.deleteMany({ where: { key } });
    } else {
      const grant = { userId: target.id, features: { coachPlan: parsedInput.plan }, validFrom: new Date(), validUntil: null };
      await prisma.license.upsert({ where: { key }, create: { key, ...grant }, update: grant });
    }
    refresh(target.id);
    return { plan: parsedInput.plan };
  });

/** AI credits offered by the admin (a gesture, a test account), recorded like a purchase with source "admin". */
export const giveAiCreditsAction = adminActionClient
  .schema(userId.extend({ credits: z.number().int().min(1).max(10000) }))
  .action(async ({ parsedInput }) => {
    const target = await loadTarget(parsedInput.userId);
    await grantCredits({ userId: target.id, source: "admin", externalId: `admin:${randomUUID()}`, pack: "admin", credits: parsedInput.credits });
    refresh(target.id);
    return { credits: parsedInput.credits };
  });

export const banUserAction = adminActionClient
  .schema(
    userId.extend({
      duration: z.enum(Object.keys(BAN_DURATIONS) as [BanDuration, ...BanDuration[]]),
      reason: z.string().trim().max(300).optional(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    const target = await loadTarget(parsedInput.userId);
    assertAllowed(ctx.user, target, "ban");
    const banExpires = banExpiresFor(parsedInput.duration, new Date());
    // Same fields as better-auth's admin plugin, which then refuses every new sign-in until the ban ends
    await prisma.$transaction([
      prisma.user.update({
        where: { id: target.id },
        data: { banned: true, banReason: parsedInput.reason || "Banni par l'administrateur", banExpires },
      }),
      prisma.session.deleteMany({ where: { userId: target.id } }),
    ]);
    refresh(target.id);
    return { banExpires: banExpires?.toISOString() ?? null };
  });

export const unbanUserAction = adminActionClient.schema(userId).action(async ({ parsedInput }) => {
  const target = await loadTarget(parsedInput.userId);
  await prisma.user.update({ where: { id: target.id }, data: { banned: false, banReason: null, banExpires: null } });
  refresh(target.id);
  return { ok: true };
});

/** For someone who never received the confirmation e-mail: the admin confirms the address by hand. */
export const verifyEmailAction = adminActionClient.schema(userId).action(async ({ parsedInput }) => {
  const target = await loadTarget(parsedInput.userId);
  await prisma.user.update({ where: { id: target.id }, data: { emailVerified: true } });
  refresh(target.id);
  return { ok: true };
});

export const deleteUserAction = adminActionClient
  .schema(userId.extend({ confirmEmail: z.string().trim() }))
  .action(async ({ parsedInput, ctx }) => {
    const target = await loadTarget(parsedInput.userId);
    assertAllowed(ctx.user, target, "delete");
    if (parsedInput.confirmEmail.toLowerCase() !== target.email.toLowerCase()) {
      throw new ActionError("L'adresse saisie ne correspond pas à ce compte.");
    }
    // A paying member stops being charged first: their Stripe subscriptions are cancelled now, or nothing is deleted
    await deleteAccount(target.id).catch((error) => {
      console.error("[account] delete by an administrator failed", error);
      throw new ActionError(
        error instanceof StripeCancellationError
          ? "Stripe n'a pas pu résilier l'abonnement de ce compte : rien n'a été supprimé. Réessaie."
          : "La suppression de ce compte a échoué. Réessaie.",
      );
    });
    revalidatePath("/[locale]/admin/users", "page");
    revalidatePath("/[locale]/admin/dashboard", "page");
    return { ok: true };
  });
