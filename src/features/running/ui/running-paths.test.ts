import { describe, expect, it, vi } from "vitest";

import {
  isRunningLivePath,
  isRunningLiveView,
  isRunningPath,
  runDetailHref,
  runningHistoryHref,
  runningHref,
  runSummaryFromSearch,
  showOnRunningPage,
} from "./running-paths";

const search = (query: string) => new URLSearchParams(query);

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
  });

  it("opens a run summary on the /running page, whose cached shell does not depend on the run id", () => {
    expect(runDetailHref("fr", "id-1")).toBe("/fr/running?run=id-1");
    expect(runDetailHref("fr", "id-1", true)).toBe("/fr/running?run=id-1&new=1");
    expect(runDetailHref("fr", "a b&c")).toBe("/fr/running?run=a%20b%26c");
    // The path is the live page: the service worker answers it from its cache offline (its key ignores the query)
    const url = new URL(runDetailHref("zh-CN", "8c1f7f0e-2b8e-4a39-9e61-6f0c7a0e5b11", true), "https://sahafit.test");
    expect(isRunningLivePath(url.pathname)).toBe(true);
    expect(runSummaryFromSearch(url.searchParams)).toEqual({ id: "8c1f7f0e-2b8e-4a39-9e61-6f0c7a0e5b11", isNew: true });
  });

  it("reads the requested summary from the query", () => {
    expect(runSummaryFromSearch(search("run=abc"))).toEqual({ id: "abc", isNew: false });
    expect(runSummaryFromSearch(search("run=abc&new=1"))).toEqual({ id: "abc", isNew: true });
    expect(runSummaryFromSearch(search("run=a%20b%26c"))).toEqual({ id: "a b&c", isNew: false });
    expect(runSummaryFromSearch(search("new=1"))).toBeNull();
    expect(runSummaryFromSearch(search("run="))).toBeNull();
    expect(runSummaryFromSearch(search("run=%20%20"))).toBeNull();
    expect(runSummaryFromSearch(search(`run=${"x".repeat(129)}`))).toBeNull();
    expect(runSummaryFromSearch(null)).toBeNull();
  });

  it("treats /running with a summary as not the live screen (the mini bar must stay)", () => {
    expect(isRunningLiveView("/fr/running", search(""))).toBe(true);
    expect(isRunningLiveView("/fr/running", null)).toBe(true);
    expect(isRunningLiveView("/fr/running", search("run=abc"))).toBe(false);
    expect(isRunningLiveView("/fr/running/history", search(""))).toBe(false);
  });

  it("changes the URL of the /running page without navigating", () => {
    const history = { pushState: vi.fn(), replaceState: vi.fn() };
    showOnRunningPage("/fr/running?run=abc&new=1", "replace", history);
    expect(history.replaceState).toHaveBeenCalledWith(null, "", "/fr/running?run=abc&new=1");
    showOnRunningPage("/fr/running", "push", history);
    expect(history.pushState).toHaveBeenCalledWith(null, "", "/fr/running");
  });
});
