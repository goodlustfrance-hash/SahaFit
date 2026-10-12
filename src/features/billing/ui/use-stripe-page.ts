"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useCurrentLocale } from "locales/client";

import { appReturnPath, isAppPaymentReturn, parseAppPaymentReturn } from "../model/app-return";
import { useResetAccess } from "./use-access";

import { openExternalPage } from "@/shared/lib/native/external-page";

/**
 * Stripe's pages (Checkout, customer portal) from a page of SahaFit. On the website the page goes there, as before. In
 * the Android app they open in a Chrome tab (external-page.ts); back in the app, the page that confirms a paid checkout
 * is opened (the deep link of the return page carries its session, even when it comes a little after the member came
 * back), or the page's data is read again. Then, since the Stripe webhook may come a few seconds later, the access or
 * the credits balance is read for a short while and the page is refreshed as soon as it changes.
 */

/** What shows the payment arriving: the member's access (subscriptions, portal) or their AI credits balance. */
export type StripeWatch = "access" | "credits";

/** About 20 seconds in all, more often at first: the webhook usually comes within a few seconds. */
const POLL_DELAYS_MS = [1500, 2500, 3000, 4000, 5000, 6000];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The watched state as a comparable text, null when it cannot be read (offline, signed out). */
async function readState(watch: StripeWatch): Promise<string | null> {
  try {
    const response = await fetch(watch === "access" ? "/api/billing/access" : "/api/billing/credits", { cache: "no-store", credentials: "same-origin" });
    if (!response.ok) return null;
    const body = (await response.json()) as Record<string, unknown>;
    if (watch === "credits") return typeof body.credits === "number" ? String(body.credits) : null;
    const { premium, tier, source, coachPlan, subscription } = body;
    return JSON.stringify({ premium, tier, source, coachPlan, subscription });
  } catch {
    return null;
  }
}

export function useStripePage(watch: StripeWatch) {
  const router = useRouter();
  const locale = useCurrentLocale();
  const resetAccess = useResetAccess();
  /** Back from the tab, without a page that tells the outcome: the page says it is being updated. */
  const [refreshing, setRefreshing] = useState(false);
  const alive = useRef(true);
  /** The last return heard: a deep link that comes after a return without it takes over the reading. */
  const latest = useRef(0);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const afterReturn = useCallback(
    async (before: Promise<string | null>, returnUrl: string | null) => {
      const run = ++latest.current;
      const current = () => alive.current && run === latest.current;
      const appReturn = returnUrl ? parseAppPaymentReturn(returnUrl) : null;
      const path = appReturnPath(appReturn, locale);
      resetAccess();
      if (path) router.replace(path);
      else router.refresh();
      // A checkout left: nothing will change
      if (appReturn?.status === "cancel") {
        if (current()) setRefreshing(false);
        return;
      }
      setRefreshing(path === null);
      const initial = await before;
      for (const delay of POLL_DELAYS_MS) {
        await wait(delay);
        if (!current()) return;
        const now = await readState(watch);
        if (now !== null && initial !== null && now !== initial) {
          resetAccess();
          router.refresh();
          break;
        }
      }
      if (current()) setRefreshing(false);
    },
    [locale, resetAccess, router, watch],
  );

  /**
   * Opens a Stripe page. "tab": in the Android app's Chrome tab, this page stays and its busy buttons are to be released;
   * "page": the page is leaving for Stripe (the website).
   */
  const open = useCallback(
    async (url: string): Promise<"tab" | "page"> => {
      let before: Promise<string | null> = Promise.resolve(null);
      const result = await openExternalPage(url, {
        isReturn: isAppPaymentReturn,
        onReturn: (returnUrl) => void afterReturn(before, returnUrl),
      });
      // Read while the member is on Stripe: the state before the payment, to see it change afterwards
      if (result === "tab") before = readState(watch);
      return result;
    },
    [afterReturn, watch],
  );

  return { open, refreshing };
}
