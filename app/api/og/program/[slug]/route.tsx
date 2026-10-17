import { ImageResponse } from "next/og";

import type { Locale } from "locales/types";

import { SiteConfig } from "@/shared/config/site-config";
import { getProgramTitle } from "@/features/programs/lib/translations-mapper";
import { isSahaFitImage, isSitePath } from "@/features/programs/lib/sahafit-image";
import { getProgramBySlug } from "@/features/programs/actions/get-program-by-slug.action";

export const runtime = "nodejs";

/** The images must be reachable by the crawlers that fetch this preview (as in the e-mails). */
const publicUrl = (process.env.NEXT_PUBLIC_APP_URL || SiteConfig.prodUrl).replace(/\/$/, "");
/** The built-in font has Latin letters only: titles in those languages are shown in English. */
const NON_LATIN = new Set(["ru", "zh-CN", "ar"]);

/** Picture formats the preview renderer (next/og) can draw */
const DRAWABLE = ["image/png", "image/jpeg", "image/gif"];
/** A slow host is not waited for: the preview is drawn without its picture */
const FETCH_TIMEOUT_MS = 3000;

/**
 * An image as a data URL (fetched here, so a missing one leaves a gap instead of failing the preview). next/og cannot
 * draw WebP or AVIF (the Pilates covers, pictures uploaded in those formats): they are turned into PNG first. Only
 * SahaFit's own pictures are fetched (sahafit-image.ts): the address comes from the program's owner, and anything else
 * would make this public route call any server for them, the ones of its own network included.
 */
async function imageData(source: string | null | undefined): Promise<string | null> {
  if (!source) return null;
  try {
    // A coach logo is stored as a data URL; anything else is fetched, when SahaFit hosts it
    const inline = source.match(/^data:(image\/[\w+.-]+);base64,(.*)$/);
    let type: string;
    let bytes: Buffer;
    if (inline) {
      type = inline[1];
      bytes = Buffer.from(inline[2], "base64");
    } else {
      if (!isSahaFitImage(source)) return null;
      const address = isSitePath(source) ? `${publicUrl}${source}` : source;
      const response = await fetch(address, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      type = (response.headers.get("content-type") ?? "").split(";")[0].trim();
      if (!response.ok || !type.startsWith("image/")) return null;
      bytes = Buffer.from(await response.arrayBuffer());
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

  const coach = program.coaches[0] ?? null;
  const coachIsLogo = Boolean(coach?.image.startsWith("data:"));
  const [logo, coachImage, cover] = await Promise.all([
    imageData("/sahafit-logo-splash.png"),
    imageData(coach?.image),
    imageData(program.image),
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
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
  );
}
