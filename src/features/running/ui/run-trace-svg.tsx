"use client";

import { useMemo } from "react";
import { useI18n } from "locales/client";

import { projectTrace, segmentPath } from "./trace-projection";

import { cn } from "@/shared/lib/utils";

const VIEW_W = 320;
const VIEW_H = 200;

export interface RunTraceSvgProps {
  points: ReadonlyArray<{ lat: number; lon: number; segment: number }>;
  className?: string;
  hideEnds?: boolean;
}

/**
 * The run trace drawn without map tiles: the fallback of RunMap (no network, tile or library failure) and a light
 * preview. One path per segment, never joined; start and finish dots unless `hideEnds`.
 */
export function RunTraceSvg({ points, className, hideEnds = false }: RunTraceSvgProps) {
  const t = useI18n();
  const trace = useMemo(() => projectTrace(points, VIEW_W, VIEW_H, 14), [points]);

  return (
    <div
      className={cn(
        "relative flex h-64 w-full items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900",
        className,
      )}
    >
      {trace.segments.length === 0 ? (
        <p className="px-4 text-center text-sm text-slate-500 dark:text-slate-400">{t("running.map.no_trace")}</p>
      ) : (
        <svg aria-label={t("running.map.trace_label")} className="h-full w-full" preserveAspectRatio="xMidYMid meet" role="img" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}>
          <defs>
            <pattern height="20" id="run-trace-grid" patternUnits="userSpaceOnUse" width="20">
              <path className="stroke-slate-200 dark:stroke-slate-800" d="M 20 0 L 0 0 0 20" fill="none" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect fill="url(#run-trace-grid)" height={VIEW_H} width={VIEW_W} />
          {trace.segments.map((segment, index) =>
            segment.length === 1 ? (
              <circle className="fill-amber-500" cx={segment[0].x} cy={segment[0].y} key={index} r="2.5" />
            ) : (
              <g key={index}>
                <path
                  className="stroke-amber-900/40 dark:stroke-black/60"
                  d={segmentPath(segment)}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="6"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  className="stroke-amber-500"
                  d={segmentPath(segment)}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="3.5"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            ),
          )}
          {!hideEnds && trace.start && (
            <circle className="fill-emerald-500 stroke-white dark:stroke-slate-900" cx={trace.start.x} cy={trace.start.y} r="5" strokeWidth="2" />
          )}
          {!hideEnds && trace.end && trace.segments.flat().length > 1 && (
            <circle className="fill-rose-500 stroke-white dark:stroke-slate-900" cx={trace.end.x} cy={trace.end.y} r="5" strokeWidth="2" />
          )}
        </svg>
      )}
    </div>
  );
}
