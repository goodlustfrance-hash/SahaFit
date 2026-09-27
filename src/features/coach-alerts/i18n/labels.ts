import { coachAlertsZhCn } from "./coach-alerts.zh-CN";
import { coachAlertsRu } from "./coach-alerts.ru";
import { coachAlertsPt } from "./coach-alerts.pt";
import { coachAlertsFr } from "./coach-alerts.fr";
import { coachAlertsEs } from "./coach-alerts.es";
import { coachAlertsEn } from "./coach-alerts.en";
import { coachAlertsAr } from "./coach-alerts.ar";

import type { AiSignalKind } from "@prisma/client";

const BY_LOCALE: Record<string, Record<string, string>> = {
  fr: coachAlertsFr,
  en: coachAlertsEn,
  es: coachAlertsEs,
  pt: coachAlertsPt,
  ru: coachAlertsRu,
  "zh-CN": coachAlertsZhCn,
  ar: coachAlertsAr,
};

/** The coach_alerts texts in a language, where next-international has no request locale (API routes, background work). */
export function coachAlertsText(locale: string | null | undefined, key: keyof typeof coachAlertsEn): string {
  return (BY_LOCALE[locale ?? "fr"] ?? coachAlertsFr)[key] ?? coachAlertsFr[key];
}

/** The alert kind in the recipient's language (notifications sent from the background analysis). */
export function signalKindLabel(locale: string | null | undefined, kind: AiSignalKind): string {
  return coachAlertsText(locale, `kind_${kind}`);
}
