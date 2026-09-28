/**
 * Renders the share image of a run on a canvas: the route (trimmed around the start and the finish unless the runner
 * chose to show them, see share-trace.ts) on a real map, and the main numbers. Browser only.
 *
 * - The map is made of the same tiles as the run map (map-tiles.ts, OpenStreetMap by default, with its attribution
 *   drawn on the image), loaded with CORS so that the canvas can be exported. Without the tiles (offline, a provider
 *   without CORS, a timeout) the route is drawn on the plain dark background instead: the image never fails for them.
 * - The tiles are requested only when the runner asks for the image, a handful per image, never stored.
 */
import { fitTrace } from "./share-trace";
import { fitMapView, tilesForView, toBoxPixel } from "./share-map";
import { attributionText, TILE_ATTRIBUTION, TILE_URL, tileUrl } from "../map-tiles";

import type { TraceLatLon, TracePixel } from "./share-trace";

export interface ShareImageText {
  title: string;
  subtitle: string;
  /** Up to three big figures, e.g. distance, time, pace. */
  figures: Array<{ value: string; label: string }>;
  footer: string;
  rtl: boolean;
}

export interface ShareImageOptions {
  /** Draw the route on map tiles; on the plain background when false or when the tiles cannot be loaded. */
  map: boolean;
  /** The route is complete: a green dot at the start, a gold and black one at the finish. */
  ends: boolean;
  /** Loads one tile (default: an Image with CORS). Null when it cannot be loaded. */
  loadTile?: (url: string) => Promise<CanvasImageSource | null>;
}

const WIDTH = 1080;
const HEIGHT = 1350;
const PAD = 72;
const TRACE_TOP = 300;
const TRACE_BOTTOM = HEIGHT - 330;
/** The map panel, between the title and the figures. */
const MAP = { x: 40, y: 236, width: WIDTH - 80, height: 826, radius: 40, padding: 72 };
/** Below this share of the tiles loaded, the plain background looks better than a patchy map. */
const MIN_TILES_LOADED = 0.6;
const TILE_TIMEOUT_MS = 8_000;
const FIGURE_FONT_PX = 76;
const MIN_FIGURE_FONT_PX = 44;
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

/** The route in three strokes (halo or outline, gold, light core) and, when complete, its start and finish. */
function strokeRoute(ctx: CanvasRenderingContext2D, pixels: readonly TracePixel[][], onMap: boolean, ends: boolean) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const strokes = onMap
    ? ([
        [17, "rgba(28, 25, 23, 0.6)"],
        [10, "#f59e0b"],
        [3.5, "#fde68a"],
      ] as const)
    : ([
        [22, "rgba(245, 158, 11, 0.18)"],
        [10, "#f59e0b"],
        [4, "#fde68a"],
      ] as const);
  for (const [width, color] of strokes) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    for (const line of pixels) {
      ctx.beginPath();
      line.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    }
  }
  if (!ends) return;
  const first = pixels[0]?.[0];
  const lastLine = pixels[pixels.length - 1];
  const last = lastLine?.[lastLine.length - 1];
  const dot = (p: TracePixel, fill: string, inner: string | null) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 17, 0, 2 * Math.PI);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, 2 * Math.PI);
    ctx.fillStyle = fill;
    ctx.fill();
    if (!inner) return;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, 2 * Math.PI);
    ctx.fillStyle = inner;
    ctx.fill();
  };
  if (last) dot(last, "#1c1917", "#fbbf24");
  if (first) dot(first, "#10b981", null);
}

function drawTrace(ctx: CanvasRenderingContext2D, polylines: readonly TraceLatLon[][], ends: boolean) {
  const pixels = fitTrace(polylines, { width: WIDTH, height: TRACE_BOTTOM - TRACE_TOP, padding: PAD });
  if (!pixels) return;
  ctx.save();
  ctx.translate(0, TRACE_TOP);
  strokeRoute(ctx, pixels, false, ends);
  ctx.restore();
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

/** One tile, with CORS (a tile served without it fails here instead of tainting the canvas). */
function loadImage(url: string): Promise<CanvasImageSource | null> {
  return new Promise((resolve) => {
    const image = new Image();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const done = (value: CanvasImageSource | null) => {
      if (timer !== null) clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      resolve(value);
    };
    timer = setTimeout(() => done(null), TILE_TIMEOUT_MS);
    image.crossOrigin = "anonymous";
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = url;
  });
}

/** The map panel with the route; false (nothing drawn) when too few tiles could be loaded. */
async function drawMap(
  ctx: CanvasRenderingContext2D,
  polylines: readonly TraceLatLon[][],
  ends: boolean,
  loadTile: (url: string) => Promise<CanvasImageSource | null>,
): Promise<boolean> {
  const view = fitMapView(polylines, MAP);
  if (!view) return false;
  const tiles = tilesForView(view, MAP);
  const images = await Promise.all(tiles.map((tile) => loadTile(tileUrl(TILE_URL, tile.z, tile.x, tile.y)).catch(() => null)));
  if (tiles.length === 0 || images.filter(Boolean).length < MIN_TILES_LOADED * tiles.length) return false;

  ctx.save();
  roundedRect(ctx, MAP.x, MAP.y, MAP.width, MAP.height, MAP.radius);
  ctx.clip();
  ctx.fillStyle = "#e7e5e4";
  ctx.fillRect(MAP.x, MAP.y, MAP.width, MAP.height);
  tiles.forEach((tile, i) => {
    const image = images[i];
    // Half a pixel more on each tile hides the seams of the scaled tiles
    if (image) ctx.drawImage(image, MAP.x + tile.left, MAP.y + tile.top, tile.size + 0.5, tile.size + 0.5);
  });
  ctx.translate(MAP.x, MAP.y);
  const pixels = polylines.map((line) => line.map((point) => toBoxPixel(view, MAP, point)));
  strokeRoute(ctx, pixels, true, ends);

  // Attribution of the tiles (required by OpenStreetMap), bottom corner of the map
  const attribution = attributionText(TILE_ATTRIBUTION);
  if (attribution) {
    ctx.font = `600 22px ${FONT}`;
    ctx.direction = "ltr";
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    const width = ctx.measureText(attribution).width;
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.fillRect(MAP.width - width - 36, MAP.height - 44, width + 36, 44);
    ctx.fillStyle = "#334155";
    ctx.fillText(attribution, MAP.width - 18, MAP.height - 14);
  }
  ctx.restore();

  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(251, 191, 36, 0.7)";
  roundedRect(ctx, MAP.x, MAP.y, MAP.width, MAP.height, MAP.radius);
  ctx.stroke();
  return true;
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
  // One size for the three figures, the largest at which each fits whole in its column ("11:02 /km" was cut)
  ctx.font = `900 ${FIGURE_FONT_PX}px ${FONT}`;
  const widest = Math.max(...columns.map((figure) => ctx.measureText(figure.value).width / (columnWidth - 24)), 1);
  const figureFont = Math.max(MIN_FIGURE_FONT_PX, Math.floor(FIGURE_FONT_PX / widest));
  columns.forEach((figure, index) => {
    const x = text.rtl ? WIDTH - PAD - index * columnWidth : PAD + index * columnWidth;
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${figureFont}px ${FONT}`;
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

/** PNG of the route and the numbers; null when the browser cannot draw it. */
export async function renderShareImage(
  polylines: readonly TraceLatLon[][],
  text: ShareImageText,
  options: ShareImageOptions = { map: false, ends: false },
): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  drawBackground(ctx);
  const onMap = options.map && (await drawMap(ctx, polylines, options.ends, options.loadTile ?? loadImage));
  if (!onMap) drawTrace(ctx, polylines, options.ends);
  drawText(ctx, text);
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), "image/png");
    } catch {
      resolve(null);
    }
  });
}
