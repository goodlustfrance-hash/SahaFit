/**
 * Poses of the animated fighter that shows each called technique. The fighter faces the user (like a coach in front of
 * a mirror), in an orthodox stance: the lead side (left hand and leg) is on the right of the picture. A punch or a kick
 * that comes toward the user is drawn larger (glove or foot radius). Coordinates are in a 200 × 220 box, the floor at
 * y = 206. Pure data and math: tested with vitest, drawn by ui/fighter-figure.tsx.
 */
import { comboTokens } from "./combos";

import type { Token } from "./combos";

export const JOINTS = [
  "head",
  "neck",
  "pelvis",
  "leadShoulder",
  "rearShoulder",
  "leadElbow",
  "rearElbow",
  "leadGlove",
  "rearGlove",
  "leadHip",
  "rearHip",
  "leadKnee",
  "rearKnee",
  "leadFoot",
  "rearFoot",
] as const;
export type Joint = (typeof JOINTS)[number];

export const RADII = ["leadGloveR", "rearGloveR", "leadFootR", "rearFootR", "leadKneeR", "rearKneeR", "leadElbowR", "rearElbowR"] as const;
export type Radius = (typeof RADII)[number];

/** Joint positions ([x, y]), sizes of the gloves, feet and striking knee or elbow (0 = not drawn), and a zoom (toward the user > 1). */
export type Pose = Record<Joint, [number, number]> & Record<Radius, number> & { scale: number };

export const GUARD: Pose = {
  head: [100, 42],
  neck: [100, 60],
  pelvis: [100, 118],
  leadShoulder: [120, 66],
  rearShoulder: [80, 66],
  leadElbow: [124, 98],
  rearElbow: [76, 98],
  leadGlove: [114, 58],
  rearGlove: [88, 57],
  leadHip: [111, 122],
  rearHip: [89, 122],
  leadKnee: [124, 162],
  rearKnee: [80, 162],
  leadFoot: [130, 200],
  rearFoot: [72, 202],
  leadGloveR: 11,
  rearGloveR: 10,
  leadFootR: 6,
  rearFootR: 6,
  leadKneeR: 0,
  rearKneeR: 0,
  leadElbowR: 0,
  rearElbowR: 0,
  scale: 1,
};

/** What shows the motion at the moment of impact: a burst where it lands, or the path it followed (SVG path, with an arrow). */
export type Trail = { kind: "burst"; at: [number, number] } | { kind: "path"; d: string; arrow?: false };

export interface Keyframe {
  pose: Pose;
  /** Time to reach the pose, then time it is held (ms). */
  moveMs: number;
  holdMs: number;
  trail?: Trail;
  /** Which side's colour the trail takes. */
  side?: "lead" | "rear" | "both";
}

type Overrides = Partial<Pose>;

const UPPER: readonly Joint[] = ["head", "neck", "leadShoulder", "rearShoulder", "leadElbow", "rearElbow", "leadGlove", "rearGlove"];

/** The guard moved: the upper body by (dx, dy), the hips by half, the knees bend by a third of the drop. */
function shifted(dx: number, dy: number, overrides: Overrides = {}): Pose {
  const pose: Pose = { ...GUARD };
  for (const joint of UPPER) pose[joint] = [GUARD[joint][0] + dx, GUARD[joint][1] + dy];
  for (const joint of ["pelvis", "leadHip", "rearHip"] as const) pose[joint] = [GUARD[joint][0] + dx / 2, GUARD[joint][1] + dy];
  pose.leadKnee = [GUARD.leadKnee[0] + dy / 4, GUARD.leadKnee[1] + dy / 3];
  pose.rearKnee = [GUARD.rearKnee[0] - dy / 4, GUARD.rearKnee[1] + dy / 3];
  return { ...pose, ...overrides };
}

const pose = (overrides: Overrides): Pose => ({ ...GUARD, ...overrides });

/** Mirror of a point across the middle of the picture (lead ↔ rear side). */
const mx = ([x, y]: [number, number]): [number, number] => [200 - x, y];

const strike = (target: Pose, trail?: Trail, side?: Keyframe["side"]): Keyframe => ({ pose: target, moveMs: 150, holdMs: 260, trail, side });
const load = (target: Pose): Keyframe => ({ pose: target, moveMs: 130, holdMs: 40 });

// Punches to the head ------------------------------------------------------------------------------------------------

const JAB = strike(pose({ leadShoulder: [116, 64], leadElbow: [114, 64], leadGlove: [106, 44], leadGloveR: 18 }), { kind: "burst", at: [106, 44] }, "lead");

const CROSS = strike(
  pose({
    head: [102, 42],
    rearShoulder: [88, 64],
    leadShoulder: [122, 68],
    rearElbow: [90, 64],
    rearGlove: [97, 45],
    rearGloveR: 18,
    pelvis: [102, 118],
    rearHip: [91, 122],
    rearKnee: [84, 162],
  }),
  { kind: "burst", at: [97, 45] },
  "rear",
);

const LEAD_HOOK: Keyframe[] = [
  load(pose({ leadElbow: [136, 72], leadGlove: [140, 52], pelvis: [98, 118] })),
  strike(
    pose({ head: [98, 42], leadShoulder: [118, 64], leadElbow: [138, 58], leadGlove: [106, 50], leadGloveR: 13 }),
    { kind: "path", d: "M152 64 Q142 20 112 38" },
    "lead",
  ),
];

const REAR_HOOK: Keyframe[] = [
  load(pose({ rearElbow: mx([136, 72]), rearGlove: mx([140, 52]), pelvis: [102, 118] })),
  strike(
    pose({ head: [102, 42], rearShoulder: [82, 64], rearElbow: mx([138, 58]), rearGlove: mx([106, 50]), rearGloveR: 13 }),
    { kind: "path", d: "M48 64 Q58 20 88 38" },
    "rear",
  ),
];

const LEAD_UPPERCUT: Keyframe[] = [
  load(shifted(0, 8, { leadGlove: [124, 104], leadElbow: [130, 112] })),
  strike(pose({ leadShoulder: [118, 64], leadElbow: [114, 80], leadGlove: [106, 40], leadGloveR: 13 }), { kind: "path", d: "M122 100 L108 50" }, "lead"),
];

const REAR_UPPERCUT: Keyframe[] = [
  load(shifted(0, 8, { rearGlove: mx([124, 104]), rearElbow: mx([130, 112]) })),
  strike(pose({ rearShoulder: [82, 64], rearElbow: mx([114, 80]), rearGlove: mx([106, 40]), rearGloveR: 13 }), { kind: "path", d: "M78 100 L92 50" }, "rear"),
];

// Punches to the body: the same, knees bent (the whole upper body lower) and aimed at the stomach -------------------------

const DROP = 14;

const JAB_BODY = strike(
  shifted(0, DROP, { leadShoulder: [116, 78], leadElbow: [114, 82], leadGlove: [106, 100], leadGloveR: 17 }),
  { kind: "burst", at: [106, 100] },
  "lead",
);

const CROSS_BODY = strike(
  shifted(2, DROP, { rearShoulder: [88, 78], rearElbow: [90, 84], rearGlove: [96, 100], rearGloveR: 17 }),
  { kind: "burst", at: [96, 100] },
  "rear",
);

const LEAD_HOOK_BODY: Keyframe[] = [
  load(shifted(0, DROP, { leadElbow: [136, 102], leadGlove: [140, 110] })),
  strike(shifted(-2, DROP, { leadElbow: [136, 100], leadGlove: [106, 106], leadGloveR: 12 }), { kind: "path", d: "M146 114 Q134 88 110 100" }, "lead"),
];

const REAR_HOOK_BODY: Keyframe[] = [
  load(shifted(0, DROP, { rearElbow: mx([136, 102]), rearGlove: mx([140, 110]) })),
  strike(shifted(2, DROP, { rearElbow: mx([136, 100]), rearGlove: mx([106, 106]), rearGloveR: 12 }), { kind: "path", d: "M54 114 Q66 88 90 100" }, "rear"),
];

// Defense and footwork -----------------------------------------------------------------------------------------------

const SLIP = strike(shifted(-14, 8), { kind: "path", d: "M106 26 Q94 20 84 30" }, "both");

const ROLL: Keyframe[] = [load(shifted(0, 24)), strike(shifted(14, 6), { kind: "path", d: "M84 36 Q100 84 118 40" }, "both")];

const PIVOT = strike(
  shifted(-8, 0, { rearKnee: [88, 158], rearFoot: [92, 196], leadShoulder: [116, 66], rearShoulder: [84, 66] }),
  { kind: "path", d: "M66 212 Q100 224 134 210" },
  "both",
);

const STEP_BACK = strike(pose({ scale: 0.86 }), { kind: "path", d: "M100 214 L100 200" }, "both");

// Kicks and knees (rear leg on the left of the picture) --------------------------------------------------------------

const REAR_ARM_DOWN: Overrides = { rearElbow: [70, 90], rearGlove: [64, 112] };

const LOW_KICK: Keyframe[] = [
  load(pose({ rearKnee: [78, 146], rearFoot: [64, 172], pelvis: [102, 118], ...REAR_ARM_DOWN })),
  strike(
    pose({
      head: [106, 42],
      neck: [104, 60],
      pelvis: [104, 116],
      rearHip: [94, 120],
      leadHip: [114, 120],
      rearKnee: [92, 150],
      rearFoot: [128, 164],
      rearFootR: 8,
      rearShoulder: [84, 66],
      leadShoulder: [122, 66],
      ...REAR_ARM_DOWN,
    }),
    { kind: "path", d: "M62 178 Q96 188 130 166" },
    "rear",
  ),
];

const MIDDLE_KICK: Keyframe[] = [
  load(pose({ rearKnee: [78, 136], rearFoot: [64, 160], ...REAR_ARM_DOWN })),
  strike(
    shifted(8, 0, { pelvis: [104, 118], rearHip: [94, 120], rearKnee: [98, 126], rearFoot: [138, 118], rearFootR: 8, ...REAR_ARM_DOWN }),
    { kind: "path", d: "M62 152 Q100 144 138 116" },
    "rear",
  ),
];

const HIGH_KICK: Keyframe[] = [
  load(pose({ rearKnee: [78, 130], rearFoot: [64, 150], ...REAR_ARM_DOWN })),
  strike(
    shifted(14, 6, { pelvis: [104, 120], rearHip: [94, 122], rearKnee: [100, 100], rearFoot: [132, 62], rearFootR: 8, ...REAR_ARM_DOWN }),
    { kind: "path", d: "M62 140 Q84 82 130 58" },
    "rear",
  ),
];

const TEEP: Keyframe[] = [
  load(pose({ leadKnee: [118, 124], leadFoot: [122, 156], pelvis: [98, 118] })),
  strike(
    shifted(-2, -4, { leadHip: [110, 118], leadKnee: [114, 128], leadFoot: [106, 124], leadFootR: 15 }),
    { kind: "burst", at: [106, 124] },
    "lead",
  ),
];

const KNEE: Keyframe[] = [
  load(pose({ rearKnee: [84, 138], rearFoot: [80, 172] })),
  strike(
    pose({
      head: [100, 48],
      neck: [100, 64],
      rearKnee: [100, 114],
      rearKneeR: 12,
      rearFoot: [92, 152],
      leadElbow: [126, 86],
      rearElbow: [74, 86],
      leadGlove: [108, 92],
      rearGlove: [92, 92],
    }),
    { kind: "burst", at: [100, 114] },
    "rear",
  ),
];

const ELBOW: Keyframe[] = [
  load(pose({ rearElbow: [64, 66], rearGlove: [80, 50] })),
  strike(
    pose({ head: [102, 42], rearShoulder: [86, 64], rearElbow: [102, 54], rearElbowR: 9, rearGlove: [82, 46] }),
    { kind: "path", d: "M60 64 Q80 40 102 50" },
    "rear",
  ),
];

const CHECK = strike(
  pose({ pelvis: [98, 118], leadHip: [110, 120], leadKnee: [132, 128], leadFoot: [130, 162] }),
  { kind: "path", d: "M144 116 Q154 142 144 170", arrow: false },
  "lead",
);

// Grappling ------------------------------------------------------------------------------------------------------------

const LEVEL_CHANGE = strike(
  shifted(0, 26, { leadKnee: [132, 174], rearKnee: [68, 174], leadGlove: [112, 84], rearGlove: [88, 82] }),
  { kind: "path", d: "M156 58 L156 100" },
  "both",
);

const SPRAWL = strike(
  pose({
    head: [100, 130],
    neck: [100, 144],
    leadShoulder: [122, 148],
    rearShoulder: [78, 148],
    leadElbow: [130, 172],
    rearElbow: [70, 172],
    leadGlove: [122, 196],
    rearGlove: [78, 196],
    leadGloveR: 9,
    rearGloveR: 9,
    pelvis: [100, 176],
    leadHip: [110, 178],
    rearHip: [90, 178],
    leadKnee: [124, 194],
    rearKnee: [76, 194],
    leadFoot: [138, 206],
    rearFoot: [62, 206],
  }),
  { kind: "path", d: "M100 70 L100 116" },
  "both",
);

const SHOOT = strike(
  pose({
    scale: 1.08,
    head: [100, 100],
    neck: [100, 114],
    leadShoulder: [120, 118],
    rearShoulder: [80, 118],
    leadElbow: [134, 140],
    rearElbow: [66, 140],
    leadGlove: [126, 162],
    rearGlove: [74, 162],
    leadGloveR: 13,
    rearGloveR: 13,
    pelvis: [100, 152],
    leadHip: [111, 154],
    rearHip: [89, 154],
    leadKnee: [118, 198],
    rearKnee: [78, 180],
    leadFoot: [128, 206],
    rearFoot: [70, 206],
  }),
  { kind: "burst", at: [100, 160] },
  "both",
);

/** The keyframes of each technique, from the guard (the return to the guard is added by the timeline). */
export const TECHNIQUE_FRAMES: Record<Token, Keyframe[]> = {
  "1": [JAB],
  "2": [CROSS],
  "3": LEAD_HOOK,
  "4": REAR_HOOK,
  "5": LEAD_UPPERCUT,
  "6": REAR_UPPERCUT,
  "1b": [JAB_BODY],
  "2b": [CROSS_BODY],
  "3b": LEAD_HOOK_BODY,
  "4b": REAR_HOOK_BODY,
  SL: [SLIP],
  RL: ROLL,
  PV: [PIVOT],
  ST: [STEP_BACK],
  LK: LOW_KICK,
  MK: MIDDLE_KICK,
  HK: HIGH_KICK,
  T: TEEP,
  K: KNEE,
  E: ELBOW,
  CH: [CHECK],
  LC: [LEVEL_CHANGE],
  SP: [SPRAWL],
  GP: [SHOOT],
};

/** The pose that pictures a technique on its own (its impact), for still images. */
export function impactFrame(token: Token): Keyframe {
  const frames = TECHNIQUE_FRAMES[token];
  return frames[frames.length - 1];
}

/** One step of a combo animation: a keyframe and the index of the technique it belongs to (-1: the guard between loops). */
export interface TimelineStep extends Keyframe {
  token: number;
}

const BACK_TO_GUARD_MS = 170;
const GUARD_HOLD_MS = 90;
/** Pause in the guard before the combo starts again. */
export const LOOP_PAUSE_MS = 900;

/** Every step of a combo: each technique's keyframes and a return to the guard, then a pause before it loops. */
export function comboTimeline(code: string): TimelineStep[] {
  const steps: TimelineStep[] = [];
  comboTokens(code).forEach((token, index) => {
    for (const frame of TECHNIQUE_FRAMES[token]) steps.push({ ...frame, token: index });
    steps.push({ pose: GUARD, moveMs: BACK_TO_GUARD_MS, holdMs: GUARD_HOLD_MS, token: index });
  });
  steps.push({ pose: GUARD, moveMs: 0, holdMs: LOOP_PAUSE_MS, token: -1 });
  return steps;
}

export const timelineDuration = (steps: readonly TimelineStep[]) => steps.reduce((total, step) => total + step.moveMs + step.holdMs, 0);

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

/** A pose between two others (t from 0 to 1, eased). */
export function blendPoses(from: Pose, to: Pose, t: number): Pose {
  const k = easeOut(Math.min(1, Math.max(0, t)));
  const out = { scale: from.scale + (to.scale - from.scale) * k } as Pose;
  for (const joint of JOINTS) {
    out[joint] = [from[joint][0] + (to[joint][0] - from[joint][0]) * k, from[joint][1] + (to[joint][1] - from[joint][1]) * k];
  }
  for (const radius of RADII) out[radius] = from[radius] + (to[radius] - from[radius]) * k;
  return out;
}

export interface TimelineState {
  pose: Pose;
  /** Index of the technique being shown (-1: the guard between loops). */
  token: number;
  /** Trail of the current keyframe, shown once its pose is reached. */
  trail: Trail | null;
  side: Keyframe["side"];
}

/**
 * Where a looping timeline is at `elapsed` ms. With `stepwise`, the poses change without movement (reduced motion): each
 * keyframe shows as soon as its step starts.
 */
export function timelineAt(steps: readonly TimelineStep[], elapsed: number, stepwise = false): TimelineState {
  const total = timelineDuration(steps);
  if (steps.length === 0 || total <= 0) return { pose: GUARD, token: -1, trail: null, side: undefined };
  let time = ((elapsed % total) + total) % total;
  let previous = steps[steps.length - 1].pose;
  for (const step of steps) {
    const length = step.moveMs + step.holdMs;
    if (time < length) {
      const moving = !stepwise && time < step.moveMs;
      const pose = moving ? blendPoses(previous, step.pose, time / step.moveMs) : step.pose;
      return { pose, token: step.token, trail: moving ? null : (step.trail ?? null), side: step.side };
    }
    time -= length;
    previous = step.pose;
  }
  return { pose: GUARD, token: -1, trail: null, side: undefined };
}
