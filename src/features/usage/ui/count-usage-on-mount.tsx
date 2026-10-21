"use client";

import { useEffect } from "react";

import { countUsage } from "../lib/count-usage";

import type { ClientUsageEvent } from "../model/usage-events";

/** Counts one event once the page is shown in the browser (never during the server render). Renders nothing. */
export function CountUsageOnMount({ event, label = "" }: { event: ClientUsageEvent; label?: string }) {
  useEffect(() => {
    countUsage(event, label);
  }, [event, label]);
  return null;
}
