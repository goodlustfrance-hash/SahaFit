import { describe, expect, it } from "vitest";

import { IMAGE_NOT_HOSTED_REJECTION, isBlobStoreUrl, isImageNotHostedRejection, isSahaFitImage, isSitePath } from "./sahafit-image";

const HOST = "abc123xyz.public.blob.vercel-storage.com";
const STORE = `https://${HOST}`;

describe("pictures hosted by SahaFit", () => {
  it("accepts the site's own files and SahaFit's Blob store's", () => {
    for (const image of [
      "/images/pilates/cover.webp",
      "/images/emojis/SahaFitBiceps.png",
      "/sahafit-icon.png",
      `${STORE}/library/cover-3Fq9x.jpg`,
      `${STORE}/exercises/jab-abc.webp?download=1`,
    ]) {
      expect({ image, accepted: isSahaFitImage(image, HOST) }).toEqual({ image, accepted: true });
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
      expect({ image, accepted: isSahaFitImage(image, HOST) }).toEqual({ image, accepted: false });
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
    expect(isSitePath("/images/apiculture.png")).toBe(true);
  });

  it("refuses a page of the site or a file that is no picture: a page in another language would switch the reader's", () => {
    for (const image of ["/ar/x", "/zh-CN/programs", "/ar/x.png", "/images/clip.mp4", "/images/", "/apiculture.png", "/manifest.json"]) {
      expect({ image, accepted: isSitePath(image) }).toEqual({ image, accepted: false });
    }
  });

  it("refuses the store's files that are no pictures, the Android app's above all", () => {
    expect(isBlobStoreUrl(`${STORE}/android/sahafit-1.2.1-9.apk`, HOST)).toBe(false);
    expect(isBlobStoreUrl(`${STORE}/android/latest.json`, HOST)).toBe(false);
    expect(isBlobStoreUrl(`${STORE}/android/cover.png`, HOST)).toBe(false);
    expect(isBlobStoreUrl(`${STORE}//android/cover.png`, HOST)).toBe(false);
    expect(isBlobStoreUrl(`${STORE}/%61ndroid/cover.png`, HOST)).toBe(false);
    expect(isBlobStoreUrl(`${STORE}/exercises/jab.mp4`, HOST)).toBe(false);
  });

  it("knows SahaFit's Blob store only by its exact host, over https, without credentials or port", () => {
    expect(isBlobStoreUrl(`${STORE}/library/x.png`, HOST)).toBe(true);
    expect(isBlobStoreUrl("https://ABC123XYZ.public.blob.vercel-storage.com/library/x.png", HOST)).toBe(true);
    expect(isBlobStoreUrl("http://abc123xyz.public.blob.vercel-storage.com/library/x.png", HOST)).toBe(false);
    expect(isBlobStoreUrl("https://abc123xyz.public.blob.vercel-storage.com.evil.example/x.png", HOST)).toBe(false);
    expect(isBlobStoreUrl("https://public.blob.vercel-storage.com/x.png", HOST)).toBe(false);
    expect(isBlobStoreUrl("https://a.abc123xyz.public.blob.vercel-storage.com/x.png", HOST)).toBe(false);
    expect(isBlobStoreUrl("https://user:pass@abc123xyz.public.blob.vercel-storage.com/x.png", HOST)).toBe(false);
    expect(isBlobStoreUrl("https://abc123xyz.public.blob.vercel-storage.com:8443/x.png", HOST)).toBe(false);
    expect(isBlobStoreUrl(`${STORE}/`, HOST)).toBe(false);
  });

  it("refuses another Vercel account's store (anybody can open one), and every store while SahaFit's is not set up", () => {
    expect(isSahaFitImage("https://otherstore.public.blob.vercel-storage.com/library/x.png", HOST)).toBe(false);
    expect(isSahaFitImage("https://abc123xy.public.blob.vercel-storage.com/library/x.png", HOST)).toBe(false);
    expect(isSahaFitImage(`${STORE}/library/x.png`, null)).toBe(false);
    expect(isSahaFitImage("/images/pilates/cover.webp", null)).toBe(true);
  });

  it("recognises the refusal a program save returns, and nothing else", () => {
    expect(isImageNotHostedRejection(IMAGE_NOT_HOSTED_REJECTION)).toBe(true);
    expect(isImageNotHostedRejection({ rejected: "OBJECTIONABLE_TEXT" })).toBe(false);
    expect(isImageNotHostedRejection({ id: "p1", slug: "force" })).toBe(false);
    expect(isImageNotHostedRejection(null)).toBe(false);
  });
});
