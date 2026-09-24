import { describe, expect, it } from "vitest";

import { isFocusLost, trapTabTarget } from "./focus-trap";

describe("trapTabTarget", () => {
  const items = ["minimize", "info", "pause", "finish"];

  it("wraps from the last element to the first, and from the first to the last with Shift", () => {
    expect(trapTabTarget(items, "finish", true, false)).toBe("minimize");
    expect(trapTabTarget(items, "minimize", true, true)).toBe("finish");
  });

  it("lets the browser move the focus between the elements of the view", () => {
    expect(trapTabTarget(items, "info", true, false)).toBeNull();
    expect(trapTabTarget(items, "pause", true, true)).toBeNull();
    // An element of the view that Tab does not reach (the view itself, a focused text): the next one is still inside
    expect(trapTabTarget(items, "heading", true, false)).toBeNull();
  });

  it("brings a focus found outside the view back into it", () => {
    expect(trapTabTarget(items, "footer-link", false, false)).toBe("minimize");
    expect(trapTabTarget(items, "header-link", false, true)).toBe("finish");
    expect(trapTabTarget(items, null, false, false)).toBe("minimize");
    expect(trapTabTarget(items, null, true, true)).toBe("finish");
  });

  it("does nothing without a focusable element, and keeps a single one", () => {
    expect(trapTabTarget([], "anything", false, false)).toBeNull();
    expect(trapTabTarget(["pause"], "pause", true, false)).toBe("pause");
    expect(trapTabTarget(["pause"], "pause", true, true)).toBe("pause");
  });
});

describe("isFocusLost", () => {
  const body = { tag: "body" };

  it("is true when the focused element went away (nothing, or the body)", () => {
    expect(isFocusLost({ activeElement: null, body })).toBe(true);
    expect(isFocusLost({ activeElement: body, body })).toBe(true);
  });

  it("is false while a control holds the focus", () => {
    expect(isFocusLost({ activeElement: { tag: "button" }, body })).toBe(false);
  });
});
