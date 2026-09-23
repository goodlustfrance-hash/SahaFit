/**
 * Renders the share image of a run on a canvas: the privacy-trimmed route (see share-trace.ts) on a plain background
 * (no map tiles: no place names, no third-party request) and the main numbers. Browser only.
 */
import { fitTrace } from "./share-trace";

import type { TraceLatLon } from "./share-trace";

export interface ShareImageText {
  title: string;
  subtitle: string;
  /** Up to three big figures, e.g. distance, time, pace. */
  figures: Array<{ value: string; label: string }>;
  footer: string;
  rtl: boolean;
}

const WIDTH = 1080;
const HEIGHT = 1350;
const PAD = 72;
const TRACE_TOP = 300;
const TRACE_BOTTOM = HEIGHT - 330;
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

function drawBackground(ctx: CanvasRenderingContext2D) {
  const background = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  background.addColorStop(0, "#18181b");
  background.addColorStop(1, "#292524");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const band = ctx.createLinearGradient(0, 0, WIDTH, 0);
  band.addColorStop(0, "#b45309");
  band.addColorStop(0.5, "#f59e0b");
  band.addColorStop(1, "#fbbf24");
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, WIDTH, 14);
}

function drawTrace(ctx: CanvasRenderingContext2D, polylines: readonly TraceLatLon[][]) {
  const pixels = fitTrace(polylines, { width: WIDTH, height: TRACE_BOTTOM - TRACE_TOP, padding: PAD });
  if (!pixels) return;
  ctx.save();
  ctx.translate(0, TRACE_TOP);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [width, color] of [
    [22, "rgba(245, 158, 11, 0.18)"],
    [10, "#f59e0b"],
    [4, "#fde68a"],
  ] as const) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    for (const line of pixels) {
      ctx.beginPath();
      line.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Shortens `text` with an ellipsis until it fits in `maxWidth`. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut}…`;
}

function drawText(ctx: CanvasRenderingContext2D, text: ShareImageText) {
  const startX = text.rtl ? WIDTH - PAD : PAD;
  ctx.direction = text.rtl ? "rtl" : "ltr";
  ctx.textAlign = text.rtl ? "right" : "left";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 64px ${FONT}`;
  ctx.fillText(fit(ctx, text.title, WIDTH - 2 * PAD), startX, 140);
  ctx.fillStyle = "#fcd34d";
  ctx.font = `600 36px ${FONT}`;
  ctx.fillText(fit(ctx, text.subtitle, WIDTH - 2 * PAD), startX, 200);

  const columns = text.figures.slice(0, 3);
  const columnWidth = (WIDTH - 2 * PAD) / Math.max(columns.length, 1);
  columns.forEach((figure, index) => {
    const x = text.rtl ? WIDTH - PAD - index * columnWidth : PAD + index * columnWidth;
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 76px ${FONT}`;
    // Numbers are always laid out left to right
    ctx.direction = "ltr";
    ctx.textAlign = text.rtl ? "right" : "left";
    ctx.fillText(fit(ctx, figure.value, columnWidth - 16), x, HEIGHT - 190);
    ctx.direction = text.rtl ? "rtl" : "ltr";
    ctx.fillStyle = "#a8a29e";
    ctx.font = `600 30px ${FONT}`;
    ctx.fillText(fit(ctx, figure.label, columnWidth - 16), x, HEIGHT - 140);
  });

  ctx.fillStyle = "#f59e0b";
  ctx.font = `800 32px ${FONT}`;
  ctx.fillText(text.footer, startX, HEIGHT - 60);
}

/** PNG of the trimmed route and the numbers; null when the browser cannot draw it. */
export async function renderShareImage(polylines: readonly TraceLatLon[][], text: ShareImageText): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  drawBackground(ctx);
  drawTrace(ctx, polylines);
  drawText(ctx, text);
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), "image/png");
    } catch {
      resolve(null);
    }
  });
}
