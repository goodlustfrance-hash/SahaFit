import { afterEach, describe, expect, it, vi } from "vitest";

import { createHeldNotification, runInProgress } from "./held-notification";

import type { TrackerEnv } from "@/features/running/service/test-utils/fake-services";

import { createTrackerEnv, runConfig, USER } from "@/features/running/service/test-utils/fake-services";

/** The notice of a notification tapped during a run ("New notification: your run goes on here") goes with that run. */

const envs: TrackerEnv[] = [];

afterEach(() => {
  for (const env of envs.splice(0)) env.tracker.dispose();
});

async function recording() {
  const env = createTrackerEnv();
  envs.push(env);
  await env.tracker.prepare(runConfig(), USER);
  await env.tracker.start();
  return env;
}

describe("notice of a notification held during a run", () => {
  it("is in progress only while recording or paused", () => {
    for (const phase of ["recording", "paused"]) expect(runInProgress({ phase })).toBe(true);
    for (const phase of ["idle", "acquiring", "preparing", "finishing", "finished"]) expect(runInProgress({ phase })).toBe(false);
  });

  it("stays through a pause, goes at the finish and never comes back on the summary or with a later run", async () => {
    const env = await recording();
    const held = createHeldNotification(env.tracker);
    const listener = vi.fn();
    const stop = held.subscribe(listener);

    held.hold("/fr/coach/alerts");
    expect(held.getSnapshot()).toBe("/fr/coach/alerts");
    expect(listener).toHaveBeenCalledTimes(1);
    await env.tracker.pause();
    expect(held.getSnapshot()).toBe("/fr/coach/alerts");
    await env.tracker.resume();

    await env.tracker.finish();
    expect(env.tracker.getSnapshot().phase).toBe("finished");
    expect(held.getSnapshot()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);

    // The next run starts without it
    await env.tracker.prepare(runConfig(), USER);
    await env.tracker.start();
    expect(held.getSnapshot()).toBeNull();
    stop();
  });

  it("goes when the run is discarded", async () => {
    const env = await recording();
    const held = createHeldNotification(env.tracker);
    const listener = vi.fn();
    held.subscribe(listener);
    held.hold("/fr/coach/alerts");

    const id = env.tracker.getSnapshot().sessionId;
    if (!id) throw new Error("no session");
    await env.tracker.discard(id);
    expect(env.tracker.getSnapshot().phase).toBe("idle");
    expect(held.getSnapshot()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("holds nothing without a run in progress, and closes with its link or its button", async () => {
    const env = createTrackerEnv();
    envs.push(env);
    const held = createHeldNotification(env.tracker);
    held.subscribe(() => undefined);
    held.hold("/fr/coach/alerts");
    expect(held.getSnapshot()).toBeNull();
    // Still nothing during the GPS acquisition
    await env.tracker.prepare(runConfig(), USER);
    held.hold("/fr/coach/alerts");
    expect(held.getSnapshot()).toBeNull();

    await env.tracker.start();
    held.hold("/fr/coach/alerts");
    held.clear();
    expect(held.getSnapshot()).toBeNull();
  });

  it("drops a run ended while nobody listened, and stops following the tracker without listeners", async () => {
    const env = await recording();
    const held = createHeldNotification(env.tracker);
    const stop = held.subscribe(() => undefined);
    held.hold("/fr/coach/alerts");
    stop();

    await env.tracker.finish();
    // Read as gone at once, and forgotten at the next subscription
    expect(held.getSnapshot()).toBeNull();
    const listener = vi.fn();
    held.subscribe(listener);
    await env.tracker.prepare(runConfig(), USER);
    await env.tracker.start();
    expect(held.getSnapshot()).toBeNull();
    expect(listener).not.toHaveBeenCalled();
  });
});
