import Stripe from "stripe";

import { env } from "@/env";

let client: Stripe | null | undefined;

/** The Stripe client, null while STRIPE_SECRET_KEY is not set (the offers are then shown without a way to buy). */
export function getStripe(): Stripe | null {
  if (client !== undefined) return client;
  const key = env.STRIPE_SECRET_KEY;
  if (!key) {
    client = null;
    return client;
  }
  // STRIPE_API_BASE points to stripe-mock or a fake server in local tests; never in production
  const base = env.NODE_ENV !== "production" && env.STRIPE_API_BASE ? new URL(env.STRIPE_API_BASE) : null;
  client = new Stripe(key, {
    appInfo: { name: "SahaFit", url: "https://saha-fit.com" },
    maxNetworkRetries: 2,
    ...(base ? { host: base.hostname, port: Number(base.port) || 80, protocol: base.protocol.replace(":", "") as "http" | "https" } : {}),
  });
  return client;
}

export const stripeConfigured = () => getStripe() !== null;
export const webhookConfigured = () => Boolean(env.STRIPE_WEBHOOK_SECRET);
