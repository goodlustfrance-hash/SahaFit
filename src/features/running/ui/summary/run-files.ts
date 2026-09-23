/**
 * Local file downloads (GPX, CSV, JSON export, route image). Everything is generated on the device: no upload.
 */

/** Starts the download of `blob` under `fileName`. Returns false when the browser cannot do it. */
export function downloadBlob(blob: Blob, fileName: string): boolean {
  if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return false;
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.rel = "noopener";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    return true;
  } catch {
    return false;
  } finally {
    // Revoked later: some browsers read the URL asynchronously after the click
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

export const MIME = {
  gpx: "application/gpx+xml;charset=utf-8",
  csv: "text/csv;charset=utf-8",
  json: "application/json;charset=utf-8",
  png: "image/png",
} as const;
