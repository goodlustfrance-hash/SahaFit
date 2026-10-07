import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * Encryption of the AI provider keys stored in the database (AES-256-GCM). The key is derived from AI_KEYS_SECRET, or
 * from BETTER_AUTH_SECRET when it is not set (both live only in Vercel): a database dump alone does not give the keys.
 * Changing that secret makes the stored keys unreadable: they must then be entered again in Admin → Fournisseurs IA.
 */

const VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;

function encryptionKey(secret = process.env.AI_KEYS_SECRET || process.env.BETTER_AUTH_SECRET): Buffer {
  if (!secret) throw new Error("No secret to encrypt the AI keys (AI_KEYS_SECRET or BETTER_AUTH_SECRET)");
  return Buffer.from(hkdfSync("sha256", secret, "sahafit", "ai-provider-keys", 32));
}

export function encryptApiKey(apiKey: string, secret?: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(apiKey, "utf8"), cipher.final()]);
  return `${VERSION}:${Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64")}`;
}

/** Throws when the value was not encrypted with the current secret (or was altered). */
export function decryptApiKey(stored: string, secret?: string): string {
  const [version, payload] = stored.split(":", 2);
  if (version !== VERSION || !payload) throw new Error("Unknown key format");
  const data = Buffer.from(payload, "base64");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(secret), data.subarray(0, IV_BYTES));
  decipher.setAuthTag(data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([decipher.update(data.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
}
