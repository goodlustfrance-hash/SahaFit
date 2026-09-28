/**
 * Map tiles of the run maps (run-map.tsx) and of the share image (summary/share-image.ts): OpenStreetMap standard by
 * default, NEXT_PUBLIC_MAP_TILE_URL / NEXT_PUBLIC_MAP_ATTRIBUTION to use another provider (a Leaflet URL template).
 */
export const DEFAULT_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const DEFAULT_ATTRIBUTION =
  "&copy; <a href=\"https://www.openstreetmap.org/copyright\" rel=\"noopener noreferrer\" target=\"_blank\">OpenStreetMap</a> contributors";
export const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || DEFAULT_TILE_URL;
export const TILE_ATTRIBUTION = process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || DEFAULT_ATTRIBUTION;
/** Highest zoom of the tiles (OpenStreetMap standard: 19). */
export const TILE_MAX_ZOOM = 19;
export const TILE_SIZE = 256;

/** URL of one tile from a Leaflet template ({s} = first subdomain, {r} = no retina suffix). */
export function tileUrl(template: string, z: number, x: number, y: number): string {
  return template
    .replaceAll("{z}", String(z))
    .replaceAll("{x}", String(x))
    .replaceAll("{y}", String(y))
    .replaceAll("{s}", "a")
    .replaceAll("{r}", "");
}

/** The attribution as plain text (to draw it): tags removed, the entities used in attributions decoded. */
export function attributionText(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replaceAll("&copy;", "©")
    .replaceAll("&amp;", "&")
    .replaceAll("&nbsp;", " ")
    .replace(/\s+/g, " ")
    .trim();
}
