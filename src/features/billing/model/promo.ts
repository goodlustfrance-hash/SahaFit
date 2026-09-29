import { z } from "zod";

import { STRIPE_PRODUCT_ID } from "./plans";

import type Stripe from "stripe";
import type { ProductKey } from "./plans";

/**
 * Promo codes made on the admin "Paiements" page: a Stripe coupon (the discount) and a promotion code (what the member
 * types in the payment page, where "Ajouter un code promo" is offered).
 */

export const PROMO_TARGET_PRODUCTS: Record<"all" | "premium" | "coach", ProductKey[] | null> = {
  all: null,
  premium: ["premium"],
  coach: ["coach_starter", "coach_pro", "coach_elite"],
};
export type PromoTarget = keyof typeof PROMO_TARGET_PRODUCTS;

export const promoInputSchema = z
  .object({
    // Stripe accepts letters, digits and dashes; the member can type it in any case
    code: z
      .string()
      .trim()
      .transform((code) => code.toUpperCase())
      .pipe(z.string().regex(/^[A-Z0-9-]{3,30}$/, "3 à 30 lettres, chiffres ou tirets.")),
    kind: z.enum(["percent", "amount"]),
    /** Percent off (1 to 100), or cents off. */
    value: z.number().positive(),
    duration: z.enum(["once", "repeating", "forever"]),
    /** Months of discount when `duration` is "repeating". */
    months: z.number().int().min(1).max(24).nullable(),
    target: z.enum(["all", "premium", "coach"]),
    maxRedemptions: z.number().int().min(1).max(100000).nullable(),
    /** Last day the code can be used, "2026-12-31" (until the end of that day in Paris). */
    lastDay: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    firstTimeOnly: z.boolean(),
  })
  .superRefine((input, context) => {
    if (input.kind === "percent" && (input.value > 100 || !Number.isInteger(input.value * 100))) {
      context.addIssue({ code: "custom", path: ["value"], message: "Remise en % : de 1 à 100." });
    }
    if (input.kind === "amount" && !Number.isInteger(input.value)) {
      context.addIssue({ code: "custom", path: ["value"], message: "Remise en euros : un montant en centimes." });
    }
    if (input.duration === "repeating" && input.months === null) {
      context.addIssue({ code: "custom", path: ["months"], message: "Indique le nombre de mois." });
    }
  });
export type PromoInput = z.infer<typeof promoInputSchema>;

/** The end of a day in Paris, as a Unix timestamp (a code "valid until 31 December" works all that day). */
export function endOfDayInParis(day: string): number {
  const noonUtc = new Date(`${day}T12:00:00Z`);
  const offset = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Paris", timeZoneName: "longOffset" })
    .formatToParts(noonUtc)
    .find((part) => part.type === "timeZoneName")?.value; // "GMT+02:00"
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(offset ?? "");
  const offsetMinutes = match ? (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) : 0;
  return Math.floor(Date.parse(`${day}T23:59:59Z`) / 1000) - offsetMinutes * 60;
}

/** The Stripe coupon of a promo code: the discount, how long it lasts, on which offers. */
export function couponParams(input: PromoInput): Stripe.CouponCreateParams {
  const products = PROMO_TARGET_PRODUCTS[input.target];
  return {
    name: `Code ${input.code}`,
    ...(input.kind === "percent" ? { percent_off: input.value } : { amount_off: input.value, currency: "eur" }),
    duration: input.duration,
    ...(input.duration === "repeating" && input.months ? { duration_in_months: input.months } : {}),
    ...(products ? { applies_to: { products: products.map((product) => STRIPE_PRODUCT_ID[product]) } } : {}),
    metadata: { sahafit_promo: "1", sahafit_target: input.target },
  };
}

const euros = (cents: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);

/** The discount and its duration in words, for the admin list: "-20 %", "pendant 3 mois". */
export function describeCoupon(coupon: Pick<Stripe.Coupon, "percent_off" | "amount_off" | "duration" | "duration_in_months">) {
  const discount = coupon.percent_off ? `-${coupon.percent_off} %` : coupon.amount_off ? `-${euros(coupon.amount_off)}` : "—";
  const duration =
    coupon.duration === "forever"
      ? "tant que l'abonnement dure"
      : coupon.duration === "repeating"
        ? `pendant ${coupon.duration_in_months ?? "?"} mois`
        : "sur le premier paiement";
  return { discount, duration };
}
