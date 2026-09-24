"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { GUARD, comboTimeline, impactFrame, timelineAt } from "../model/fighter-poses";

import type { Pose, Trail } from "../model/fighter-poses";
import type { Token } from "../model/combos";

import { cn } from "@/shared/lib/utils";

/** Lead side (left hand and leg in an orthodox stance) in blue, rear side in red: the blue and red corners of a ring. */
export const LEAD_COLOR = "#2563eb";
export const REAR_COLOR = "#dc2626";
const BOTH_COLOR = "#f59e0b";

const sideColor = (side: "lead" | "rear" | "both" | undefined) => (side === "lead" ? LEAD_COLOR : side === "rear" ? REAR_COLOR : BOTH_COLOR);

const reducedMotionQuery = () => (typeof window === "undefined" ? null : window.matchMedia("(prefers-reduced-motion: reduce)"));

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (listener) => {
      const query = reducedMotionQuery();
      query?.addEventListener("change", listener);
      return () => query?.removeEventListener("change", listener);
    },
    () => reducedMotionQuery()?.matches ?? false,
    () => false,
  );
}

const point = ([x, y]: [number, number]) => `${x.toFixed(1)},${y.toFixed(1)}`;

/** Dark edge around every body part: an arm in front of the trunk stays visible. */
const OUTLINE = "rgba(15, 23, 42, 0.6)";

function Limb({ points, width }: { points: Array<[number, number]>; width: number }) {
  const line = points.map(point).join(" ");
  return (
    <>
      <polyline fill="none" points={line} stroke={OUTLINE} strokeLinecap="round" strokeLinejoin="round" strokeWidth={width + 5} />
      <polyline fill="none" points={line} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={width} />
    </>
  );
}

function TrailMark({ trail, color }: { trail: Trail; color: string }) {
  if (trail.kind === "burst") {
    const [x, y] = trail.at;
    return (
      <g stroke={color} strokeLinecap="round" strokeWidth={3}>
        {Array.from({ length: 8 }, (_, index) => {
          const angle = (index * Math.PI) / 4;
          return (
            <line
              key={index}
              x1={x + Math.cos(angle) * 22}
              x2={x + Math.cos(angle) * 30}
              y1={y + Math.sin(angle) * 22}
              y2={y + Math.sin(angle) * 30}
            />
          );
        })}
      </g>
    );
  }
  // Without an arrow (a block), the line is solid: a shield, not a movement
  if (trail.arrow === false) return <path d={trail.d} fill="none" stroke={color} strokeLinecap="round" strokeWidth={5} />;
  return (
    <path
      d={trail.d}
      fill="none"
      markerEnd={`url(#fighter-arrow-${color.slice(1)})`}
      stroke={color}
      strokeDasharray="6 5"
      strokeLinecap="round"
      strokeWidth={3.5}
    />
  );
}

/** The fighter in one pose: body in the text colour, gloves and feet coloured by side, the moving limb drawn in front. */
function FighterDrawing({ pose, trail, side }: { pose: Pose; trail: Trail | null; side: "lead" | "rear" | "both" | undefined }) {
  const leadArm = (
    <g key="lead">
      <Limb points={[pose.leadShoulder, pose.leadElbow, pose.leadGlove]} width={10} />
      {pose.leadElbowR > 0 && <circle cx={pose.leadElbow[0]} cy={pose.leadElbow[1]} fill={LEAD_COLOR} r={pose.leadElbowR} stroke="white" strokeWidth={2} />}
      <circle cx={pose.leadGlove[0]} cy={pose.leadGlove[1]} fill={LEAD_COLOR} r={pose.leadGloveR} stroke="white" strokeWidth={2} />
    </g>
  );
  const rearArm = (
    <g key="rear">
      <Limb points={[pose.rearShoulder, pose.rearElbow, pose.rearGlove]} width={10} />
      {pose.rearElbowR > 0 && <circle cx={pose.rearElbow[0]} cy={pose.rearElbow[1]} fill={REAR_COLOR} r={pose.rearElbowR} stroke="white" strokeWidth={2} />}
      <circle cx={pose.rearGlove[0]} cy={pose.rearGlove[1]} fill={REAR_COLOR} r={pose.rearGloveR} stroke="white" strokeWidth={2} />
    </g>
  );
  // The glove (or elbow) closer to the viewer is drawn last
  const arms = pose.leadGloveR + pose.leadElbowR >= pose.rearGloveR + pose.rearElbowR ? [rearArm, leadArm] : [leadArm, rearArm];
  const [cx, floor] = [100, 206];

  return (
    <g transform={`translate(${cx} ${floor}) scale(${pose.scale}) translate(${-cx} ${-floor})`}>
      <ellipse cx={100} cy={209} fill="black" opacity={0.18} rx={46 * pose.scale} ry={5} />
      {/* Legs */}
      <Limb points={[pose.rearHip, pose.rearKnee, pose.rearFoot]} width={12} />
      <Limb points={[pose.leadHip, pose.leadKnee, pose.leadFoot]} width={12} />
      <circle cx={pose.rearFoot[0]} cy={pose.rearFoot[1]} fill={REAR_COLOR} r={pose.rearFootR} stroke="white" strokeWidth={2} />
      <circle cx={pose.leadFoot[0]} cy={pose.leadFoot[1]} fill={LEAD_COLOR} r={pose.leadFootR} stroke="white" strokeWidth={2} />
      {pose.rearKneeR > 0 && <circle cx={pose.rearKnee[0]} cy={pose.rearKnee[1]} fill={REAR_COLOR} r={pose.rearKneeR} stroke="white" strokeWidth={2} />}
      {pose.leadKneeR > 0 && <circle cx={pose.leadKnee[0]} cy={pose.leadKnee[1]} fill={LEAD_COLOR} r={pose.leadKneeR} stroke="white" strokeWidth={2} />}
      {/* Trunk, neck, head */}
      <polygon
        fill="currentColor"
        points={[pose.rearShoulder, pose.leadShoulder, pose.leadHip, pose.rearHip].map(point).join(" ")}
        stroke={OUTLINE}
        strokeLinejoin="round"
        strokeWidth={4}
      />
      <Limb points={[pose.neck, pose.head]} width={9} />
      <circle cx={pose.head[0]} cy={pose.head[1]} fill="currentColor" r={14} stroke={OUTLINE} strokeWidth={2.5} />
      {arms}
      {trail && <TrailMark color={sideColor(side)} trail={trail} />}
    </g>
  );
}

function ArrowMarkers() {
  return (
    <defs>
      {[LEAD_COLOR, REAR_COLOR, BOTH_COLOR].map((color) => (
        <marker id={`fighter-arrow-${color.slice(1)}`} key={color} markerHeight={6} markerWidth={6} orient="auto" refX={4} refY={3}>
          <path d="M0,0 L6,3 L0,6 z" fill={color} />
        </marker>
      ))}
    </defs>
  );
}

interface FighterFigureProps {
  /** The combo to play in a loop ("1-2-3"); null shows the guard, gently bouncing. */
  code: string | null;
  /** Accessible description of the picture. */
  label: string;
  className?: string;
  /** Told each time the fighter moves on to another technique of the combo (-1: back in guard between two loops). */
  onStep?(index: number): void;
}

/**
 * The fighter performing a combo in a loop, in time with its technique chips. With reduced motion the poses follow each
 * other without movement; the guard does not bounce.
 */
export function FighterFigure({ code, label, className, onStep }: FighterFigureProps) {
  const reduced = useReducedMotion();
  const steps = useMemo(() => (code ? comboTimeline(code) : null), [code]);
  const [frame, setFrame] = useState(() => ({ pose: GUARD, token: -1, trail: null as Trail | null, side: undefined as "lead" | "rear" | "both" | undefined }));
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  useEffect(() => {
    let raf = 0;
    let lastToken = Number.NaN;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      if (steps) {
        const state = timelineAt(steps, elapsed, reduced);
        setFrame(state);
        if (state.token !== lastToken) {
          lastToken = state.token;
          onStepRef.current?.(state.token);
        }
      } else {
        // Guard: a light boxer's bounce
        const bounce = reduced ? 0 : Math.sin(elapsed / 260) * 2.2;
        const pose = { ...GUARD } as Pose;
        for (const joint of ["head", "neck", "leadShoulder", "rearShoulder", "leadElbow", "rearElbow", "leadGlove", "rearGlove", "pelvis", "leadHip", "rearHip"] as const) {
          pose[joint] = [GUARD[joint][0], GUARD[joint][1] + bounce];
        }
        setFrame({ pose, token: -1, trail: null, side: undefined });
        if (reduced) return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [steps, reduced]);

  return (
    <svg aria-label={label} className={cn("overflow-visible", className)} role="img" viewBox="0 0 200 220">
      <ArrowMarkers />
      <FighterDrawing pose={frame.pose} side={frame.side} trail={frame.trail} />
    </svg>
  );
}

/** One technique at its moment of impact, still (a picture for lists). */
export function FighterStill({ token, label, className }: { token: Token; label?: string; className?: string }) {
  const frame = impactFrame(token);
  return (
    <svg
      className={cn("overflow-visible", className)}
      viewBox="0 0 200 220"
      // Without a label the picture repeats the text next to it: hidden from screen readers
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <ArrowMarkers />
      <FighterDrawing pose={frame.pose} side={frame.side} trail={frame.trail ?? null} />
    </svg>
  );
}
