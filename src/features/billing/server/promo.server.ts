import { couponParams, describeCoupon, endOfDayInParis } from "../model/promo";

import type Stripe from "stripe";
import type { PromoInput, PromoTarget } from "../model/promo";

export interface PromoView {
  id: string;
  code: string;
  active: boolean;
  discount: string;
  duration: string;
  target: PromoTarget | null;
  redeemed: number;
  maxRedemptions: number | null;
  expiresAt: string | null;
  firstTimeOnly: boolean;
}

/** A promo code and its coupon; the coupon is removed again when Stripe refuses the code (already taken, for example). */
export async function createPromotionCode(stripe: Stripe, input: PromoInput): Promise<string> {
  const coupon = await stripe.coupons.create(couponParams(input));
  try {
    const promotion = await stripe.promotionCodes.create({
      promotion: { type: "coupon", coupon: coupon.id },
      code: input.code,
      ...(input.maxRedemptions ? { max_redemptions: input.maxRedemptions } : {}),
      ...(input.lastDay ? { expires_at: endOfDayInParis(input.lastDay) } : {}),
      restrictions: { first_time_transaction: input.firstTimeOnly },
      metadata: { sahafit_promo: "1" },
    });
    return promotion.code;
  } catch (error) {
    await stripe.coupons.del(coupon.id).catch(() => undefined);
    throw error;
  }
}

/** The last 50 promo codes, newest first, with their use count. */
export async function listPromotionCodes(stripe: Stripe): Promise<PromoView[]> {
  const { data } = await stripe.promotionCodes.list({ limit: 50, expand: ["data.promotion.coupon"] });
  return data.map((promotion) => {
    const coupon = typeof promotion.promotion.coupon === "object" ? promotion.promotion.coupon : null;
    const described = coupon ? describeCoupon(coupon) : { discount: "—", duration: "" };
    const target = coupon?.metadata?.sahafit_target;
    return {
      id: promotion.id,
      code: promotion.code,
      active: promotion.active,
      ...described,
      target: target === "all" || target === "premium" || target === "coach" ? target : null,
      redeemed: promotion.times_redeemed,
      maxRedemptions: promotion.max_redemptions,
      expiresAt: promotion.expires_at ? new Date(promotion.expires_at * 1000).toISOString() : null,
      firstTimeOnly: promotion.restrictions.first_time_transaction,
    };
  });
}

export async function setPromotionCodeActive(stripe: Stripe, id: string, active: boolean) {
  await stripe.promotionCodes.update(id, { active });
}
