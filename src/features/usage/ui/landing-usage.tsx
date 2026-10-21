"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

import { linkSource, signUpHrefWithSource, visitSource } from "../model/visit-source";
import { countUsage } from "../lib/count-usage";

import type { MouseEvent, ReactNode } from "react";

/** One visit per page load: coming back to the page through the site's own links is the same visit. */
let visitCounted = false;

/**
 * The visitors' presentation page as the anonymous counters see it (docs/parcours-membres.md), around the page itself:
 * - after the page is shown, one "visit" with where it came from (the link's ?ref= or ?utm_source=, else the other
 *   site, else "direct");
 * - its sign-up links carry that source (?ref=) to the sign-up form, which counts it with the new account (e-mail
 *   sign-ups only). The source is read from the address of the page, never kept on the device.
 * A box of its own would change the page's layout: the wrapper has none ("display: contents"), and only listens to clicks.
 */
export function LandingUsage({ children }: { children: ReactNode }) {
  const router = useRouter();
  const source = useRef<string | null>(null);

  useEffect(() => {
    source.current = linkSource(window.location.search);
    if (visitCounted) return;
    visitCounted = true;
    countUsage("visit", visitSource({ search: window.location.search, referrer: document.referrer, host: window.location.hostname }));
  }, []);

  /** Before the link handles the click: a sign-up link gets the source (also for a new tab), a plain click goes there. */
  const carrySource = (event: MouseEvent<HTMLDivElement>, navigate: boolean) => {
    const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
    const href = anchor ? signUpHrefWithSource(anchor.getAttribute("href") ?? "", source.current, window.location.origin) : null;
    if (!anchor || !href) return;
    anchor.setAttribute("href", href);
    const plainClick = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
    if (navigate && plainClick && anchor.getAttribute("target") !== "_blank") {
      // The link of the page (next/link) then does nothing: it would open its own address, without the source
      event.preventDefault();
      router.push(href);
    }
  };

  return (
    <div className="contents" onAuxClickCapture={(event) => carrySource(event, false)} onClickCapture={(event) => carrySource(event, true)}>
      {children}
    </div>
  );
}
