import { describe, expect, it } from "vitest";

import {
  GUARD,
  JOINTS,
  LOOP_PAUSE_MS,
  RADII,
  TECHNIQUE_FRAMES,
  blendPoses,
  comboTimeline,
  impactFrame,
  timelineAt,
  timelineDuration,
} from "./fighter-poses";
import { TOKENS } from "./combos";

import type { Pose } from "./fighter-poses";
import type { Token } from "./combos";

const inBox = (pose: Pose) =>
  JOINTS.every((joint) => pose[joint][0] >= 0 && pose[joint][0] <= 200 && pose[joint][1] >= 0 && pose[joint][1] <= 220) &&
  RADII.every((radius) => pose[radius] >= 0 && pose[radius] <= 20) &&
  pose.scale > 0.5 &&
  pose.scale < 1.5;

describe("fighter poses", () => {
  it("has keyframes inside the picture for every technique, ending on a marked impact", () => {
    for (const token of Object.keys(TOKENS) as Token[]) {
      const frames = TECHNIQUE_FRAMES[token];
      expect(frames.length).toBeGreaterThan(0);
      for (const frame of frames) expect({ token, ok: inBox(frame.pose) }).toEqual({ token, ok: true });
      expect({ token, trail: impactFrame(token).trail !== undefined }).toEqual({ token, trail: true });
    }
  });

  it("builds a combo timeline: each technique then the guard, then a pause before the loop", () => {
    const steps = comboTimeline("1-2-3");
    expect(steps.map((step) => step.token)).toEqual([0, 0, 1, 1, 2, 2, 2, -1]);
    expect(steps.at(-1)).toMatchObject({ pose: GUARD, holdMs: LOOP_PAUSE_MS });
    expect(timelineDuration(steps)).toBeGreaterThan(1500);
    expect(comboTimeline("??")).toHaveLength(1);
  });

  it("walks the timeline in a loop, with the trail only once a pose is reached", () => {
    const steps = comboTimeline("1-2");
    const total = timelineDuration(steps);
    const start = timelineAt(steps, 0);
    expect(start.token).toBe(0);
    expect(start.trail).toBeNull();
    const impact = timelineAt(steps, steps[0].moveMs + 1);
    expect(impact.pose).toEqual(steps[0].pose);
    expect(impact.trail).toEqual(steps[0].trail);
    expect(timelineAt(steps, total + 1).token).toBe(0);
    expect(timelineAt(steps, total - 1).token).toBe(-1);
    // Reduced motion: the keyframe shows at once, without in-between poses
    expect(timelineAt(steps, 1, true).pose).toEqual(steps[0].pose);
  });

  it("blends poses between two keyframes", () => {
    const target = TECHNIQUE_FRAMES["1"][0].pose;
    expect(blendPoses(GUARD, target, 0)).toEqual(GUARD);
    expect(blendPoses(GUARD, target, 1)).toEqual(target);
    const middle = blendPoses(GUARD, target, 0.5);
    expect(middle.leadGloveR).toBeGreaterThan(GUARD.leadGloveR);
    expect(middle.leadGloveR).toBeLessThan(target.leadGloveR);
  });
});
