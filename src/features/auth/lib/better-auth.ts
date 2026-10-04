import { admin, customSession } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { betterAuth } from "better-auth";
import { UserRole } from "@prisma/client";
import { VerifyEmail } from "@emails/VerifyEmail";
import { ResetPasswordEmail } from "@emails/ResetPasswordEmail";

import { prisma } from "@/shared/lib/prisma";
import { SAHAFIT_APP_ID } from "@/shared/lib/native/store-app";
import { sendEmail } from "@/shared/lib/mail/sendEmail";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { resolveAccess } from "@/features/billing/model/access";
import { notifyNewSignup } from "@/features/auth/lib/signup-notification";
import { createPasswordHasher, upgradeLegacyPasswordOnSignIn } from "@/features/auth/lib/password-hash";
import { isBanActive } from "@/features/admin/users/model/user-admin";
import { env } from "@/env";

export const auth = betterAuth({
  // trustedOrigins: [SiteConfig.prodUrl, "localhost:3000", "https://better-auth.com", "http://localhost:3000"],
  trustedOrigins: ["*", "sahafit://", "expo://"],
  plugins: [
    admin(),
    customSession(async ({ user, session }) => {
      console.log("⛏️ customSession executed - fetched from DB - whole user and session data is this ->> \n");
      const userFromDB = await prisma.user.findUnique({
        where: {
          id: user.id,
        },
        select: {
          id: true,
          email: true,
          emailVerified: true,
          name: true,
          firstName: true,
          lastName: true,
          image: true,
          locale: true,
          role: true,
          banned: true,
          banReason: true,
          banExpires: true,
          isPremium: true,
          premiumUntil: true,
          onboardingPreferences: true,
          accounts: {
            select: { providerId: true },
          },
          stripeSubscriptions: { select: { plan: true, status: true, currentPeriodEnd: true, cancelAtPeriodEnd: true, trialEnd: true } },
        },
      });

      // A banned account is signed out at once: the cookie cache (30 days) would otherwise keep its session alive.
      // Deleted accounts get the same null user.
      const banned = userFromDB ? isBanActive(userFromDB, new Date()) : false;
      if (banned) await prisma.session.deleteMany({ where: { userId: user.id } }).catch(() => undefined);

      // Only the account type leaves the onboarding JSON (the rest is health data the session does not need)
      const { onboardingPreferences, stripeSubscriptions, ...userFields } = userFromDB ?? {
        onboardingPreferences: null,
        stripeSubscriptions: [],
      };
      const accountType = parseFitnessProfile(onboardingPreferences).accountType;
      // Premium when the session was made: the cookie cache can keep it for days, so access checks read the database
      // (billing/server/access.server.ts); this is only a hint for the display
      const isPremium = userFromDB ? resolveAccess({ ...userFromDB, subscriptions: stripeSubscriptions, now: new Date() }).premium : false;

      return {
        user:
          userFromDB && !banned
            ? { ...(userFields as Omit<typeof userFromDB, "onboardingPreferences" | "stripeSubscriptions">), accountType, isPremium }
            : null,
        session,
        banned,
      };
    }),
    nextCookies(),
  ],
  user: {
    additionalFields: {
      email: {
        type: "string",
      },
      name: {
        type: "string",
      },
      role: {
        type: "string",
      },
      firstName: {
        type: "string",
      },
      lastName: {
        type: "string",
      },
    },
  },
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  databaseHooks: {
    user: {
      create: {
        after: async (user, context) => {
          // Programs a coach sent to this address wait as invitations the member answers in their programs
          // (program-invitations.ts): nothing is enrolled here.
          // Every new account (e-mail or Google) is announced to the admin and the contact address
          await notifyNewSignup(user as Parameters<typeof notifyNewSignup>[0], context?.path);
        },
      },
    },
  },
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 60 * 60 * 24 * 30, // 30 days
    },
  },
  emailVerification: {
    autoSignInAfterVerification: true,
    sendOnSignUp: true,
    sendVerificationEmail: async ({ user, url }, _req) => {
      try {
        const urlObject = new URL(url);
        const params = new URLSearchParams(urlObject.search);
        // After the click, the user is signed in and lands on the training profile
        params.set("callbackURL", "/onboarding");

        // reconstruction
        urlObject.search = params.toString();
        const finalUrl = urlObject.toString();

        await sendEmail({
          to: user.email,
          subject: "Confirme ton adresse e-mail – SahaFit",
          text: `Ouvre ce lien pour confirmer ton adresse e-mail SahaFit : ${finalUrl}`,
          react: VerifyEmail({ url: finalUrl }),
        });
      } catch (error) {
        console.error("Error sending verification email:", error);
      }
    },
  },
  emailAndPassword: {
    requireEmailVerification: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Réinitialise ton mot de passe – SahaFit",
        text: `Choisis un nouveau mot de passe SahaFit en ouvrant ce lien : ${url}`,
        react: ResetPasswordEmail({ url }),
      });
    },
    // scrypt with a salt per password; the old sha256 hashes still sign in and are upgraded by the hook below
    password: createPasswordHasher(env.BETTER_AUTH_SECRET),
    enabled: true,
  },
  hooks: {
    after: upgradeLegacyPasswordOnSignIn,
  },
  socialProviders: {
    google: {
      enabled: true,
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      mapProfileToUser: async (profile) => {
        return {
          ...profile,
          email: profile.email,
          firstName: profile.given_name,
          lastName: profile.family_name,
          role: UserRole.user,
        };
      },
    },
    // Sign in with Apple in the iOS app only: the app gets an identity token from the phone (ui/apple-sign-in.ts),
    // checked against the app's bundle id. No web flow (it would need a Services ID), so no client secret here.
    apple: {
      enabled: true,
      clientId: SAHAFIT_APP_ID,
      clientSecret: "",
      appBundleIdentifier: SAHAFIT_APP_ID,
      // Apple's token has no name: the app sends the one the phone gave, right after (ui/apple-sign-in.ts)
      mapProfileToUser: () => ({ firstName: "", lastName: "", role: UserRole.user }),
    },
  },
});
