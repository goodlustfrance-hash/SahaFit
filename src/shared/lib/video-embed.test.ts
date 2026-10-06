import { describe, expect, it } from "vitest";

import { normalizeVideoInput, videoAddressOf, videoEmbedOf } from "./video-embed";

describe("videoAddressOf", () => {
  it("takes the src of a pasted iframe code", () => {
    const code = "<iframe width=\"640\" height=\"360\" src=\"https://adilo.bigcommand.com/watch/AbC123?x=1&amp;y=2\" frameborder=\"0\" allowfullscreen></iframe>";
    expect(videoAddressOf(code)).toBe("https://adilo.bigcommand.com/watch/AbC123?x=1&y=2");
  });

  it("keeps a plain link", () => {
    expect(videoAddressOf("  https://vimeo.com/123456  ")).toBe("https://vimeo.com/123456");
  });
});

describe("normalizeVideoInput", () => {
  it("stores YouTube as its embed address", () => {
    expect(normalizeVideoInput("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toEqual({ ok: true, url: "https://www.youtube.com/embed/dQw4w9WgXcQ" });
    expect(normalizeVideoInput("https://youtu.be/dQw4w9WgXcQ")).toEqual({ ok: true, url: "https://www.youtube.com/embed/dQw4w9WgXcQ" });
  });

  it("stores Adilo from a link or its iframe code", () => {
    const expected = { ok: true, url: "https://adilo.bigcommand.com/watch/AbC123" };
    expect(normalizeVideoInput("https://adilo.bigcommand.com/watch/AbC123")).toEqual(expected);
    expect(normalizeVideoInput("<iframe src=\"https://adilo.bigcommand.com/watch/AbC123\" allowfullscreen></iframe>")).toEqual(expected);
  });

  it("turns video pages into their player", () => {
    expect(normalizeVideoInput("https://vimeo.com/76979871")).toEqual({ ok: true, url: "https://player.vimeo.com/video/76979871" });
    expect(normalizeVideoInput("https://vimeo.com/76979871/abc123def")).toEqual({ ok: true, url: "https://player.vimeo.com/video/76979871?h=abc123def" });
    expect(normalizeVideoInput("https://www.loom.com/share/0123abcd")).toEqual({ ok: true, url: "https://www.loom.com/embed/0123abcd" });
    expect(normalizeVideoInput("https://www.dailymotion.com/video/x8abcd_some-title")).toEqual({
      ok: true,
      url: "https://www.dailymotion.com/embed/video/x8abcd",
    });
    expect(normalizeVideoInput("https://drive.google.com/file/d/1AbCdEf/view?usp=sharing")).toEqual({
      ok: true,
      url: "https://drive.google.com/file/d/1AbCdEf/preview",
    });
    expect(normalizeVideoInput("https://streamable.com/xyz12")).toEqual({ ok: true, url: "https://streamable.com/e/xyz12" });
    expect(normalizeVideoInput("https://myco.wistia.com/medias/abc123")).toEqual({ ok: true, url: "https://fast.wistia.net/embed/iframe/abc123" });
  });

  it("keeps the player addresses of iframe codes", () => {
    expect(normalizeVideoInput("<iframe src=\"https://player.vimeo.com/video/76979871?h=abc\"></iframe>")).toEqual({
      ok: true,
      url: "https://player.vimeo.com/video/76979871?h=abc",
    });
    expect(normalizeVideoInput("<iframe src=\"https://iframe.mediadelivery.net/embed/123/abc-def\"></iframe>")).toEqual({
      ok: true,
      url: "https://iframe.mediadelivery.net/embed/123/abc-def",
    });
  });

  it("keeps a video file", () => {
    expect(normalizeVideoInput("https://media.saha-fit.com/jab.mp4")).toEqual({ ok: true, url: "https://media.saha-fit.com/jab.mp4" });
  });

  it("clears an empty field", () => {
    expect(normalizeVideoInput("   ")).toEqual({ ok: true, url: null });
  });

  it("refuses unknown sites, plain http frames and scripts", () => {
    expect(normalizeVideoInput("https://example.com/watch/123")).toEqual({ ok: false });
    expect(normalizeVideoInput("<iframe src=\"https://evil.example/login\"></iframe>")).toEqual({ ok: false });
    expect(normalizeVideoInput("http://adilo.bigcommand.com/watch/AbC123")).toEqual({ ok: false });
    expect(normalizeVideoInput("http://cdn.example.com/jab.mp4")).toEqual({ ok: false });
    expect(normalizeVideoInput("https://cdn.example.com/jab.mp4")).toEqual({ ok: true, url: "https://cdn.example.com/jab.mp4" });
    expect(normalizeVideoInput("javascript:alert(1)")).toEqual({ ok: false });
    expect(normalizeVideoInput("https://notbigcommand.com/watch/1")).toEqual({ ok: false });
  });
});

describe("videoEmbedOf", () => {
  it("tells how to play each kind", () => {
    expect(videoEmbedOf("https://www.youtube.com/embed/dQw4w9WgXcQ")).toEqual({ kind: "youtube", id: "dQw4w9WgXcQ" });
    expect(videoEmbedOf("https://media.saha-fit.com/jab.mp4")).toEqual({ kind: "file", src: "https://media.saha-fit.com/jab.mp4" });
    expect(videoEmbedOf("https://adilo.bigcommand.com/watch/AbC123")).toEqual({
      kind: "frame",
      src: "https://adilo.bigcommand.com/watch/AbC123",
      provider: "adilo",
    });
    expect(videoEmbedOf(null)).toBeNull();
    expect(videoEmbedOf("https://example.com/page")).toBeNull();
  });
});
