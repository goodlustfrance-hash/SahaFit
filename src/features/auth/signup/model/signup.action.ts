"use server";

import { headers } from "next/headers";
import { getCurrentLocale, getI18n } from "locales/server";
import { UserRole } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";
import { storeAppFromUserAgent } from "@/shared/lib/native/store-app";
import { setupAnalytics } from "@/shared/lib/analytics/server";
import { LogEvents } from "@/shared/lib/analytics/events";
import { ActionError, actionClient } from "@/shared/api/safe-actions";
import { incrementUsage } from "@/features/usage/server/usage.server";
import { findObjectionableText } from "@/features/coach/model/objectionable-text";
import { signUpSchema } from "@/features/auth/signup/schema/signup.schema";
import { takeSignUp } from "@/features/auth/server/signup-limit";
import { auth } from "@/features/auth/lib/better-auth";
import { onboardingCallback } from "@/features/auth/lib/app-google-handoff";
import { env } from "@/env";

export const signUpAction = actionClient.schema(signUpSchema).action(async ({ parsedInput }) => {
  const t = await getI18n();
  const requestHeaders = await headers();
  if (!takeSignUp(requestHeaders, parsedInput.email)) throw new ActionError(t("error.too_many_signups"));
  // A coach's name is shown to their students next to their programs (word filter of the stores' user content rules)
  if (findObjectionableText(parsedInput.firstName, parsedInput.lastName)) throw new ActionError(t("error.objectionable_name"));

  try {
    const user = await auth.api.signUpEmail({
      body: {
        email: parsedInput.email,
        password: parsedInput.password,
        role: UserRole.user,
        name: parsedInput.firstName,
        firstName: parsedInput.firstName,
        lastName: parsedInput.lastName,
        // The confirmation link opens the training profile, then the page the visitor signed up from
        callbackURL: onboardingCallback(parsedInput.next),
        // The confirmation e-mail, and the next ones, in the language of the page
        locale: await getCurrentLocale(),
      },
    });

    // Every account starts as a member: "Coach" is what a coach plan gives (billing sync) or an administrator. Choosing
    // "Coach" here only leads to the coach offers after the e-mail check (useSignUp)
    await prisma.user.update({
      where: { id: user.user.id },
      data: { onboardingPreferences: { accountType: "individual" } },
    });

    // Anonymous total of the website's e-mail sign-ups by the source of the link the visitor came with ("" without
    // one). Not in the store apps, which send no usage statistics. Never fails the sign-up.
    if (!storeAppFromUserAgent(requestHeaders.get("user-agent"))) await incrementUsage("signup_source", parsedInput.source);

    if (env.NEXT_PUBLIC_OPENPANEL_CLIENT_ID) {
      const analytics = await setupAnalytics({
        userId: user.user.id,
        fullName: `${parsedInput.firstName} ${parsedInput.lastName}`,
        email: parsedInput.email,
      });

      analytics.track({
        event: LogEvents.Registered.name,
        channel: LogEvents.Registered.channel,
      });
    }

    return user;
  } catch (error) {
    console.error(error);
    // Only report "email already exists" when that is really what happened
    const code = (error as { body?: { code?: string } })?.body?.code;
    if (code === "USER_ALREADY_EXISTS") {
      throw new ActionError(t("backend_errors.EMAIL_ALREADY_EXISTS"));
    }
    throw new ActionError(t("error.generic_error"));
  }
});
