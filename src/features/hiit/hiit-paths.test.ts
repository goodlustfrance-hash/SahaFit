import { describe, expect, it, vi } from "vitest";

import {
  hiitHref,
  hiitVideosHref,
  hiitRepeatFromSearch,
  hiitRepeatHref,
  hiitSessionFromSearch,
  hiitSessionHref,
  isHiitLiveView,
  isHiitPagePath,
  isHiitPath,
  showOnHiitPage,
} from "./hiit-paths";

const search = (query: string) => new URLSearchParams(query);
const ID = "hiit-3f2b8c1e-8a4e-4c1b-9b7e-0d6a3c2f1e5a";

describe("hiit paths", () => {
  it("recognises the HIIT pages with or without locale, and nothing else", () => {
    expect(isHiitPath("/hiit")).toBe(true);
    expect(isHiitPath("/fr/hiit")).toBe(true);
    expect(isHiitPath("/zh-CN/hiit/")).toBe(true);
    expect(isHiitPath("/ar/hiit/anything")).toBe(true);
    expect(isHiitPath("/fr/hiitclub")).toBe(false);
    expect(isHiitPath("/fr/tools/hiit")).toBe(false);
    expect(isHiitPath(undefined)).toBe(false);
    expect(isHiitPagePath("/en/hiit")).toBe(true);
    expect(isHiitPagePath("/en/hiit/")).toBe(true);
    expect(isHiitPagePath("/en/hiit/history")).toBe(false);
  });

  it("builds locale prefixed links (the PWA scope is /{locale}/)", () => {
    expect(hiitHref("fr")).toBe("/fr/hiit");
    expect(hiitVideosHref("ar")).toBe("/ar/hiit/videos");
    expect(hiitSessionHref("fr", ID)).toBe(`/fr/hiit?session=${ID}`);
    expect(hiitSessionHref("en", ID, true)).toBe(`/en/hiit?session=${ID}&new=1`);
    expect(hiitRepeatHref("ar", ID)).toBe(`/ar/hiit?repeat=${ID}`);
  });

  it("reads a session summary or a repeat from the query, rejecting anything that is not a HIIT id", () => {
    expect(hiitSessionFromSearch(search(`session=${ID}&new=1`))).toEqual({ id: ID, isNew: true });
    expect(hiitSessionFromSearch(search(`session=${ID}`))).toEqual({ id: ID, isNew: false });
    expect(hiitSessionFromSearch(search("session=abc"))).toBeNull();
    expect(hiitSessionFromSearch(search(`session=hiit-${"a".repeat(200)}`))).toBeNull();
    expect(hiitSessionFromSearch(search("session=hiit-<script>"))).toBeNull();
    expect(hiitSessionFromSearch(search(""))).toBeNull();
    expect(hiitSessionFromSearch(null)).toBeNull();
    expect(hiitRepeatFromSearch(search(`repeat=${ID}`))).toBe(ID);
    expect(hiitRepeatFromSearch(search("repeat=running-1"))).toBeNull();
  });

  it("treats /hiit without a summary as the live view", () => {
    expect(isHiitLiveView("/fr/hiit", search(""))).toBe(true);
    expect(isHiitLiveView("/fr/hiit", search(`session=${ID}`))).toBe(false);
    expect(isHiitLiveView("/fr/running", search(""))).toBe(false);
  });

  it("changes the URL in place without a server request", () => {
    const history = { pushState: vi.fn(), replaceState: vi.fn() };
    showOnHiitPage("/fr/hiit?session=x", "replace", history);
    showOnHiitPage("/fr/hiit", "push", history);
    expect(history.replaceState).toHaveBeenCalledWith(null, "", "/fr/hiit?session=x");
    expect(history.pushState).toHaveBeenCalledWith(null, "", "/fr/hiit");
  });
});
