import { z } from "zod";
import { createEnv } from "@t3-oss/env-nextjs";

const booleanString = z.enum(["true", "false"]).transform((val) => val === "true");

/**
 * This is the schema for the environment variables.
 *
 * Please import **this** file and use the `env` variable
 */
export const env = createEnv({
  server: {
    BETTER_AUTH_URL: z.string().url(),
    DATABASE_URL: z.string().url(),
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(1),
    NODE_ENV: z.enum(["development", "production", "test"]),
    BETTER_AUTH_SECRET: z.string().min(1),
    OPENPANEL_SECRET_KEY: z.string().optional(),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().positive().optional(),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    SMTP_FROM: z.string().optional(),
    //issue fixed in zod 4. See https://github.com/colinhacks/zod/issues/3906
    SMTP_SECURE: booleanString.default("false"),
    // Anthropic API key, the last resort of the AI keys of Admin → Fournisseurs IA (Coach IA, Chef IA); optional when
    // keys are set there
    ANTHROPIC_API_KEY: z.string().optional(),
    // Encrypts the AI keys stored by Admin → Fournisseurs IA; BETTER_AUTH_SECRET is used when it is not set. Changing
    // it makes the stored keys unreadable (they must be entered again)
    AI_KEYS_SECRET: z.string().min(16).optional(),
    // Vercel Blob store of the admin uploads (videos, photos); without it the admin keeps pasting links
    BLOB_READ_WRITE_TOKEN: z.string().optional(),
    // Web Push (notifications of student alerts on the coaches' and admins' phones); off without the key pair
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
    VAPID_SUBJECT: z.string().optional(),
    // Stripe (Premium and coach subscriptions): secret or restricted key (sk_/rk_ live or test) and the signing secret of the
    // webhook endpoint /api/stripe/webhook (whsec_...). Without the key the offers are shown but cannot be bought.
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    // "true" once Stripe Tax is activated in the Stripe dashboard: VAT computed per country, inside the prices
    STRIPE_AUTOMATIC_TAX: booleanString.default("false"),
    // Local tests only (stripe-mock or a fake server, e.g. http://localhost:12111); ignored in production
    STRIPE_API_BASE: z.string().url().optional(),
    // RevenueCat (subscriptions bought in the store app, docs/app-android.md): the public SDK keys of the apps (goog_…,
    // appl_…; public by design, handed to the app), the secret API key (sk_…) read by the server, and the value of the
    // Authorization header of its webhook /api/billing/store/webhook. Without them the app shows no store offers.
    REVENUECAT_ANDROID_API_KEY: z.string().optional(),
    REVENUECAT_IOS_API_KEY: z.string().optional(),
    REVENUECAT_SECRET_KEY: z.string().optional(),
    REVENUECAT_WEBHOOK_AUTH: z.string().optional(),
    // Local tests only (a fake RevenueCat server); ignored in production
    REVENUECAT_API_BASE: z.string().url().optional(),
    // Notifications of the store app (Firebase Cloud Messaging): the JSON key of a Firebase service account, as is or
    // base64. Without it only the website's notifications (Web Push) are sent.
    FIREBASE_SERVICE_ACCOUNT: z.string().optional(),
    // Sign in with Apple in the iOS app (docs/app-ios.md): the "Sign in with Apple" key of the Apple developer account
    // (team id, key id, contents of the .p8 file). Signing in works without it; with it, the member's Apple tokens are
    // revoked when they delete their account, as Apple asks.
    APPLE_TEAM_ID: z.string().optional(),
    APPLE_KEY_ID: z.string().optional(),
    APPLE_PRIVATE_KEY: z.string().optional(),
  },
  /**
   * If you add `client` environment variables, you need to add them to
   * `experimental__runtimeEnv` as well.
   */
  client: {
    NEXT_PUBLIC_OPENPANEL_CLIENT_ID: z.string().optional(),
    NEXT_PUBLIC_APP_URL: z.string().url(),
    // GA4
    NEXT_PUBLIC_GA4_MEASUREMENT_ID: z.string().optional(),
  },

  experimental__runtimeEnv: {
    NEXT_PUBLIC_OPENPANEL_CLIENT_ID: process.env.NEXT_PUBLIC_OPENPANEL_CLIENT_ID,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_GA4_MEASUREMENT_ID: process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID,
  },
});
