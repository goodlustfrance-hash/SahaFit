import { locales } from "locales/types";
import { admin, customSession } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { betterAuth } from "better-auth";
import { VerifyEmail } from "@emails/VerifyEmail";
import { authEmailTexts } from "@emails/utils/auth-email-texts";
import { ResetPasswordEmail } from "@emails/ResetPasswordEmail";

import { prisma } from "@/shared/lib/prisma";
import { SAHAFIT_APP_ID } from "@/shared/lib/native/store-app";
import { sendEmail } from "@/shared/lib/mail/sendEmail";
import { paths } from "@/shared/constants/paths";
import { SiteConfig } from "@/shared/config/site-config";
import { incrementUsage } from "@/features/usage/server/usage.server";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { OBJECTIONABLE_NAME } from "@/features/coach/model/objectionable-text-messages";
import { findObjectionableText } from "@/features/coach/model/objectionable-text";
import { resolveAccess } from "@/features/billing/model/access";
import { notifyNewSignup, signupMethodKey, signupProvider } from "@/features/auth/lib/signup-notification";
import { acceptableSignUpName } from "@/features/auth/lib/sign-up-name";
import { createPasswordHasher, upgradeLegacyPasswordOnSignIn } from "@/features/auth/lib/password-hash";
import { CLOSED_AUTH_PATHS, LIVE_SESSION_PATHS } from "@/features/auth/lib/auth-paths";
import { keptOnboardingCallback } from "@/features/auth/lib/app-google-handoff";
import { isBanActive } from "@/features/admin/users/model/user-admin";
import { env } from "@/env";

/** The member's language for the account e-mails (French when unknown). */
async function localeOf(userId: string): Promise<string | null> {
  const row = await prisma.user.findUnique({ where: { id: userId }, select: { locale: true } }).catch(() => null);
  return row?.locale ?? null;
}

/** The origin of an address, or null when it is not one. */
function originOf(address: string | undefined): string | null {
  try {
    return address ? new URL(address).origin : null;
  } catch {
    return null;
  }
}

/**
 * The sites better-auth may send a member back to (after signing in, confirming the e-mail, resetting the password),
 * and whose pages may call it with the session cookie. Never a wildcard: "*" accepts any site, which would hand a
 * password-reset token to it. The store apps load saha-fit.com itself; Vercel previews are their own deployment address.
 */
export const TRUSTED_ORIGINS = [
  SiteConfig.prodUrl,
  "https://www.saha-fit.com",
  originOf(env.NEXT_PUBLIC_APP_URL),
  originOf(env.BETTER_AUTH_URL),
  ...[process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].map((host) => originOf(host ? `https://${host}` : undefined)),
  "sahafit://",
].filter((origin, index, list): origin is string => Boolean(origin) && list.indexOf(origin) === index);


/** The language of the site, from what was given (a page's language, Google's "en-GB"...); French otherwise. */
function siteLocale(value: unknown): string {
  if (typeof value !== "string") return "fr";
  const exact = locales.find((code) => code.toLowerCase() === value.toLowerCase());
  return exact ?? locales.find((code) => code.split("-")[0] === value.split(/[-_]/)[0].toLowerCase()) ?? "fr";
}

/**
 * better-auth's account endpoints (auth-paths.ts) check the session through the cookie cache, which still carries a
 * session a password change or reset deleted: for these the session must still be in the database.
 */
const requireLiveSession = createAuthMiddleware(async (ctx) => {
  if (!LIVE_SESSION_PATHS.has(ctx.path)) return;
  const token = await ctx.getSignedCookie(ctx.context.authCookies.sessionToken.name, ctx.context.secret);
  // No valid cookie: better-auth refuses the request itself
  if (!token) return;
  const live = await ctx.context.internalAdapter.findSession(token);
  if (!live || new Date(live.session.expiresAt).getTime() < Date.now()) throw new APIError("UNAUTHORIZED");
});

export const auth = betterAuth({
  trustedOrigins: TRUSTED_ORIGINS,
  // Closed endpoints (auth-paths.ts); app/api/auth/[...all]/route.ts also closes them under any spelling
  disabledPaths: CLOSED_AUTH_PATHS,
  // E-mails sent to the address given: a few an hour (on top of the route's own limit)
  rateLimit: {
    customRules: {
      "/send-verification-email": { window: 3600, max: 5 },
      "/request-password-reset": { window: 3600, max: 5 },
    },
  },
  plugins: [
    admin(),
    customSession(async ({ user, session }) => {
      // The session must still exist: a password change or reset deletes the other ones, and the cookie cache (30 days)
      // would otherwise keep them signed in
      const sessionRow = prisma.session
        .findUnique({ where: { token: session.token }, select: { id: true } })
        .catch(() => ({ id: session.id }));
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
      // Deleted accounts and deleted sessions get the same null user.
      const banned = userFromDB ? isBanActive(userFromDB, new Date()) : false;
      const revoked = !(await sessionRow);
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
          userFromDB && !banned && !revoked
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
      // No "role" here: the admin plugin defines it, and no sign-up (e-mail, Google, Apple) can set it: every new account
      // is a "user"
      firstName: {
        type: "string",
      },
      lastName: {
        type: "string",
      },
      // The language of the site at sign-up (signUpAction): the confirmation e-mail is written in it
      locale: {
        type: "string",
        required: false,
      },
    },
  },
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  databaseHooks: {
    user: {
      create: {
        // Only one of the site's languages is stored (a sign-up form, Google's profile claim "en-GB"...). The names go
        // through the word filter that update.before applies: Google's are copied as they are (sign-up-name.ts)
        before: async (user) => ({ data: { ...acceptableSignUpName(user), locale: siteLocale((user as { locale?: unknown }).locale) } }),
        after: async (user, context) => {
          // Programs a coach sent to this address wait as invitations the member answers in their programs
          // (program-invitations.ts): nothing is enrolled here.
          // Every new account (e-mail, Google or Apple) is announced to the admin and the contact address
          const provider = signupProvider(context);
          await notifyNewSignup(user as Parameters<typeof notifyNewSignup>[0], context?.path, provider);
          // ... and added to the anonymous total of the day's sign-ups by method (admin funnel); never fails the sign-up
          await incrementUsage("signup", signupMethodKey(context?.path, provider));
        },
      },
      update: {
        before: async (user) => {
          // A name changed after sign-up (update-user, the Apple sign-in) goes through the sign-up's word filter: a
          // coach's name is shown to their students
          const { name, firstName, lastName } = user as { name?: unknown; firstName?: unknown; lastName?: unknown };
          if (findObjectionableText(...[name, firstName, lastName].filter((value): value is string => typeof value === "string"))) {
            throw new APIError("BAD_REQUEST", { message: OBJECTIONABLE_NAME });
          }
          return "locale" in user ? { data: { ...user, locale: siteLocale(user.locale) } } : { data: user };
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
    // A sign-in with an address not confirmed yet sends a new link (better-auth 1.2 always did, 1.6 only with this)
    sendOnSignIn: true,
    sendVerificationEmail: async ({ user, url }, _req) => {
      try {
        const urlObject = new URL(url);
        const params = new URLSearchParams(urlObject.search);
        // After the click, the user is signed in and lands on the training profile, then on the page they signed up
        // from (signUpAction): never another address
        params.set("callbackURL", keptOnboardingCallback(params.get("callbackURL")));

        // reconstruction
        urlObject.search = params.toString();
        const finalUrl = urlObject.toString();

        // In the member's language (stored at sign-up)
        const locale = await localeOf(user.id);
        const texts = authEmailTexts(locale).verify;
        await sendEmail({
          to: user.email,
          subject: texts.subject,
          text: `${texts.text} ${finalUrl}`,
          react: VerifyEmail({ url: finalUrl, locale }),
        });
      } catch (error) {
        console.error("Error sending verification email:", error);
      }
    },
  },
  emailAndPassword: {
    requireEmailVerification: true,
    // A reset signs the account out everywhere: whoever had the old password loses their session too
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      // The link always leads back to SahaFit's reset page, whatever address the request asked for
      const link = new URL(url);
      link.searchParams.set("callbackURL", `${link.origin}/${paths.resetPassword}`);
      const finalUrl = link.toString();
      const locale = await localeOf(user.id);
      const texts = authEmailTexts(locale).reset;
      await sendEmail({
        to: user.email,
        subject: texts.subject,
        text: `${texts.text} ${finalUrl}`,
        react: ResetPasswordEmail({ url: finalUrl, locale }),
      });
    },
    // scrypt with a salt per password; the old sha256 hashes still sign in and are upgraded by the hook below
    password: createPasswordHasher(env.BETTER_AUTH_SECRET),
    enabled: true,
  },
  hooks: {
    before: requireLiveSession,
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
      mapProfileToUser: () => ({ firstName: "", lastName: "" }),
    },
  },
});
