import type { InlineImage } from "./sendEmail";

/** An image stored as a data URL (e.g. a coach's logo), as an image to send inside an e-mail; null if it is not one. */
export function inlineImageFromDataUrl(dataUrl: string | null | undefined, cid: string): InlineImage | null {
  const match = dataUrl?.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const extension = match[1].split("/")[1].replace("jpeg", "jpg");
  return { filename: `${cid}.${extension}`, content: Buffer.from(match[2], "base64"), cid, contentType: match[1] };
}
