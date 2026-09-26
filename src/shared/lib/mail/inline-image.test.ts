import { describe, expect, it } from "vitest";

import { inlineImageFromDataUrl } from "./inline-image";

describe("inline e-mail image from a data URL", () => {
  it("decodes a PNG data URL", () => {
    const image = inlineImageFromDataUrl("data:image/png;base64,iVBORw0KGgo=", "coach-logo");
    expect(image).toMatchObject({ filename: "coach-logo.png", cid: "coach-logo", contentType: "image/png" });
    expect(image?.content.subarray(1, 4).toString()).toBe("PNG");
  });

  it("gives nothing for a path, an empty value or another type", () => {
    expect(inlineImageFromDataUrl("/sahafit-icon.png", "x")).toBeNull();
    expect(inlineImageFromDataUrl(null, "x")).toBeNull();
    expect(inlineImageFromDataUrl("data:text/html;base64,PGI+", "x")).toBeNull();
  });
});
