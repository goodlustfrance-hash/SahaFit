/**
 * Shrinks a big camera photo (JPEG, PNG) to PHOTO_MAX_SIDE before upload: a 12-megapixel phone photo of 5 MB becomes a
 * few hundred KB, plenty for an exercise card, and the canvas drops the EXIF block (GPS position of the phone included).
 * Browser only (canvas). Returns the original file whenever shrinking fails or does not help.
 */
import { PHOTO_MAX_SIDE, fitWithin } from "../model/upload-rules";

const JPEG_QUALITY = 0.85;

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

export async function downscalePhoto(file: File): Promise<File> {
  try {
    const image = await decode(file);
    try {
      if (Math.max(image.width, image.height) <= PHOTO_MAX_SIDE) return file;
      const { width, height } = fitWithin(image.width, image.height, PHOTO_MAX_SIDE);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) return file;
      context.drawImage(image.source, 0, 0, width, height);
      // Same format as the original: the extension in the pathname, and PNG transparency, stay right
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, file.type, JPEG_QUALITY));
      if (!blob || blob.size >= file.size) return file;
      return new File([blob], file.name, { type: file.type, lastModified: file.lastModified });
    } finally {
      image.close();
    }
  } catch {
    return file;
  }
}
