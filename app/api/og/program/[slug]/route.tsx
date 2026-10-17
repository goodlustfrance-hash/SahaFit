import { ImageResponse } from "next/og";

import type { Locale } from "locales/types";

import { SiteConfig } from "@/shared/config/site-config";
import { getProgramTitle } from "@/features/programs/lib/translations-mapper";
import { isSahaFitImage } from "@/features/programs/lib/sahafit-image";
import { sahafitBlobHost } from "@/features/programs/lib/blob-store-host.server";
import { getProgramBySlug } from "@/features/programs/actions/get-program-by-slug.action";
import { MAX_UPLOAD_BYTES } from "@/features/admin/media/model/upload-rules";

export const runtime = "nodejs";

/** The images must be reachable by the crawlers that fetch this preview (as in the e-mails). */
const publicUrl = (process.env.NEXT_PUBLIC_APP_URL || SiteConfig.prodUrl).replace(/\/$/, "");
/** The built-in font has Latin letters only: titles in those languages are shown in English. */
const NON_LATIN = new Set(["ru", "zh-CN", "ar"]);

/** Picture formats the preview renderer (next/og) can draw */
const DRAWABLE = ["image/png", "image/jpeg", "image/gif"];
/** A slow host is not waited for: the preview is drawn without its picture */
const FETCH_TIMEOUT_MS = 3000;
/** Nor a picture bigger than the admin's uploads may be (counted while it arrives) */
const MAX_PICTURE_BYTES = MAX_UPLOAD_BYTES.image;
/** SahaFit's own addresses, with and without "www": the only places a redirect of the site may lead to */
const OWN_ORIGINS = new Set(
  [publicUrl, SiteConfig.prodUrl].flatMap((url) => {
    const { protocol, host } = new URL(url);
    const bare = host.replace(/^www\./, "");
    return [`${protocol}//${bare}`, `${protocol}//www.${bare}`];
  }),
);
/**
 * The covers the program generator gives a member's or coach's program (program-generator/model/save-program.ts):
 * photos of the open free-exercise-db dataset on jsDelivr. Fetched for the preview only (an owner cannot pick one), and
 * only from that folder: no other file of the CDN, no dot segment, query or encoded character.
 */
const GENERATOR_COVER = /^https:\/\/cdn\.jsdelivr\.net\/gh\/yuhonas\/free-exercise-db@main\/exercises\/[\w-]+\/\d+\.jpg$/;
/** A banned coach's program stops being previewed within a quarter of an hour (404 once the cached image expires) */
const CACHE_CONTROL = "public, max-age=600, s-maxage=600, stale-while-revalidate=300";

/**
 * A picture's answer. With "manual" (a member's or coach's program), a redirect is followed once, and only from one of
 * SahaFit's own addresses to another (www or not): never to anywhere else.
 */
async function fetchPicture(address: string, redirect: RequestRedirect): Promise<Response> {
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  const response = await fetch(address, { signal, redirect });
  const location = response.headers.get("location");
  if (redirect !== "manual" || response.status < 300 || response.status >= 400 || !location) return response;
  const target = new URL(location, address);
  if (!OWN_ORIGINS.has(new URL(address).origin) || !OWN_ORIGINS.has(target.origin)) return response;
  return fetch(target.href, { signal, redirect: "manual" });
}

/** The body, or null as soon as it passes MAX_PICTURE_BYTES (a missing or false content-length included) */
async function readPicture(response: Response): Promise<Buffer | null> {
  if (Number(response.headers.get("content-length") ?? 0) > MAX_PICTURE_BYTES || !response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks);
    size += value.byteLength;
    if (size > MAX_PICTURE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

/**
 * An image as a data URL (fetched here, so a missing one leaves a gap instead of failing the preview). next/og cannot
 * draw WebP or AVIF (the Pilates covers, pictures uploaded in those formats): they are turned into PNG first. Only the
 * addresses `fetchable` lets through are fetched.
 */
async function imageData(
  source: string | null | undefined,
  fetchable: (source: string) => boolean,
  redirect: RequestRedirect,
): Promise<string | null> {
  if (!source) return null;
  try {
    // A coach logo is stored as a data URL; anything else is fetched, when it may be
    const inline = source.match(/^data:(image\/[\w+.-]+);base64,(.*)$/);
    let type: string;
    let bytes: Buffer;
    if (inline) {
      type = inline[1];
      bytes = Buffer.from(inline[2], "base64");
    } else {
      if (!fetchable(source)) return null;
      const address = source.startsWith("/") ? `${publicUrl}${source}` : source;
      // "manual": a redirect answer is no picture, so an allowed address cannot lead the server anywhere else
      const response = await fetchPicture(address, redirect);
      type = (response.headers.get("content-type") ?? "").split(";")[0].trim();
      if (!response.ok || !type.startsWith("image/")) return null;
      const body = await readPicture(response);
      if (!body) return null;
      bytes = body;
    }
    if (DRAWABLE.includes(type)) return `data:${type};base64,${bytes.toString("base64")}`;
    if (type !== "image/webp" && type !== "image/avif") return null;
    const { default: sharp } = await import("sharp");
    return `data:image/png;base64,${(await sharp(bytes).png().toBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * Link preview of a program (WhatsApp, Messenger, X…): the SahaFit logo, the program's title, its coach with their
 * logo when they gave one, and its picture.
 */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const requested = new URL(request.url).searchParams.get("locale") ?? "fr";
  const locale = (NON_LATIN.has(requested) ? "en" : requested) as Locale;
  const program = await getProgramBySlug(slug);
  if (!program) return new Response("Not found", { status: 404 });

  // A catalogue program (no owner) is edited by the administrators only: its pictures are fetched wherever they are, as
  // before. A member's or coach's: SahaFit's own (sahafit-image.ts) and the generator's covers, nothing else. Their
  // address comes from the owner, and this public route would otherwise call any server for them, its own network's too
  const storeHost = sahafitBlobHost();
  const fetchable = (source: string) => program.ownerId === null || isSahaFitImage(source, storeHost) || GENERATOR_COVER.test(source);
  const redirect: RequestRedirect = program.ownerId === null ? "follow" : "manual";
  const coach = program.coaches[0] ?? null;
  const coachIsLogo = Boolean(coach?.image.startsWith("data:"));
  const [logo, coachImage, cover] = await Promise.all([
    imageData("/sahafit-logo-splash.png", fetchable, redirect),
    imageData(coach?.image, fetchable, redirect),
    imageData(program.image, fetchable, redirect),
  ]);
  const title = getProgramTitle(program, locale);

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "linear-gradient(135deg, #0f0f10 0%, #1c1917 55%, #451a03 100%)" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: cover ? 760 : 1200, padding: "48px 56px" }}>
          {logo ? <img alt="" height={172} src={logo} style={{ width: 200, height: 172, objectFit: "contain" }} width={200} /> : <div />}
          <div
            style={{
              display: "flex",
              color: "#ffffff",
              fontSize: title.length > 48 ? 48 : 60,
              fontWeight: 800,
              lineHeight: 1.1,
              letterSpacing: -1,
            }}
          >
            {title}
          </div>
          {coach ? (
            <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
              {coachImage && (
                <img
                  alt=""
                  height={104}
                  src={coachImage}
                  style={{
                    width: 104,
                    height: 104,
                    objectFit: coachIsLogo ? "contain" : "cover",
                    borderRadius: coachIsLogo ? 20 : 52,
                    backgroundColor: "#ffffff",
                    border: "4px solid #f59e0b",
                  }}
                  width={104}
                />
              )}
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", color: "#fbbf24", fontSize: 24, fontWeight: 700, letterSpacing: 2 }}>COACH</div>
                <div style={{ display: "flex", color: "#ffffff", fontSize: 36, fontWeight: 700 }}>{coach.name}</div>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", color: "#fbbf24", fontSize: 28, fontWeight: 700 }}>{SiteConfig.domain}</div>
          )}
        </div>
        {cover && (
          <div style={{ display: "flex", width: 440, height: "100%" }}>
            <img alt="" height={630} src={cover} style={{ width: 440, height: 630, objectFit: "cover" }} width={440} />
          </div>
        )}
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": CACHE_CONTROL } },
  );
}
