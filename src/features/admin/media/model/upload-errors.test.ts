import { describe, expect, it } from "vitest";

import { uploadErrorCodeOf, uploadErrorMessage } from "./upload-errors";

import type { UploadErrorCode } from "./upload-errors";

// Messages as the @vercel/blob SDK builds them (BlobError prefixes "Vercel Blob: ")
const blobError = (message: string) => new Error(`Vercel Blob: ${message}`);

describe("uploadErrorCodeOf", () => {
  it("maps the SDK errors", () => {
    expect(uploadErrorCodeOf(blobError("Failed to  retrieve the client token"))).toBe("REFUSED_BY_SERVER");
    expect(uploadErrorCodeOf(blobError("Client token has expired."))).toBe("TOKEN_EXPIRED");
    expect(uploadErrorCodeOf(blobError("File is too large, the file length cannot be greater than 20971520 bytes."))).toBe("TOO_LARGE");
    expect(uploadErrorCodeOf(blobError("Content type mismatch, text/html is not allowed."))).toBe("UNSUPPORTED_TYPE");
    expect(uploadErrorCodeOf(blobError("Pathname mismatch, expected a. Check the pathname used in upload()"))).toBe("REFUSED_BY_SERVER");
    expect(uploadErrorCodeOf(blobError("This store does not exist."))).toBe("STORE_UNAVAILABLE");
    expect(uploadErrorCodeOf(blobError("This store has been suspended."))).toBe("STORE_UNAVAILABLE");
    expect(uploadErrorCodeOf(blobError("Access denied, please provide a valid token for this resource."))).toBe("STORE_UNAVAILABLE");
    expect(uploadErrorCodeOf(blobError("Too many requests please lower the number of concurrent requests."))).toBe("SERVICE_BUSY");
    expect(uploadErrorCodeOf(blobError("The blob service is currently not available. Please try again."))).toBe("SERVICE_BUSY");
    expect(uploadErrorCodeOf(blobError("The request was aborted."))).toBe("ABORTED");
  });

  it("maps browser errors and unknown values", () => {
    expect(uploadErrorCodeOf(new DOMException("The user aborted a request.", "AbortError"))).toBe("ABORTED");
    expect(uploadErrorCodeOf(new TypeError("Network request failed"))).toBe("NETWORK");
    expect(uploadErrorCodeOf(new TypeError("Load failed"))).toBe("NETWORK");
    expect(uploadErrorCodeOf(blobError("Unknown error, please visit https://vercel.com/help."))).toBe("UNKNOWN");
    expect(uploadErrorCodeOf(null)).toBe("UNKNOWN");
    expect(uploadErrorCodeOf({ message: "odd" })).toBe("UNKNOWN");
  });
});

describe("uploadErrorMessage", () => {
  it("has a French message for every code", () => {
    const codes: UploadErrorCode[] = [
      "EMPTY_FILE",
      "UNSUPPORTED_TYPE",
      "WRONG_KIND",
      "TOO_LARGE",
      "REFUSED_BY_SERVER",
      "TOKEN_EXPIRED",
      "STORE_UNAVAILABLE",
      "SERVICE_BUSY",
      "ABORTED",
      "NETWORK",
      "UNKNOWN",
    ];
    for (const code of codes) expect(uploadErrorMessage(code).length, code).toBeGreaterThan(5);
  });

  it("gives the limit of the file's kind", () => {
    expect(uploadErrorMessage("TOO_LARGE", "video")).toBe("Fichier trop lourd : 200 Mo maximum pour une vidéo.");
    expect(uploadErrorMessage("TOO_LARGE", "image")).toBe("Fichier trop lourd : 20 Mo maximum pour une photo.");
    expect(uploadErrorMessage("TOO_LARGE")).toContain("200 Mo");
  });

  it("points to the right button when the kind is wrong", () => {
    expect(uploadErrorMessage("WRONG_KIND", "image")).toContain("attend une vidéo");
    expect(uploadErrorMessage("WRONG_KIND", "video")).toContain("attend une photo");
  });
});
