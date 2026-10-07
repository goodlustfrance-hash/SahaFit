/**
 * A photo from the camera or the gallery, made small enough to send: longest side 1280 px (the AI models read food
 * labels well at that size and shrink larger images anyway), JPEG at 82 %. A 12-megapixel phone photo of 4 MB becomes
 * about 200 KB. Browser only (canvas).
 */
const MAX_SIDE = 1280;
const QUALITY = 0.82;

export interface PreparedPhoto {
  mediaType: "image/jpeg";
  /** Base64 without the data: prefix. */
  data: string;
  /** Data URL for the thumbnail. */
  previewUrl: string;
}

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close(): void }> {
  if (typeof createImageBitmap === "function") {
    // imageOrientation: the photo stays upright whatever the EXIF rotation of the camera
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Throws when the file cannot be decoded as an image (e.g. HEIC in a browser that does not read it). */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const image = await decode(file);
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No 2D canvas");
    context.drawImage(image.source, 0, 0, width, height);
    const previewUrl = canvas.toDataURL("image/jpeg", QUALITY);
    return { mediaType: "image/jpeg", data: previewUrl.slice(previewUrl.indexOf(",") + 1), previewUrl };
  } finally {
    image.close();
  }
}
