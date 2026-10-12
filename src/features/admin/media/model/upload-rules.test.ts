import { describe, expect, it } from "vitest";

import {
  MAX_UPLOAD_BYTES,
  displayNameOf,
  extensionOf,
  fitWithin,
  folderOf,
  formatBytes,
  isReservedBlobUrl,
  isReservedPathname,
  isVercelBlobUrl,
  mediaKindOf,
  planUpload,
  shouldDownscalePhoto,
  slugifyFileName,
  uploadTokenRules,
} from "./upload-rules";

const MB = 1024 * 1024;
const file = (name: string, type: string, size = 1000) => ({ name, type, size });

describe("extensionOf / mediaKindOf", () => {
  it("reads the extension in lower case, ignoring folders", () => {
    expect(extensionOf("IMG_0001.JPG")).toBe("jpg");
    expect(extensionOf("exercises/jab.v2.mp4")).toBe("mp4");
    expect(extensionOf("C:\\Users\\me\\clip.MOV")).toBe("mov");
    expect(extensionOf("no-extension")).toBe("");
    expect(extensionOf(".hidden")).toBe("");
  });

  it("tells photos from videos, and ignores query strings", () => {
    expect(mediaKindOf("library/photo.webp")).toBe("image");
    expect(mediaKindOf("library/anim.gif")).toBe("image");
    expect(mediaKindOf("https://x.public.blob.vercel-storage.com/exercises/jab-abc.mp4?download=1")).toBe("video");
    expect(mediaKindOf("clip.mov")).toBe("video");
    expect(mediaKindOf("notes.pdf")).toBeNull();
    expect(mediaKindOf("photo.heic")).toBeNull();
  });
});

describe("slugifyFileName", () => {
  it("makes a short URL-safe name", () => {
    expect(slugifyFileName("Jab du bras avant (2).MOV")).toBe("jab-du-bras-avant-2");
    expect(slugifyFileName("Élan  crochet_gauche.jpg")).toBe("elan-crochet-gauche");
    expect(slugifyFileName("../../etc/passwd.png")).toBe("passwd");
    expect(slugifyFileName("C:\\fakepath\\Coup de pied.mp4")).toBe("coup-de-pied");
  });

  it("falls back to 'media' and caps the length", () => {
    expect(slugifyFileName("😀.jpg")).toBe("media");
    expect(slugifyFileName(".mp4")).toBe("media");
    const long = slugifyFileName(`${"a".repeat(59)} b.jpg`);
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith("-")).toBe(false);
  });
});

describe("planUpload", () => {
  it("builds the pathname and content type from the extension", () => {
    expect(planUpload(file("Mon Jab.MP4", "video/mp4"), "exercises")).toEqual({
      ok: true,
      pathname: "exercises/mon-jab.mp4",
      kind: "video",
      contentType: "video/mp4",
    });
    expect(planUpload(file("IMG_1.jpeg", "image/jpeg"), "library", "image")).toMatchObject({ ok: true, pathname: "library/img-1.jpeg", contentType: "image/jpeg" });
    expect(planUpload(file("clip.mov", "video/quicktime"), "library")).toMatchObject({ ok: true, contentType: "video/quicktime" });
  });

  it("uses the content type when the file has no extension", () => {
    expect(planUpload(file("1000012345", "image/png"), "library")).toMatchObject({ ok: true, pathname: "library/1000012345.png", kind: "image" });
  });

  it("refuses unsupported types, the wrong kind, empty and oversized files", () => {
    expect(planUpload(file("photo.heic", "image/heic"), "library")).toEqual({ ok: false, error: "UNSUPPORTED_TYPE", kind: null });
    expect(planUpload(file("page.html", "text/html"), "library")).toMatchObject({ ok: false, error: "UNSUPPORTED_TYPE" });
    expect(planUpload(file("jab.jpg", "image/jpeg"), "exercises", "video")).toEqual({ ok: false, error: "WRONG_KIND", kind: "image" });
    expect(planUpload(file("jab.mp4", "video/mp4", 0), "exercises")).toMatchObject({ ok: false, error: "EMPTY_FILE" });
    expect(planUpload(file("big.png", "image/png", MAX_UPLOAD_BYTES.image + 1), "library")).toEqual({ ok: false, error: "TOO_LARGE", kind: "image" });
    expect(planUpload(file("big.mp4", "video/mp4", MAX_UPLOAD_BYTES.video + 1), "library")).toMatchObject({ ok: false, error: "TOO_LARGE" });
    expect(planUpload(file("ok.mp4", "video/mp4", MAX_UPLOAD_BYTES.video), "library")).toMatchObject({ ok: true });
  });

  it("builds only pathnames the server accepts", () => {
    for (const name of ["Jab (final).MOV", "élan.jpg", "x.webp", "😀.gif", `${"long-".repeat(30)}.mp4`, "1000012345"]) {
      const plan = planUpload(file(name, "image/png"), "exercises");
      if (plan.ok) expect(uploadTokenRules(plan.pathname)).not.toBeNull();
    }
  });
});

describe("uploadTokenRules", () => {
  it("allows only the content type of the extension, with the size limit of its kind", () => {
    expect(uploadTokenRules("exercises/jab.mp4")).toEqual({
      folder: "exercises",
      kind: "video",
      allowedContentTypes: ["video/mp4"],
      maximumSizeInBytes: 200 * MB,
    });
    expect(uploadTokenRules("library/photo.jpg")).toEqual({
      folder: "library",
      kind: "image",
      allowedContentTypes: ["image/jpeg"],
      maximumSizeInBytes: 20 * MB,
    });
    expect(uploadTokenRules("library/clip.mov")?.allowedContentTypes).toEqual(["video/quicktime"]);
  });

  it("refuses other folders, nested or odd paths and other types", () => {
    for (const pathname of [
      "avatars/me.jpg",
      "exercises/../secret.jpg",
      "exercises/sub/jab.mp4",
      "/exercises/jab.mp4",
      "exercises/Jab.mp4",
      "exercises/jab .mp4",
      "exercises/-jab.mp4",
      "exercises/jab.html",
      "exercises/jab.svg",
      "exercises/.mp4",
      "exercises/jab.mp4.html",
      "library/",
      "",
    ]) {
      expect(uploadTokenRules(pathname), pathname).toBeNull();
    }
  });
});

describe("stored files", () => {
  it("recognises Vercel Blob URLs only", () => {
    expect(isVercelBlobUrl("https://abc123.public.blob.vercel-storage.com/library/jab-x.mp4")).toBe(true);
    expect(isVercelBlobUrl("http://abc123.public.blob.vercel-storage.com/library/jab-x.mp4")).toBe(false);
    expect(isVercelBlobUrl("https://blob.vercel-storage.com.evil.com/x.mp4")).toBe(false);
    expect(isVercelBlobUrl("https://abc123.public.blob.vercel-storage.com/")).toBe(false);
    expect(isVercelBlobUrl("library/jab.mp4")).toBe(false);
  });

  it("reads the folder and a readable name", () => {
    expect(folderOf("exercises/jab-abc.mp4")).toBe("exercises");
    expect(folderOf("library/x.jpg")).toBe("library");
    expect(folderOf("other/x.jpg")).toBeNull();
    expect(folderOf("x.jpg")).toBeNull();
    expect(displayNameOf("library/jab-du-bras-avant-kF3q9ZxP0aB7cD2eF4gH6iJ8kL0mN1.mp4")).toBe("jab-du-bras-avant.mp4");
    expect(displayNameOf("library/jab-du-bras-avant.mp4")).toBe("jab-du-bras-avant.mp4");
  });
});

describe("photo downscaling", () => {
  it("only shrinks big JPEG and PNG photos", () => {
    expect(shouldDownscalePhoto({ type: "image/jpeg", size: 5 * MB })).toBe(true);
    expect(shouldDownscalePhoto({ type: "image/png", size: 3 * MB })).toBe(true);
    expect(shouldDownscalePhoto({ type: "image/jpeg", size: 1 * MB })).toBe(false);
    expect(shouldDownscalePhoto({ type: "image/gif", size: 10 * MB })).toBe(false);
    expect(shouldDownscalePhoto({ type: "image/webp", size: 10 * MB })).toBe(false);
    expect(shouldDownscalePhoto({ type: "video/mp4", size: 100 * MB })).toBe(false);
  });

  it("fits the longest side in the box without enlarging", () => {
    expect(fitWithin(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3024, 4032, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(0, 0, 1600)).toEqual({ width: 1, height: 1 });
  });
});

describe("formatBytes", () => {
  it("uses French units", () => {
    expect(formatBytes(850)).toBe("850 o");
    expect(formatBytes(1536)).toBe("1,5 Ko");
    expect(formatBytes(20 * MB)).toBe("20 Mo");
    expect(formatBytes(200 * MB)).toBe("200 Mo");
    expect(formatBytes(3.25 * 1024 * MB)).toBe("3,3 Go");
    expect(formatBytes(-1)).toBe("");
  });
});

describe("isReservedPathname / isReservedBlobUrl (the Android app's files)", () => {
  const store = "https://abc123xyz.public.blob.vercel-storage.com";

  it("recognises the APKs and android/latest.json, as list() and addresses give them", () => {
    for (const pathname of ["android/latest.json", "android/sahafit-1.2.0-7.apk", "/android/latest.json"]) {
      expect({ pathname, reserved: isReservedPathname(pathname) }).toEqual({ pathname, reserved: true });
    }
    for (const url of [
      `${store}/android/latest.json`,
      `${store}/android/sahafit-1.2.0-7.apk`,
      `${store}//android/latest.json`,
      `${store}/%61ndroid/latest.json`,
      `${store}/exercises/../android/latest.json`,
      `${store}/android/latest.json?download=1`,
    ]) {
      expect({ url, reserved: isReservedBlobUrl(url) }).toEqual({ url, reserved: true });
    }
  });

  it("leaves the library's own media alone", () => {
    for (const pathname of ["exercises/jab-3Fq.mp4", "library/android-logo.png", "androids/x.png", "Android/x.png"]) {
      expect({ pathname, reserved: isReservedPathname(pathname) }).toEqual({ pathname, reserved: false });
    }
    expect(isReservedBlobUrl(`${store}/library/android-logo.png`)).toBe(false);
    expect(isReservedBlobUrl(`${store}/exercises/jab.mp4`)).toBe(false);
  });

  it("refuses an address it cannot read rather than guess", () => {
    expect(isReservedBlobUrl("not a url")).toBe(true);
    expect(isReservedBlobUrl(`${store}/%E0%A4%A/x.png`)).toBe(true);
  });
});
