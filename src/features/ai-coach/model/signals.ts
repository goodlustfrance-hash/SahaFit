// The SDK's structured-output helper reads zod 4 schemas
import * as z from "zod/v4";

import type { AiSignalAudience, AiSignalKind, AiSignalSeverity } from "@prisma/client";

/**
 * Signals the background analysis draws from the member's messages, and who gets them. The model classifies; these
 * rules decide the audience and when an alert is only a repeat of one still open.
 */
export const AI_SIGNAL_KINDS = [
  "injury",
  "pain",
  "demotivation",
  "diet_slip",
  "session_feedback",
  "frustration",
  "distress",
  "bug",
] as const satisfies readonly AiSignalKind[];

export const AI_SIGNAL_SEVERITIES = ["info", "warning", "urgent"] as const satisfies readonly AiSignalSeverity[];

/** An app bug is for the SahaFit team; psychological distress stays with the admins (not every coach is trained for it). */
export function audienceFor(kind: AiSignalKind): AiSignalAudience {
  return kind === "bug" || kind === "distress" ? "admin" : "coach_and_admin";
}

/** Distress is always urgent, whatever the model said; session feedback never is. */
export function normalizeSeverity(kind: AiSignalKind, severity: AiSignalSeverity): AiSignalSeverity {
  if (kind === "distress") return "urgent";
  if (kind === "session_feedback" && severity === "urgent") return "warning";
  return severity;
}

/** An open signal of the same kind within this window is updated instead of raising a new alert. */
export const SIGNAL_REPEAT_WINDOW_MS = 72 * 60 * 60 * 1000;

export function isRepeatOf(
  existing: { kind: AiSignalKind; status: string; createdAt: Date },
  kind: AiSignalKind,
  now: Date,
): boolean {
  return existing.kind === kind && existing.status !== "resolved" && now.getTime() - existing.createdAt.getTime() < SIGNAL_REPEAT_WINDOW_MS;
}

const SEVERITY_RANK: Record<AiSignalSeverity, number> = { info: 0, warning: 1, urgent: 2 };

export function higherSeverity(a: AiSignalSeverity, b: AiSignalSeverity): AiSignalSeverity {
  return SEVERITY_RANK[a] >= SEVERITY_RANK[b] ? a : b;
}

/**
 * Alerts that also go out by e-mail and phone notification, so a coach who is not in the app hears of a student's
 * problem: everything that needs a follow-up (warning) or action today (urgent). Plain information stays in the bell.
 */
export function shouldNotify(severity: AiSignalSeverity): boolean {
  return severity !== "info";
}

export const INJURY_STATUSES = ["active", "recovering"] as const;
export const MOTIVATION_LEVELS = ["high", "ok", "low"] as const;

export interface AiInjury {
  area: string;
  note: string;
  since: string | null;
  status: (typeof INJURY_STATUSES)[number];
}

/** What the analysis returns for one message (structured output, validated by the API against this schema). */
export const analysisSchema = z.object({
  signals: z
    .array(
      z.object({
        kind: z.enum(AI_SIGNAL_KINDS),
        severity: z.enum(AI_SIGNAL_SEVERITIES),
        summary: z.string().describe("One or two sentences for the coach/admin, third person, in the member's language"),
        excerpt: z.string().describe("The member's own words that show it, quoted briefly"),
      }),
    )
    .describe("Empty when the message raises nothing worth an alert"),
  memory: z.object({
    injuries: z
      .array(
        z.object({
          area: z.string().describe("Body part, e.g. 'genou droit'"),
          note: z.string(),
          since: z.string().nullable().describe("When it started, as the member said it, or null"),
          status: z.enum(INJURY_STATUSES),
        }),
      )
      .nullable()
      .describe("The complete updated list of current injuries/pains, or null when nothing changed"),
    motivation: z.enum(MOTIVATION_LEVELS).nullable().describe("Only when the message shows it clearly, else null"),
    summary: z.string().nullable().describe("The updated running summary of the member (max 600 characters), or null when nothing new"),
  }),
});

export type AiAnalysis = z.infer<typeof analysisSchema>;

/** Reads the injuries stored in the member context (JSON column), dropping malformed entries. */
export function parseInjuries(raw: unknown): AiInjury[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { area, note, since, status } = item as Record<string, unknown>;
    if (typeof area !== "string" || !area.trim()) return [];
    return [
      {
        area: area.trim().slice(0, 80),
        note: typeof note === "string" ? note.trim().slice(0, 200) : "",
        since: typeof since === "string" && since.trim() ? since.trim().slice(0, 40) : null,
        status: status === "recovering" ? "recovering" : "active",
      } satisfies AiInjury,
    ];
  });
}

/** Keeps the stored texts short: they go into every prompt and every coach screen. */
export function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}
