import { describe, expect, it } from "vitest";

import { isRunningLivePath, isRunningPath, runDetailHref, runningHistoryHref, runningHref } from "./running-paths";

describe("running paths", () => {
  it("recognises the live page with or without locale", () => {
    expect(isRunningLivePath("/running")).toBe(true);
    expect(isRunningLivePath("/running/")).toBe(true);
    expect(isRunningLivePath("/fr/running")).toBe(true);
    expect(isRunningLivePath("/zh-CN/running")).toBe(true);
    expect(isRunningLivePath("/running/history")).toBe(false);
    expect(isRunningLivePath("/fr/running/123")).toBe(false);
    expect(isRunningLivePath("/runningclub")).toBe(false);
    expect(isRunningLivePath("/tools")).toBe(false);
    expect(isRunningLivePath(null)).toBe(false);
  });

  it("recognises every running page for the navigation", () => {
    expect(isRunningPath("/fr/running")).toBe(true);
    expect(isRunningPath("/running/history")).toBe(true);
    expect(isRunningPath("/ar/running/abc?new=1")).toBe(true);
    expect(isRunningPath("/runningclub")).toBe(false);
    expect(isRunningPath("/fr/tools/running")).toBe(false);
  });

  it("builds locale prefixed links", () => {
    expect(runningHref("fr")).toBe("/fr/running");
    expect(runningHistoryHref("en")).toBe("/en/running/history");
    expect(runDetailHref("fr", "a b")).toBe("/fr/running/a%20b");
    expect(runDetailHref("fr", "id-1", true)).toBe("/fr/running/id-1?new=1");
  });
});
