"use client";

import { useEffect, useRef } from "react";
import { useCurrentLocale } from "locales/client";

import { authClient, useSession } from "@/features/auth/lib/auth-client";

const ATTEMPT_KEY = "sahafit.session-guard";

/**
 * Signs out a browser whose account was banned or deleted by the admin. The server already treats it as signed out
 * (the custom session returns no user), but its cookies would keep the "signed in" menus for up to 30 days.
 */
export function SessionGuard() {
  const { data } = useSession();
  const locale = useCurrentLocale();
  const done = useRef(false);

  useEffect(() => {
    if (data?.user) {
      // A valid session again (e.g. the ban was lifted): the guard may act again later
      try {
        sessionStorage.removeItem(ATTEMPT_KEY);
      } catch {
        // Storage blocked: nothing to reset
      }
      return;
    }
    if (!data || done.current) return;
    done.current = true;
    // One try per tab: never a reload loop if the sign-out request itself fails
    try {
      if (sessionStorage.getItem(ATTEMPT_KEY)) return;
      sessionStorage.setItem(ATTEMPT_KEY, "1");
    } catch {
      // Storage blocked: the ref still limits it to one try for this page
    }
    const target = data.banned ? `/${locale}/auth/signin?error=banned` : `/${locale}`;
    authClient
      .signOut()
      .catch(() => undefined)
      .finally(() => window.location.assign(target));
  }, [data, locale]);

  return null;
}
