"use server";


import { prisma } from "@/shared/lib/prisma";
import { ERROR_MESSAGES } from "@/shared/constants/errors";
import { ActionError } from "@/shared/api/safe-actions";
import { mobileAuthenticatedActionClient } from "@/shared/api/mobile-safe-actions";
import { UpdatePasswordSchema } from "@/features/update-password/model/update-password.schema";
import { validatePassword } from "@/features/update-password/lib/validate-password";
import { createPasswordHasher } from "@/features/auth/lib/password-hash";
import { env } from "@/env";

/**
 * Core password update logic that can be used by both the action and API route. Every other session of the account
 * is signed out (a stolen phone, a leaked password): only the one with `keepSessionToken` stays.
 */
export async function updateUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
  keepSessionToken?: string,
) {
  if (newPassword !== confirmPassword) {
    throw new ActionError(ERROR_MESSAGES.PASSWORDS_DO_NOT_MATCH);
  }

  // The email/password account (a Google sign-in has no password)
  const account = await prisma.account.findFirst({
    where: { userId, providerId: "credential" },
    select: { password: true, id: true },
  });

  const hasher = createPasswordHasher(env.BETTER_AUTH_SECRET);

  if (!account?.password || !(await hasher.verify({ hash: account.password, password: currentPassword }))) {
    throw new ActionError(ERROR_MESSAGES.INVALID_CURRENT_PASSWORD);
  }

  if (!validatePassword(newPassword)) {
    throw new ActionError(ERROR_MESSAGES.INVALID_NEW_PASSWORD);
  }

  const updatedUser = await prisma.user.update({
    where: {
      id: userId,
    },
    data: {
      accounts: {
        update: {
          where: {
            id: account.id,
            userId,
          },
          data: {
            password: await hasher.hash(newPassword),
          },
        },
      },
    },
  });

  await prisma.session.deleteMany({ where: { userId, ...(keepSessionToken ? { token: { not: keepSessionToken } } : {}) } });

  return updatedUser;
}

export const updatePasswordAction = mobileAuthenticatedActionClient
  .schema(UpdatePasswordSchema)
  .action(async ({ parsedInput, ctx }) => {
      const { confirmPassword, currentPassword, newPassword } = parsedInput;
      const { user, session } = ctx as { user: { id: string }; session?: { token?: string } };

      return updateUserPassword(user.id, currentPassword, newPassword, confirmPassword, session?.token);
    });
