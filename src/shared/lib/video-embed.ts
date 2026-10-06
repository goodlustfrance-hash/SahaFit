import { youtubeVideoId } from "./youtube";

/**
 * Exercise videos: a YouTube video, a video file (.mp4, .webm, .mov), or the player of a known video host shown in a
 * frame (Adilo, Vimeo, Bunny Stream, Wistia, Loom, Dailymotion, Google Drive, Streamable). Admins and coaches paste a
 * link or the host's iframe code; only these hosts are let in a frame, so a pasted code cannot bring any other page
 * into the app.
 */

export type VideoProvider = "vimeo" | "adilo" | "bunny" | "wistia" | "loom" | "dailymotion" | "drive" | "streamable";

export type VideoEmbed = { kind: "youtube"; id: string } | { kind: "file"; src: string } | { kind: "frame"; src: string; provider: VideoProvider };

export const VIDEO_PROVIDER_NAMES: Record<VideoProvider, string> = {
  vimeo: "Vimeo",
  adilo: "Adilo",
  bunny: "Bunny Stream",
  wistia: "Wistia",
  loom: "Loom",
  dailymotion: "Dailymotion",
  drive: "Google Drive",
  streamable: "Streamable",
};

const VIDEO_FILE = /\.(mp4|webm|mov)$/i;
const IFRAME_SRC = /<iframe\b[^>]*\bsrc\s*=\s*(["'])(.*?)\1/i;
const hostIs = (hostname: string, domain: string) => hostname === domain || hostname.endsWith(`.${domain}`);

/** The address in a pasted iframe code (`<iframe src="…">`), else the text itself, trimmed. */
export function videoAddressOf(input: string): string {
  const value = input.trim();
  const match = IFRAME_SRC.exec(value);
  return (match ? match[2] : value).trim().replace(/&amp;/g, "&");
}

/** The player address of a known host's video page or player, null for any other address. */
function framePlayer(url: URL): { src: string; provider: VideoProvider } | null {
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);
  if (hostIs(host, "vimeo.com")) {
    if (host === "player.vimeo.com") return parts[0] === "video" && /^\d+$/.test(parts[1] ?? "") ? { src: url.href, provider: "vimeo" } : null;
    const index = parts.findIndex((part) => /^\d+$/.test(part));
    if (index < 0) return null;
    const hash = parts[index + 1] && /^[a-f0-9]+$/i.test(parts[index + 1]) ? `?h=${parts[index + 1]}` : "";
    return { src: `https://player.vimeo.com/video/${parts[index]}${hash}`, provider: "vimeo" };
  }
  // Adilo (BigCommand): its iframe code shows the video's own address (adilo.bigcommand.com/watch/…)
  if (hostIs(host, "bigcommand.com") || hostIs(host, "adilo.com")) return parts.length > 0 ? { src: url.href, provider: "adilo" } : null;
  if (host === "iframe.mediadelivery.net" || host === "player.mediadelivery.net") {
    return parts[0] === "embed" || parts[0] === "play" ? { src: url.href.replace("/play/", "/embed/"), provider: "bunny" } : null;
  }
  if (host === "fast.wistia.net" || host === "fast.wistia.com") {
    return parts[0] === "embed" ? { src: url.href, provider: "wistia" } : null;
  }
  if (hostIs(host, "wistia.com") && parts[0] === "medias" && parts[1]) {
    return { src: `https://fast.wistia.net/embed/iframe/${parts[1]}`, provider: "wistia" };
  }
  if (hostIs(host, "loom.com") && (parts[0] === "share" || parts[0] === "embed") && parts[1]) {
    return { src: `https://www.loom.com/embed/${parts[1]}`, provider: "loom" };
  }
  if (host === "dai.ly" && parts[0]) return { src: `https://www.dailymotion.com/embed/video/${parts[0]}`, provider: "dailymotion" };
  if (hostIs(host, "dailymotion.com")) {
    const id = parts[0] === "video" ? parts[1] : parts[0] === "embed" && parts[1] === "video" ? parts[2] : null;
    if (id) return { src: `https://www.dailymotion.com/embed/video/${id.split("_")[0]}`, provider: "dailymotion" };
    return host === "geo.dailymotion.com" && url.searchParams.get("video") ? { src: url.href, provider: "dailymotion" } : null;
  }
  if (host === "drive.google.com" && parts[0] === "file" && parts[1] === "d" && parts[2]) {
    return { src: `https://drive.google.com/file/d/${parts[2]}/preview`, provider: "drive" };
  }
  if (hostIs(host, "streamable.com") && parts[0]) {
    const id = parts[0] === "e" || parts[0] === "o" ? parts[1] : parts[0];
    return id ? { src: `https://streamable.com/e/${id}`, provider: "streamable" } : null;
  }
  return null;
}

/** How to play a stored video address; null when there is none or it is not one the app can play. */
export function videoEmbedOf(address: string | null | undefined): VideoEmbed | null {
  if (!address) return null;
  const youtube = youtubeVideoId(address);
  if (youtube) return { kind: "youtube", id: youtube };
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (VIDEO_FILE.test(url.pathname)) return { kind: "file", src: url.href };
  if (url.protocol !== "https:") return null;
  const frame = framePlayer(url);
  return frame ? { kind: "frame", ...frame } : null;
}

export type VideoInputResult = { ok: true; url: string | null } | { ok: false };

/**
 * What to store for a video typed or pasted by an admin or a coach: nothing for an empty field, a YouTube video as its
 * embed address, a file as is, a known host as its player address. Anything else is refused.
 */
export function normalizeVideoInput(input: string): VideoInputResult {
  const address = videoAddressOf(input);
  if (!address) return { ok: true, url: null };
  const embed = videoEmbedOf(address.startsWith("//") ? `https:${address}` : address);
  if (!embed) return { ok: false };
  // The site and the store apps are served over https: an http video file would be blocked there
  if (embed.kind === "file" && !embed.src.startsWith("https:")) return { ok: false };
  if (embed.kind === "youtube") return { ok: true, url: `https://www.youtube.com/embed/${embed.id}` };
  return { ok: true, url: embed.src };
}
