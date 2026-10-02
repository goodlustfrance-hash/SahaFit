import { z } from "zod";

/**
 * "Report" on an AI result (Google Play policy on AI-generated content): without leaving the app, the member flags an
 * answer of the AI coach or a result of the Chef IA. The report is e-mailed to the SahaFit contact address; nothing is
 * stored in the database.
 */
export const AI_REPORT_SOURCES = ["coach", "chef"] as const;
export type AiReportSource = (typeof AI_REPORT_SOURCES)[number];

export const AI_REPORT_LIMITS = {
  /** Characters of the reported text kept in the e-mail (a longer coach answer is cut) */
  excerptMax: 4000,
  reasonMax: 500,
  /** Reports per member and per hour, in the memory of the server instance (against a script, not an exact quota) */
  perHour: 10,
} as const;

/** POST /api/ai/report. The message id is the coach's saved answer: the server reads its text instead of the excerpt. */
export const aiReportSchema = z
  .object({
    source: z.enum(AI_REPORT_SOURCES),
    messageId: z.string().trim().min(1).max(64).optional(),
    excerpt: z.string().trim().min(1).max(AI_REPORT_LIMITS.excerptMax),
    reason: z.string().trim().max(AI_REPORT_LIMITS.reasonMax).optional(),
  })
  // The Chef IA keeps nothing: only a coach answer has an id
  .refine((report) => report.source === "coach" || report.messageId === undefined, { path: ["messageId"] });

export type AiReportInput = z.infer<typeof aiReportSchema>;
