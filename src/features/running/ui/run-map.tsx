"use client";

import "leaflet/dist/leaflet.css";

import { useEffect, useMemo, useRef, useState } from "react";
import { LocateFixed, Maximize2, X } from "lucide-react";
import { useI18n } from "locales/client";

import { RunTraceSvg } from "./run-trace-svg";

import type * as Leaflet from "leaflet";

import { cn } from "@/shared/lib/utils";

/**
 * Run map (Leaflet, OpenStreetMap tiles by default).
 *
 * - Leaflet touches `window` when it is evaluated, so it is loaded with a dynamic import inside an effect: never at
 *   module level and never during server rendering. Only its stylesheet is imported statically.
 * - Tiles come from NEXT_PUBLIC_MAP_TILE_URL (OpenStreetMap standard by default, with its attribution). Nothing is
 *   prefetched or stored for offline use (OSM tile usage policy).
 * - One polyline per segment: segments are never joined, nothing was observed between them.
 * - When the library or the tiles fail, the trace is drawn without a background (RunTraceSvg). Recording never depends
 *   on the map.
 * - Automatic following stops as soon as the runner drags the map; "Recentrer" brings it back.
 * - The tiles keep their light colours in the dark theme too: the streets and names stay readable.
 * - A tap on the map (or its button) opens it full screen, where it can always be moved and zoomed; the close button
 *   or Escape brings it back. The same map is kept (no second tile download): only its box changes.
 */

const DEFAULT_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const DEFAULT_ATTRIBUTION = "&copy; <a href=\"https://www.openstreetmap.org/copyright\" rel=\"noopener noreferrer\" target=\"_blank\">OpenStreetMap</a> contributors";
const LEAFLET_PREFIX = "<a href=\"https://leafletjs.com\" rel=\"noopener noreferrer\" target=\"_blank\">Leaflet</a>";
const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || DEFAULT_TILE_URL;
const TILE_ATTRIBUTION = process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || DEFAULT_ATTRIBUTION;

/** Tiles are considered unavailable after this many errors without a single tile loaded... */
const TILE_ERRORS_BEFORE_FALLBACK = 3;
/** ...or when requested tiles have not loaded after this delay. */
const TILE_TIMEOUT_MS = 15_000;
const FOLLOW_ZOOM = 16;

const BRAND = "#f59e0b";
const BRAND_DARK = "#78350f";

type LeafletModule = typeof Leaflet;

export interface RunMapProps {
  points: ReadonlyArray<{ lat: number; lon: number; segment: number }>;
  current?: { lat: number; lon: number; accuracy: number | null } | null;
  lapMarkers?: ReadonlyArray<{ lat: number; lon: number; label: string }>;
  follow?: boolean;
  interactive?: boolean;
  hideEnds?: boolean;
  className?: string;
}

interface MapLayers {
  track: Leaflet.LayerGroup;
  ends: Leaflet.LayerGroup;
  laps: Leaflet.LayerGroup;
  current: Leaflet.LayerGroup;
  lines: Array<{ outline: Leaflet.Polyline; main: Leaflet.Polyline }>;
}

type MapState = "loading" | "ready" | "failed";

const isLatLon = (p: { lat: number; lon: number }) =>
  Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && !(p.lat === 0 && p.lon === 0);

/** Groups consecutive points of the same segment. */
function splitSegments(points: RunMapProps["points"]): Array<Array<[number, number]>> {
  const segments: Array<Array<[number, number]>> = [];
  let currentSegment: number | null = null;
  for (const point of points) {
    if (!isLatLon(point)) continue;
    if (currentSegment === null || point.segment !== currentSegment) {
      segments.push([]);
      currentSegment = point.segment;
    }
    segments[segments.length - 1].push([point.lat, point.lon]);
  }
  return segments;
}

function labelIcon(L: LeafletModule, label: string): Leaflet.DivIcon {
  const element = document.createElement("span");
  element.className =
    "flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-white bg-slate-900 px-1 text-[10px] font-bold leading-none text-amber-300 shadow";
  // textContent: the label is never interpreted as HTML
  element.textContent = label;
  return L.divIcon({ className: "", html: element, iconAnchor: [12, 12], iconSize: [24, 24] });
}

export function RunMap({ points, current = null, lapMarkers, follow = false, interactive = true, hideEnds = false, className }: RunMapProps) {
  const t = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<LeafletModule | null>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const layersRef = useRef<MapLayers | null>(null);
  const userMovedRef = useRef(false);
  const fittedRef = useRef(false);
  const [state, setState] = useState<MapState>("loading");
  const [tilesFailed, setTilesFailed] = useState(false);
  const [userMoved, setUserMoved] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const expandedRef = useRef(false);
  const zoomControlRef = useRef<Leaflet.Control.Zoom | null>(null);
  const expandButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const segments = useMemo(() => splitSegments(points), [points]);
  const validCurrent = current && isLatLon(current) ? current : null;

  // Create the map once (client only)
  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    let tileTimer: ReturnType<typeof setTimeout> | null = null;

    (async () => {
      let L: LeafletModule;
      try {
        const mod = (await import("leaflet")) as unknown as LeafletModule & { default?: LeafletModule };
        L = mod.default ?? mod;
      } catch {
        if (!cancelled) setState("failed");
        return;
      }
      const container = containerRef.current;
      if (cancelled || !container) return;

      try {
        const map = L.map(container, {
          attributionControl: false,
          boxZoom: false,
          doubleClickZoom: interactive,
          dragging: interactive,
          keyboard: interactive,
          scrollWheelZoom: false,
          touchZoom: interactive,
          zoomControl: false,
        });
        L.control.attribution({ prefix: LEAFLET_PREFIX }).addTo(map);
        // Bottom right: the top corners hold the full-screen and "Recentrer" buttons
        zoomControlRef.current = L.control.zoom({ position: "bottomright" });
        if (interactive) zoomControlRef.current.addTo(map);

        let tileErrors = 0;
        let tileLoads = 0;
        let tileRequests = 0;
        const tiles = L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 });
        tiles.on("tileloadstart", () => {
          tileRequests++;
          if (tileTimer === null) {
            tileTimer = setTimeout(() => {
              if (!cancelled && tileLoads === 0 && tileRequests > 0) setTilesFailed(true);
            }, TILE_TIMEOUT_MS);
          }
        });
        tiles.on("tileload", () => {
          tileLoads++;
        });
        tiles.on("tileerror", () => {
          tileErrors++;
          if (!cancelled && tileLoads === 0 && tileErrors >= TILE_ERRORS_BEFORE_FALLBACK) setTilesFailed(true);
        });
        tiles.addTo(map);

        layersRef.current = {
          track: L.layerGroup().addTo(map),
          laps: L.layerGroup().addTo(map),
          ends: L.layerGroup().addTo(map),
          current: L.layerGroup().addTo(map),
          lines: [],
        };
        map.on("dragstart", () => {
          userMovedRef.current = true;
          setUserMoved(true);
        });
        // A tap (a click without dragging) opens the map full screen
        map.on("click", () => {
          if (!expandedRef.current) setExpanded(true);
        });
        // No view (and no tile request) until the first position or point: the data effect sets it

        if (typeof ResizeObserver !== "undefined") {
          resizeObserver = new ResizeObserver(() => map.invalidateSize());
          resizeObserver.observe(container);
        }
        leafletRef.current = L;
        mapRef.current = map;
        setState("ready");
      } catch {
        if (!cancelled) setState("failed");
      }
    })();

    return () => {
      cancelled = true;
      if (tileTimer !== null) clearTimeout(tileTimer);
      resizeObserver?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      zoomControlRef.current = null;
      layersRef.current = null;
      leafletRef.current = null;
      fittedRef.current = false;
      // A remount (fast refresh) must wait for its own map before drawing
      setState("loading");
    };
    // The map options are read once: `interactive` is not expected to change for a mounted map
  }, []);

  // Full screen: the map can always be moved and zoomed there; back in its box, it gets its own options again
  useEffect(() => {
    expandedRef.current = expanded;
    const map = mapRef.current;
    if (state !== "ready" || !map) return undefined;
    const free = expanded || interactive;
    for (const handler of [map.dragging, map.touchZoom, map.doubleClickZoom, map.keyboard]) {
      if (free) handler.enable();
      else handler.disable();
    }
    if (expanded) map.scrollWheelZoom.enable();
    else map.scrollWheelZoom.disable();
    const zoom = zoomControlRef.current;
    if (zoom) {
      if (free) zoom.addTo(map);
      else zoom.remove();
    }
    // The box changed in this render: the map measures it before the trace is fitted again
    map.invalidateSize();
    if (!expanded) return undefined;

    closeButtonRef.current?.focus({ preventScroll: true });
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      root.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [expanded, state, interactive]);

  const collapse = () => {
    setExpanded(false);
    // A map that cannot be moved in its box follows the runner again
    if (!interactive) {
      userMovedRef.current = false;
      setUserMoved(false);
    }
    // After the render: the button is back in the box
    requestAnimationFrame(() => expandButtonRef.current?.focus({ preventScroll: true }));
  };

  // Trace, markers and current position
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layers = layersRef.current;
    if (state !== "ready" || !L || !map || !layers) return;

    // Polylines are updated in place: during a run only the last segment grows
    segments.forEach((latLngs, index) => {
      const existing = layers.lines[index];
      if (existing) {
        existing.outline.setLatLngs(latLngs);
        existing.main.setLatLngs(latLngs);
      } else {
        const outline = L.polyline(latLngs, { color: BRAND_DARK, interactive: false, opacity: 0.45, weight: 9 }).addTo(layers.track);
        const main = L.polyline(latLngs, { color: BRAND, interactive: false, lineCap: "round", lineJoin: "round", weight: 5 }).addTo(layers.track);
        layers.lines.push({ outline, main });
      }
    });
    for (const extra of layers.lines.splice(segments.length)) {
      layers.track.removeLayer(extra.outline);
      layers.track.removeLayer(extra.main);
    }

    layers.ends.clearLayers();
    if (!hideEnds && segments.length > 0) {
      const first = segments[0][0];
      const lastSegment = segments[segments.length - 1];
      const last = lastSegment[lastSegment.length - 1];
      L.circleMarker(first, { color: "#ffffff", fillColor: "#10b981", fillOpacity: 1, interactive: false, radius: 7, weight: 3 }).addTo(layers.ends);
      // No finish marker while the run is live: the current position is shown instead
      if (!validCurrent && (segments.length > 1 || lastSegment.length > 1)) {
        L.circleMarker(last, { color: "#ffffff", fillColor: "#f43f5e", fillOpacity: 1, interactive: false, radius: 7, weight: 3 }).addTo(layers.ends);
      }
    }

    layers.laps.clearLayers();
    for (const marker of lapMarkers ?? []) {
      if (!isLatLon(marker)) continue;
      L.marker([marker.lat, marker.lon], { icon: labelIcon(L, marker.label), interactive: false, keyboard: false }).addTo(layers.laps);
    }

    layers.current.clearLayers();
    if (validCurrent) {
      const latLng: [number, number] = [validCurrent.lat, validCurrent.lon];
      if (validCurrent.accuracy !== null && Number.isFinite(validCurrent.accuracy) && validCurrent.accuracy > 0) {
        const radius = validCurrent.accuracy;
        L.circle(latLng, { color: BRAND, fillColor: BRAND, fillOpacity: 0.12, interactive: false, radius, weight: 1 })
          .addTo(layers.current);
      }
      L.circleMarker(latLng, { color: "#ffffff", fillColor: BRAND, fillOpacity: 1, interactive: false, radius: 8, weight: 3 }).addTo(layers.current);
    }

    if (userMovedRef.current) return;
    if (follow && validCurrent) {
      const zoom = fittedRef.current ? map.getZoom() : FOLLOW_ZOOM;
      map.setView([validCurrent.lat, validCurrent.lon], zoom, { animate: fittedRef.current });
      fittedRef.current = true;
    } else {
      const all = segments.flat();
      if (validCurrent) all.push([validCurrent.lat, validCurrent.lon]);
      if (all.length === 1) {
        map.setView(all[0], FOLLOW_ZOOM, { animate: false });
        fittedRef.current = true;
      } else if (all.length > 1) {
        map.fitBounds(L.latLngBounds(all), { animate: fittedRef.current, maxZoom: 17, padding: [24, 24] });
        fittedRef.current = true;
      }
    }
  }, [state, segments, validCurrent?.lat, validCurrent?.lon, validCurrent?.accuracy, lapMarkers, hideEnds, follow, userMoved, expanded]);

  const recenter = () => {
    userMovedRef.current = false;
    setUserMoved(false);
  };

  if (state === "failed" || tilesFailed) {
    return (
      <div className="relative">
        <RunTraceSvg className={className} hideEnds={hideEnds} points={points} />
        <p className="pointer-events-none absolute inset-x-3 bottom-2 rounded-lg bg-white/85 px-2 py-1 text-center text-[11px] text-slate-600 dark:bg-slate-950/80 dark:text-slate-300">
          {t("running.map.unavailable")}
        </p>
      </div>
    );
  }

  return (
    <div
      aria-label={t("running.map.label")}
      aria-modal={expanded || undefined}
      className={cn(
        "isolate w-full overflow-hidden",
        expanded
          ? // Above the header, the navigation and dialogs; no margin from a parent's spacing (space-y) offsets it
            "fixed inset-0 z-[1200] !m-0 h-auto rounded-none bg-slate-100"
          : cn("relative h-64 rounded-2xl border border-slate-200 dark:border-slate-700", className),
      )}
      dir="ltr"
      role={expanded ? "dialog" : "region"}
    >
      <div className="absolute inset-0 !bg-slate-100" ref={containerRef} />
      {state === "loading" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-500">
          {t("running.map.loading")}
        </div>
      )}
      {state === "ready" && segments.length === 0 && !validCurrent && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-slate-500">
          {t("running.map.waiting")}
        </div>
      )}
      {state === "ready" &&
        (expanded ? (
          <button
            aria-label={t("running.map.collapse")}
            className="absolute left-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[1000] flex h-12 w-12 items-center justify-center rounded-full bg-slate-900/90 text-white shadow-lg backdrop-blur focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            onClick={collapse}
            ref={closeButtonRef}
            title={t("running.map.collapse")}
            type="button"
          >
            <X aria-hidden className="h-6 w-6" />
          </button>
        ) : (
          <button
            aria-label={t("running.map.expand")}
            className="absolute left-3 top-3 z-[1000] flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-slate-800 shadow-lg ring-1 ring-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
            onClick={() => setExpanded(true)}
            ref={expandButtonRef}
            title={t("running.map.expand")}
            type="button"
          >
            <Maximize2 aria-hidden className="h-5 w-5" />
          </button>
        ))}
      {(interactive || expanded) && userMoved && state === "ready" && (
        <button
          className={cn(
            "absolute right-3 z-[1000] flex min-h-12 items-center gap-2 rounded-full bg-slate-900/90 px-4 text-sm font-bold text-amber-300 shadow-lg backdrop-blur",
            expanded ? "top-[max(0.75rem,env(safe-area-inset-top))]" : "top-3",
          )}
          onClick={recenter}
          type="button"
        >
          <LocateFixed aria-hidden className="h-4 w-4" />
          {t("running.map.recenter")}
        </button>
      )}
    </div>
  );
}
