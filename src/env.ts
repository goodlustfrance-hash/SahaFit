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
    // Claude API key of the "What's in my fridge" tool (photo analysis and recipes); the tool says it is off without it
    ANTHROPIC_API_KEY: z.string().optional(),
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
