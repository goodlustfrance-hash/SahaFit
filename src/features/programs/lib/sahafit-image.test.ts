import { describe, expect, it } from "vitest";

import { IMAGE_NOT_HOSTED_REJECTION, isBlobStoreUrl, isImageNotHostedRejection, isSahaFitImage, isSitePath } from "./sahafit-image";

const STORE = "https://abc123xyz.public.blob.vercel-storage.com";

describe("pictures hosted by SahaFit", () => {
  it("accepts the site's own files and the Blob store's", () => {
    for (const image of [
      "/images/pilates/cover.webp",
      "/images/emojis/SahaFitBiceps.png",
      "/sahafit-icon.png",
      `${STORE}/library/cover-3Fq9x.jpg`,
      `${STORE}/exercises/jab-abc.webp?download=1`,
    ]) {
      expect({ image, accepted: isSahaFitImage(image) }).toEqual({ image, accepted: true });
    }
  });

  it("refuses another site, also written the ways a browser or fetch() would still read as one", () => {
    for (const image of [
      "https://evil.example/pixel.png",
      "http://169.254.169.254/latest/meta-data/",
      "//evil.example/pixel.png",
      "/\\evil.example/pixel.png",
      "/\t/evil.example/pixel.png",
      "/\n/evil.example/pixel.png",
      "javascript:alert(1)",
      "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
      " /images/cover.png",
      "images/cover.png",
      "",
    ]) {
      expect({ image, accepted: isSahaFitImage(image) }).toEqual({ image, accepted: false });
    }
  });

  it("refuses the site's routes that are not files: the API (the preview itself), Next's image proxy, a query", () => {
    expect(isSitePath("/api/og/program/force")).toBe(false);
    expect(isSitePath("/API/og/program/force")).toBe(false);
    expect(isSitePath("/%61pi/og/program/force")).toBe(false);
    expect(isSitePath("/images/../api/og/program/force")).toBe(false);
    expect(isSitePath("/_next/image?url=https%3A%2F%2Fevil.example%2Fx.png&w=640&q=75")).toBe(false);
    expect(isSitePath("/images/cover.png?redirect=https://evil.example")).toBe(false);
    expect(isSitePath("/images/cover.png#x")).toBe(false);
    expect(isSitePath("/%E0%A4%A")).toBe(false);
    expect(isSitePath("/apiculture.png")).toBe(true);
  });

  it("knows the Blob store only by its exact host, over https, without credentials or port", () => {
    expect(isBlobStoreUrl(`${STORE}/library/x.png`)).toBe(true);
    expect(isBlobStoreUrl("http://abc123xyz.public.blob.vercel-storage.com/library/x.png")).toBe(false);
    expect(isBlobStoreUrl("https://abc123xyz.public.blob.vercel-storage.com.evil.example/x.png")).toBe(false);
    expect(isBlobStoreUrl("https://public.blob.vercel-storage.com/x.png")).toBe(false);
    expect(isBlobStoreUrl("https://a.b.public.blob.vercel-storage.com/x.png")).toBe(false);
    expect(isBlobStoreUrl("https://user:pass@abc123xyz.public.blob.vercel-storage.com/x.png")).toBe(false);
    expect(isBlobStoreUrl("https://abc123xyz.public.blob.vercel-storage.com:8443/x.png")).toBe(false);
    expect(isBlobStoreUrl(`${STORE}/`)).toBe(false);
  });

  it("recognises the refusal a program save returns, and nothing else", () => {
    expect(isImageNotHostedRejection(IMAGE_NOT_HOSTED_REJECTION)).toBe(true);
    expect(isImageNotHostedRejection({ rejected: "OBJECTIONABLE_TEXT" })).toBe(false);
    expect(isImageNotHostedRejection({ id: "p1", slug: "force" })).toBe(false);
    expect(isImageNotHostedRejection(null)).toBe(false);
  });
});
