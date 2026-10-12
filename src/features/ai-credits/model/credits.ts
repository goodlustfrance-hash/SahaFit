/**
 * AI credits: bought by the member, spent only once the free or daily allowance is used up, and they do not expire.
 * A Coach IA message costs 1 credit, a Chef IA use (photo analysis or menu) 5. Sold in packs, on the site (Stripe) and in
 * the store apps (consumable in-app products, same ids on Google Play and the App Store).
 */
export const AI_CREDIT_COST = { coachMessage: 1, chefUse: 5 } as const;

export const AI_CREDIT_PACK_IDS = ["credits_100", "credits_300", "credits_1000"] as const;
export type AiCreditPackId = (typeof AI_CREDIT_PACK_IDS)[number];

export interface AiCreditPack {
  id: AiCreditPackId;
  credits: number;
  /** Price on the site, euros, taxes included (the stores show their own price). */
  priceCents: number;
  /** Product id of the consumable in Google Play Console, App Store Connect and RevenueCat. */
  storeProductId: string;
}

export const AI_CREDIT_PACKS: Record<AiCreditPackId, AiCreditPack> = {
  credits_100: { id: "credits_100", credits: 100, priceCents: 299, storeProductId: "sahafit_credits_100" },
  credits_300: { id: "credits_300", credits: 300, priceCents: 699, storeProductId: "sahafit_credits_300" },
  credits_1000: { id: "credits_1000", credits: 1000, priceCents: 1999, storeProductId: "sahafit_credits_1000" },
};

export const isAiCreditPackId = (value: unknown): value is AiCreditPackId => AI_CREDIT_PACK_IDS.includes(value as AiCreditPackId);

/** The pack of a store product id (Google Play may add ":base-plan" to an id), null for any other product. */
export function packOfStoreProduct(productId: string | null | undefined): AiCreditPack | null {
  const id = productId?.split(":")[0];
  return Object.values(AI_CREDIT_PACKS).find((pack) => pack.storeProductId === id) ?? null;
}

/** Coach IA messages a member can still send: what is left today, plus what their credits pay for (null: not counted). */
export function messagesAvailable(remainingToday: number | null, credits: number): number | null {
  return remainingToday === null ? null : remainingToday + Math.floor(Math.max(0, credits) / AI_CREDIT_COST.coachMessage);
}

export interface PackPriceContext {
  /** The page sells through the iPhone app's App Store. */
  inStore: boolean;
  /** The App Store's own price of the pack (its currency and taxes), null until it is read. */
  storePrice: string | null;
  /** The iPhone app without its store context: nothing can be bought, and the website's prices are never shown. */
  iosWithoutStore: boolean;
}

/** The price written on a pack: the App Store's in the iPhone app, the site's in euros on the website and the Android app. */
export function packPrice(
  pack: AiCreditPackId,
  { inStore, storePrice, iosWithoutStore }: PackPriceContext,
  formatEuros: (euros: number) => string,
): string | null {
  if (inStore) return storePrice;
  if (iosWithoutStore) return null;
  return formatEuros(AI_CREDIT_PACKS[pack].priceCents / 100);
}
