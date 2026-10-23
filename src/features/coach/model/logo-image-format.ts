/**
 * The formats a coach logo may come in, recognised from the file's first bytes. The browser's file.type is only what
 * the coach's device says, and sharp picks its decoder from the bytes themselves: without this check an SVG, TIFF,
 * GIF or HEIF file sent as image/png would reach librsvg, libtiff or libheif, whose flaws are the ones behind the
 * sharp security updates. Only PNG, JPEG and WebP reach sharp, as the upload field promises.
 */
export type LogoImageFormat = "png" | "jpeg" | "webp";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
// WebP is a RIFF file: "RIFF", the size on 4 bytes, then "WEBP"
const RIFF_SIGNATURE = [0x52, 0x49, 0x46, 0x46];
const WEBP_SIGNATURE = [0x57, 0x45, 0x42, 0x50];

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return bytes.length >= offset + signature.length && signature.every((byte, index) => bytes[offset + index] === byte);
}

export function logoImageFormat(bytes: Uint8Array): LogoImageFormat | null {
  if (startsWith(bytes, PNG_SIGNATURE)) return "png";
  if (startsWith(bytes, JPEG_SIGNATURE)) return "jpeg";
  if (startsWith(bytes, RIFF_SIGNATURE) && startsWith(bytes, WEBP_SIGNATURE, 8)) return "webp";
  return null;
}
