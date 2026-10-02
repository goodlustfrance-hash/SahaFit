import { afterEach, describe, expect, it, vi } from "vitest";

import { AI_REPORT_LIMITS, aiReportSchema } from "../model/ai-report";
import { AI_REPORT_API, markReported, reportBody, sendAiReport, wasReported } from "./send-ai-report";

afterEach(() => {
  vi.unstubAllGlobals();
});

/** fetch answering with this status, or failing like a lost connection. */
const stubFetch = (status: number | "offline") => {
  const fetchMock = vi.fn(async () => {
    if (status === "offline") throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify(status === 200 ? { ok: true } : { error: "X" }), { status });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

describe("reportBody", () => {
  it("cuts a long answer and reason to the limits of the API, so they are still accepted", () => {
    const body = reportBody({ source: "coach", messageId: "m1", excerpt: `  ${"a".repeat(5000)}  `, reason: "b".repeat(600) });
    expect(body.excerpt).toHaveLength(AI_REPORT_LIMITS.excerptMax);
    expect(body.reason).toHaveLength(AI_REPORT_LIMITS.reasonMax);
    expect(aiReportSchema.safeParse(body).success).toBe(true);
  });

  it("leaves out an empty reason and a missing message id", () => {
    expect(reportBody({ source: "chef", excerpt: "Un menu", reason: "   " })).toEqual({ source: "chef", excerpt: "Un menu" });
    expect(reportBody({ source: "coach", messageId: undefined, excerpt: "Une réponse arrêtée" })).toEqual({
      source: "coach",
      excerpt: "Une réponse arrêtée",
    });
  });
});

describe("sendAiReport", () => {
  it("posts the report as JSON and says it was sent", async () => {
    const fetchMock = stubFetch(200);
    await expect(sendAiReport({ source: "coach", messageId: "m1", excerpt: "Réponse", reason: "Choquant" })).resolves.toBe("sent");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(AI_REPORT_API);
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(init.body as string)).toEqual({ source: "coach", messageId: "m1", excerpt: "Réponse", reason: "Choquant" });
  });

  it("tells the hourly limit apart from the other failures", async () => {
    stubFetch(429);
    await expect(sendAiReport({ source: "chef", excerpt: "Un menu" })).resolves.toBe("too_many");
    for (const status of [400, 401, 404, 503] as const) {
      stubFetch(status);
      await expect(sendAiReport({ source: "chef", excerpt: "Un menu" })).resolves.toBe("failed");
    }
    stubFetch("offline");
    await expect(sendAiReport({ source: "chef", excerpt: "Un menu" })).resolves.toBe("failed");
  });
});

describe("wasReported", () => {
  it("remembers the items reported during the visit", () => {
    expect(wasReported("coach:m42")).toBe(false);
    markReported("coach:m42");
    expect(wasReported("coach:m42")).toBe(true);
    expect(wasReported("coach:m43")).toBe(false);
  });
});
