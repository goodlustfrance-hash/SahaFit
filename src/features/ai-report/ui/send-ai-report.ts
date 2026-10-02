import { AI_REPORT_LIMITS } from "../model/ai-report";

import type { AiReportSource } from "../model/ai-report";

export const AI_REPORT_API = "/api/ai/report";

export interface AiReportRequest {
  source: AiReportSource;
  /** The coach answer saved on the server (absent for the Chef IA, or for an answer stopped before it was saved) */
  messageId?: string;
  /** What the member saw */
  excerpt: string;
  reason?: string;
}

/** What the member is told: sent, too many reports this hour, or it did not leave (network, server, session). */
export type AiReportOutcome = "sent" | "too_many" | "failed";

/** The body of the request, cut to the limits of the API: a very long answer can still be reported. */
export function reportBody({ source, messageId, excerpt, reason }: AiReportRequest) {
  const why = reason?.trim().slice(0, AI_REPORT_LIMITS.reasonMax);
  return {
    source,
    ...(messageId ? { messageId } : {}),
    excerpt: excerpt.trim().slice(0, AI_REPORT_LIMITS.excerptMax),
    ...(why ? { reason: why } : {}),
  };
}

export async function sendAiReport(request: AiReportRequest): Promise<AiReportOutcome> {
  try {
    const response = await fetch(AI_REPORT_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reportBody(request)),
    });
    if (response.ok) return "sent";
    return response.status === 429 ? "too_many" : "failed";
  } catch {
    return "failed";
  }
}

// What was reported during this visit: an answer or a result shown again (remounted) stays "already reported"
const reported = new Set<string>();

export const wasReported = (key: string) => reported.has(key);

export function markReported(key: string): void {
  reported.add(key);
}
