import { describe, expect, it } from "vitest";

import { analysisSchema, audienceFor, clip, higherSeverity, isRepeatOf, normalizeSeverity, parseInjuries, shouldNotify } from "./signals";

const now = new Date("2026-09-28T12:00:00Z");

describe("AI coach signals", () => {
  it("sends app bugs and distress to the admins only", () => {
    expect(audienceFor("bug")).toBe("admin");
    expect(audienceFor("distress")).toBe("admin");
    expect(audienceFor("injury")).toBe("coach_and_admin");
    expect(audienceFor("demotivation")).toBe("coach_and_admin");
  });

  it("makes distress urgent and never session feedback", () => {
    expect(normalizeSeverity("distress", "info")).toBe("urgent");
    expect(normalizeSeverity("session_feedback", "urgent")).toBe("warning");
    expect(normalizeSeverity("injury", "urgent")).toBe("urgent");
    expect(shouldNotify("urgent")).toBe(true);
    expect(shouldNotify("warning")).toBe(true);
    expect(shouldNotify("info")).toBe(false);
  });

  it("treats the same open kind within 72 hours as a repeat", () => {
    const recent = { kind: "pain" as const, status: "open", createdAt: new Date("2026-09-27T12:00:00Z") };
    expect(isRepeatOf(recent, "pain", now)).toBe(true);
    expect(isRepeatOf(recent, "injury", now)).toBe(false);
    expect(isRepeatOf({ ...recent, status: "acknowledged" }, "pain", now)).toBe(true);
    expect(isRepeatOf({ ...recent, status: "resolved" }, "pain", now)).toBe(false);
    expect(isRepeatOf({ ...recent, createdAt: new Date("2026-09-25T11:00:00Z") }, "pain", now)).toBe(false);
  });

  it("keeps the higher severity", () => {
    expect(higherSeverity("info", "urgent")).toBe("urgent");
    expect(higherSeverity("warning", "info")).toBe("warning");
  });

  it("reads stored injuries and drops malformed ones", () => {
    expect(
      parseInjuries([
        { area: " genou droit ", note: "douleur en descente", since: "lundi", status: "active" },
        { area: "épaule", status: "weird" },
        { note: "no area" },
        "text",
      ]),
    ).toEqual([
      { area: "genou droit", note: "douleur en descente", since: "lundi", status: "active" },
      { area: "épaule", note: "", since: null, status: "active" },
    ]);
    expect(parseInjuries(null)).toEqual([]);
  });

  it("validates an analysis with nothing to report", () => {
    const parsed = analysisSchema.safeParse({ signals: [], memory: { injuries: null, motivation: null, summary: null } });
    expect(parsed.success).toBe(true);
    expect(analysisSchema.safeParse({ signals: [{ kind: "rage", severity: "info", summary: "", excerpt: "" }], memory: {} }).success).toBe(false);
  });

  it("clips long texts on a word-agnostic boundary with an ellipsis", () => {
    expect(clip("  a   b  ", 10)).toBe("a b");
    expect(clip("abcdefghij", 5)).toBe("abcd…");
  });
});
