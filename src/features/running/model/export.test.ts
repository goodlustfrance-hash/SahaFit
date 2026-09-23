import { describe, expect, it } from "vitest";

import { replay } from "./track-engine";
import { createRunLog, T0 as TRACK_T0, testRunConfig } from "./test-utils/synthetic-track";
import { CSV_LAP_COLUMNS, CSV_SUMMARY_FIELDS, csvField, escapeXml, isLapDistanceKnown, knownMovingMs, toCsv, toGpx } from "./export";

import type { FixStatus, Lap, RawFix, RunSummary } from "./types";
import type { CsvLabels } from "./export";

const T0 = Date.UTC(2026, 8, 23, 7, 0, 0);

const fix = (seq: number, seconds: number, lat: number, lon: number, patch: Partial<RawFix> = {}): RawFix & { seq: number } => ({
  seq,
  timestamp: T0 + seconds * 1000,
  receivedAt: T0 + seconds * 1000 + 200,
  lat,
  lon,
  accuracy: 5,
  altitude: null,
  altitudeAccuracy: null,
  speed: 3,
  heading: null,
  ...patch,
});

describe("toGpx", () => {
  // Segment 0: seq 2-4, a jump at seq 5 (rejected), pause (seq 6 paused), segment 1: seq 7-8, gap, segment 2: seq 10
  const fixes = [
    fix(2, 1, 48.85, 2.29, { altitude: 35.2 }),
    fix(3, 2, 48.85003, 2.29002, { altitude: 35.4 }),
    fix(4, 3, 48.85006, 2.29004),
    fix(5, 4, 48.86, 2.3),
    fix(6, 20, 48.8501, 2.2901),
    fix(7, 40, 48.8502, 2.2902),
    fix(8, 41, 48.85023, 2.29022),
    fix(10, 90, 48.851, 2.291, { timestamp: T0 + 3_600_000, receivedAt: T0 + 90_000 }),
  ];
  const statuses: Array<[number, FixStatus]> = [
    [2, "accepted"],
    [3, "accepted"],
    [4, "accepted"],
    [5, "jump"],
    [6, "paused"],
    [7, "accepted"],
    [8, "accepted"],
    [10, "accepted"],
  ];
  const segments: Array<[number, number]> = [
    [2, 0],
    [3, 0],
    [4, 0],
    [7, 1],
    [8, 1],
    [10, 2],
  ];

  it("writes one trkseg per segment with the accepted fixes only, never joined", () => {
    // Order of the fixes in the input does not matter
    const gpx = toGpx({ title: "Sortie", startedAt: T0, fixes: [...fixes].reverse(), statuses, segments });
    const trksegs = gpx.split("<trkseg>").slice(1);
    expect(trksegs).toHaveLength(3);
    expect(trksegs.map((segment) => (segment.match(/<trkpt /g) ?? []).length)).toEqual([3, 2, 1]);
    expect(gpx).not.toContain("48.86");
    expect(gpx).not.toContain("48.8501\"");
    // Raw coordinates, in seq order inside a segment
    expect(trksegs[0].indexOf("lat=\"48.85\" lon=\"2.29\"")).toBeLessThan(trksegs[0].indexOf("lat=\"48.85006\""));
  });

  it("writes elevation only when present and ISO times normalized like the engine", () => {
    const gpx = toGpx({ title: null, startedAt: T0, fixes, statuses, segments });
    expect((gpx.match(/<ele>/g) ?? []).length).toBe(2);
    expect(gpx).toContain("<ele>35.2</ele>");
    expect(gpx).toContain(`<time>${new Date(T0 + 1000).toISOString()}</time>`);
    // A device time one hour in the future of its reception is replaced by the reception time
    expect(gpx).toContain(`<time>${new Date(T0 + 90_000).toISOString()}</time>`);
    expect(gpx).not.toContain(new Date(T0 + 3_600_000).toISOString());
  });

  it("writes the engine time of every point: a device clock 18 s behind never puts a point before the start", () => {
    // GPS time vs system time: every device timestamp is 18 s behind its reception
    const behind = Array.from({ length: 30 }, (_, i) => fix(i + 1, i, 48.85 + i * 0.00003, 2.29, { timestamp: T0 + i * 1000 - 18_000 }));
    const accepted = behind.map((point) => [point.seq, "accepted"] as [number, FixStatus]);
    const oneSegment = behind.map((point) => [point.seq, 0] as [number, number]);
    const times = (gpx: string) => [...gpx.matchAll(/<trkpt[^>]*>[\s\S]*?<time>([^<]+)<\/time>/g)].map((match) => Date.parse(match[1]));
    const recomputed = times(toGpx({ title: null, startedAt: T0, fixes: behind, statuses: accepted, segments: oneSegment }));
    expect(recomputed).toHaveLength(30);
    expect(Math.min(...recomputed)).toBeGreaterThanOrEqual(T0);
    // Engine times given by the caller (TrackPoint.t) are written as they are, never going backwards
    const engineTimes = behind.map((point, i) => [point.seq, T0 + 200 + i * 1000] as [number, number]);
    const given = times(toGpx({ title: null, startedAt: T0, fixes: behind, statuses: accepted, segments: oneSegment, times: engineTimes }));
    expect(given).toEqual(engineTimes.map(([, t]) => t));
  });

  it("is a GPX 1.1 document created by SahaFit with an escaped title", () => {
    const gpx = toGpx({ title: " 10 km <tempo> & \"côtes\" l'été\u0001 ", startedAt: T0, fixes, statuses, segments });
    expect(gpx.startsWith("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<gpx version=\"1.1\" creator=\"SahaFit\"")).toBe(true);
    expect(gpx).toContain("xmlns=\"http://www.topografix.com/GPX/1/1\"");
    const name = "<name>10 km &lt;tempo&gt; &amp; &quot;côtes&quot; l&apos;été</name>";
    expect(gpx).toContain(`<metadata>\n    ${name}\n    <time>${new Date(T0).toISOString()}</time>`);
    expect(gpx).toContain(`<trk>\n    ${name}\n    <type>running</type>`);
    // Balanced elements
    for (const tag of ["gpx", "trk", "trkseg", "trkpt", "metadata"]) {
      expect((gpx.match(new RegExp(`<${tag}[ >]`, "g")) ?? []).length).toBe((gpx.match(new RegExp(`</${tag}>`, "g")) ?? []).length);
    }
  });

  it("accepts a Map of statuses and writes an empty track without accepted fixes", () => {
    const gpx = toGpx({ title: "", startedAt: null, fixes, statuses: new Map<number, FixStatus>([[2, "paused"]]), segments });
    expect(gpx).not.toContain("<trkseg>");
    expect(gpx).not.toContain("<metadata>");
    expect(gpx).not.toContain("<name>");
    expect(gpx).toContain("<trk>");
  });

  it("never writes an exponent or an invalid coordinate", () => {
    const tiny = [fix(1, 1, 0.0000005, 0.0000001), fix(2, 2, Number.NaN, 2)];
    const gpx = toGpx({ title: null, startedAt: null, fixes: tiny, statuses: [[1, "accepted"], [2, "accepted"]], segments: [[1, 0], [2, 0]] });
    expect(gpx).toContain("lat=\"0.0000005\" lon=\"0.0000001\"");
    expect(gpx).not.toMatch(/e-/);
    expect(gpx).not.toContain("NaN");
  });

  it("escapes XML and drops characters XML cannot carry", () => {
    expect(escapeXml("a<b>&\"'")).toBe("a&lt;b&gt;&amp;&quot;&apos;");
    expect(escapeXml("x\u0000\u0008y\uFFFEz\uD800")).toBe("xyz");
    expect(escapeXml("tab\tnew\nline 🏃")).toBe("tab\tnew\nline 🏃");
  });
});

describe("toCsv", () => {
  const labelsSummary = Object.fromEntries(CSV_SUMMARY_FIELDS.map((field) => [field, `L:${field}`])) as CsvLabels["summary"];
  const labels: CsvLabels = {
    field: "Donnée",
    value: "Valeur",
    summary: { ...labelsSummary, distanceM: "Distance (m)", avgPaceSecPerKm: "Allure moyenne, s/km" },
    laps: { number: "Tour", kind: "Type", startActiveS: "Début (s)", durationS: "Durée (s)", distanceM: "Distance (m)", paceSecPerKm: "Allure, s/km", complete: "Complet" },
  };

  const summary = {
    algorithmVersion: "run-engine-1",
    status: "finished",
    pauseKind: null,
    startedAt: T0,
    endedAt: T0 + 1_860_000,
    elapsedMs: 1_860_000,
    activeMs: 1_800_000,
    pausedMs: 60_000,
    observedMs: 1_795_500,
    movingMs: 1_780_000,
    unobservedMs: 4_500,
    distanceM: 6_000.123456,
    distanceSource: "gps",
    avgSpeedMps: 6_000.123456 / 1_795.5,
    avgPaceSecPerKm: 1_795.5 / 6.000123456,
    currentPaceSecPerKm: null,
    laps: [],
    segments: [],
    gaps: [],
    quality: { acceptedFixes: 1790, rejected: {}, medianAccuracyM: 4, gapCount: 1, unobservedMs: 4_500, coverage: 0.9975, clockAdjustments: 0, hiddenCount: 0, flags: ["partial"] },
    calories: { status: "partial", activeKcal: 412.345, reason: null, weightKg: 70, model: "compendium-2011-met-v1" },
    steps: { source: "motion", status: "estimated", count: 5_210, cadenceSpm: 173.66, coverage: 0.98 },
    elevation: { status: "unavailable", gainM: null, lossM: null },
  } as RunSummary;

  const laps: Lap[] = [
    { index: 0, kind: "auto", startActiveMs: 0, endActiveMs: 300_000, durationMs: 300_000, distanceM: 1000, paceSecPerKm: 300, complete: true },
    { index: 1, kind: "final", startActiveMs: 300_000, endActiveMs: 1_800_000, durationMs: 1_500_000, distanceM: 5000.123456, paceSecPerKm: 299.9926, complete: false },
  ];

  const csv = toCsv(summary, laps, { title: "Sortie \"longue\", 6 km\nbords du Rhône", mode: "free", labels });
  const lines = csv.slice(1).split("\r\n");

  it("starts with a UTF-8 BOM and uses CRLF line breaks", () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.endsWith("\r\n")).toBe(true);
    expect(csv.replace(/\r\n/g, "")).not.toMatch(/\r(?!\n)/);
  });

  it("writes the summary section with localized labels and machine readable values", () => {
    expect(lines[0]).toBe("Donnée,Valeur");
    // Quoted title: comma, doubled quotes and the line break typed by the runner, kept as is inside the quotes
    expect(lines[1]).toBe("L:title,\"Sortie \"\"longue\"\", 6 km\nbords du Rhône\"");
    expect(csv).toContain("\r\nL:mode,free\r\n");
    expect(csv).toContain(`\r\nL:startedAt,${new Date(T0).toISOString()}\r\n`);
    expect(csv).toContain("\r\nL:elapsedS,1860\r\n");
    expect(csv).toContain("\r\nL:observedS,1795.5\r\n");
    expect(csv).toContain("\r\nDistance (m),6000.12\r\n");
    expect(csv).toContain("\r\n\"Allure moyenne, s/km\",299.24\r\n");
    expect(csv).toContain("\r\nL:avgSpeedKmh,12.03\r\n");
    expect(csv).toContain("\r\nL:activeKcal,412.3\r\n");
    expect(csv).toContain("\r\nL:calorieModel,compendium-2011-met-v1\r\n");
    expect(csv).toContain("\r\nL:steps,5210\r\n");
    expect(csv).toContain("\r\nL:cadenceSpm,173.7\r\n");
    expect(csv).toContain("\r\nL:coverage,0.9975\r\n");
    // Unavailable values stay empty, never "null" or "NaN"
    expect(csv).toContain("\r\nL:elevationGainM,\r\n");
    expect(csv).not.toMatch(/null|NaN|undefined|Infinity/);
    // The body weight is not exported
    expect(csv).not.toMatch(/weight|\b70\b/i);
  });

  it("writes the laps table after an empty line", () => {
    const blank = lines.indexOf("");
    expect(blank).toBeGreaterThan(0);
    expect(lines[blank + 1]).toBe("Tour,Type,Début (s),Durée (s),Distance (m),\"Allure, s/km\",Complet");
    expect(lines[blank + 2]).toBe("1,auto,0,300,1000,300,true");
    expect(lines[blank + 3]).toBe("2,final,300,1500,5000.12,299.99,false");
    expect(lines).toHaveLength(blank + 5);
    expect(lines[lines.length - 1]).toBe("");
    // Every summary field has its row
    expect(blank).toBe(1 + CSV_SUMMARY_FIELDS.length);
    expect(CSV_LAP_COLUMNS).toHaveLength(7);
  });

  it("uses a dot decimal whatever the locale of the labels", () => {
    expect(csv).not.toMatch(/\d,\d{1,3}\r\n/);
  });
});

describe("toCsv: values nobody measured", () => {
  const keyLabels = <T extends string>(keys: readonly T[]) =>
    Object.fromEntries(keys.map((key) => [key, key as string])) as Record<T, string>;
  const labels: CsvLabels = { field: "f", value: "v", summary: keyLabels(CSV_SUMMARY_FIELDS), laps: keyLabels(CSV_LAP_COLUMNS) };
  const rowsOf = (csv: string) => csv.slice(1).split("\r\n");

  it("leaves the moving time empty for a GPS run without any usable position", () => {
    const log = createRunLog(0);
    log.event("start", TRACK_T0);
    log.event("finish", TRACK_T0 + 20 * 60_000);
    const { summary } = replay(log.records, testRunConfig({ mode: "free" }));
    expect(summary.movingMs).toBe(0);
    expect(knownMovingMs(summary)).toBeNull();
    const rows = rowsOf(toCsv(summary, summary.laps, { title: null, mode: "free", labels }));
    expect(rows).toContain("movingS,");
    expect(rows).toContain("activeS,1200");
  });

  it("leaves the distance and pace of treadmill laps empty, except the single lap of the whole run", () => {
    const log = createRunLog(0);
    log.event("start", TRACK_T0);
    log.event("lap", TRACK_T0 + 10 * 60_000);
    log.event("finish", TRACK_T0 + 25 * 60_000);
    const config = testRunConfig({ mode: "treadmill" });
    const { summary } = replay(log.records, config, { manualDistanceM: 5_000 });
    expect(summary.laps.map((lap) => lap.distanceM)).toEqual([0, 0]);
    const rows = rowsOf(toCsv(summary, summary.laps, { title: null, mode: "treadmill", labels }));
    const lapRows = rows.slice(rows.indexOf("") + 2, -1);
    expect(lapRows).toEqual(["1,manual,0,600,,,true", "2,final,600,900,,,false"]);

    const whole = createRunLog(0);
    whole.event("start", TRACK_T0);
    whole.event("finish", TRACK_T0 + 25 * 60_000);
    const single = replay(whole.records, config, { manualDistanceM: 5_000 }).summary;
    const singleRows = rowsOf(toCsv(single, single.laps, { title: null, mode: "treadmill", labels }));
    expect(singleRows[singleRows.length - 2]).toBe("1,final,0,1500,5000,300,false");
    // Without a typed distance, not even the whole run has one
    const none = replay(whole.records, config).summary;
    expect(isLapDistanceKnown(none.laps[0], none.laps, { mode: "treadmill", distanceSource: none.distanceSource })).toBe(false);
  });

  it("keeps the lap distances of a GPS run", () => {
    const lap: Lap = { index: 0, kind: "auto", startActiveMs: 0, endActiveMs: 300_000, durationMs: 300_000, distanceM: 1000, paceSecPerKm: 300, complete: true };
    expect(isLapDistanceKnown(lap, [lap, lap], { mode: "free", distanceSource: "gps" })).toBe(true);
    expect(isLapDistanceKnown(lap, [lap], { mode: "free", distanceSource: "none" })).toBe(false);
  });
});

describe("csvField", () => {
  it("quotes per RFC 4180 only when needed", () => {
    expect(csvField("plain")).toBe("plain");
    expect(csvField("a,b")).toBe("\"a,b\"");
    expect(csvField("say \"hi\"")).toBe("\"say \"\"hi\"\"\"");
    expect(csvField("two\nlines")).toBe("\"two\nlines\"");
    expect(csvField("")).toBe("");
  });

  it("neutralizes text that a spreadsheet would run as a formula", () => {
    expect(csvField("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvField("+33 6")).toBe("'+33 6");
    expect(csvField("-5 km")).toBe("'-5 km");
    expect(csvField("@home")).toBe("'@home");
  });
});
