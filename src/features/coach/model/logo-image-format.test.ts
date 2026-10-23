import { describe, expect, it } from "vitest";

import { logoImageFormat } from "./logo-image-format";

const bytes = (...values: (number | string)[]) =>
  Uint8Array.from(values.flatMap((value) => (typeof value === "string" ? [...value].map((char) => char.charCodeAt(0)) : [value])));

describe("the format of a coach logo, read from its bytes", () => {
  it("recognises PNG, JPEG and WebP", () => {
    expect(logoImageFormat(bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13))).toBe("png");
    expect(logoImageFormat(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 16, "JFIF"))).toBe("jpeg");
    expect(logoImageFormat(bytes("RIFF", 0x24, 0, 0, 0, "WEBPVP8 "))).toBe("webp");
  });

  it("refuses what sharp would hand to another decoder, whatever type the browser declared", () => {
    expect(logoImageFormat(bytes("<svg xmlns=\"http://www.w3.org/2000/svg\"/>"))).toBeNull();
    expect(logoImageFormat(bytes("<?xml version=\"1.0\"?><svg/>"))).toBeNull();
    expect(logoImageFormat(bytes("GIF89a", 1, 0, 1, 0))).toBeNull();
    expect(logoImageFormat(bytes("II*", 0, 8, 0, 0, 0))).toBeNull();
    expect(logoImageFormat(bytes(0, 0, 0, 0x1c, "ftypavif"))).toBeNull();
    expect(logoImageFormat(bytes(0, 0, 0, 0x18, "ftypheic"))).toBeNull();
    // A RIFF file that is not WebP (a WAV sound)
    expect(logoImageFormat(bytes("RIFF", 0x24, 0, 0, 0, "WAVEfmt "))).toBeNull();
  });

  it("refuses a file too short to hold a signature", () => {
    expect(logoImageFormat(new Uint8Array())).toBeNull();
    expect(logoImageFormat(bytes(0x89, "PN"))).toBeNull();
    expect(logoImageFormat(bytes("RIFF", 0, 0))).toBeNull();
  });
});
