import { Prisma } from "@prisma/client";

import { normalizeUsageLabel, usageDay } from "../model/usage-events";

import type { UsageEvent } from "../model/usage-events";

import { prisma } from "@/shared/lib/prisma";

/**
 * Adds one to the total of the day for an event and a label (prisma UsageCounter): one statement, safe when several
 * requests count the same total at once. Nothing else is written: no identifier, no time, no request detail.
 */
export function incrementUsageSql(event: UsageEvent, label: string, now: Date): Prisma.Sql {
  return Prisma.sql`
    INSERT INTO "usage_counters" ("day", "event", "label", "count")
    VALUES (${usageDay(now)}::date, ${event}, ${label}, 1)
    ON CONFLICT ("day", "event", "label") DO UPDATE SET "count" = "usage_counters"."count" + 1`;
}

let failureLogged = false;

/**
 * Counts one event. Never throws and never fails what called it (a sign-up, a page): a count that cannot be saved,
 * the table missing before its migration included, is lost, and only the first failure of the instance is logged.
 */
export async function incrementUsage(event: UsageEvent, label?: unknown, now: Date = new Date()): Promise<void> {
  try {
    await prisma.$executeRaw(incrementUsageSql(event, normalizeUsageLabel(label), now));
  } catch (error) {
    if (failureLogged) return;
    failureLogged = true;
    const reason = error instanceof Error ? error.message : String(error);
    console.warn(`[usage] counter not saved (is the usage_counters migration applied?): ${reason}`);
  }
}
