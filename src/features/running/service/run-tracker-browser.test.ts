import { afterEach, describe, expect, it } from "vitest";
import { IDBFactory } from "fake-indexeddb";

import { replay } from "../model/track-engine";
import { createFakeClock, createFakeLocks, createRunner, createTrackerEnv, runConfig, USER } from "./test-utils/fake-services";
import { ACQUISITION_MAX_MS } from "./run-tracker";

import type { TrackerEnv } from "./test-utils/fake-services";
import type { AnnouncementEvent } from "./run-tracker";

/** What a browser cannot do in the background, and what the tracker does about it (screen kept on, interruptions). */

const envs: TrackerEnv[] = [];

const newEnv = (options?: Parameters<typeof createTrackerEnv>[0]) => {
  const env = createTrackerEnv(options);
  envs.push(env);
  // Every announcement reads as its kind (and the interruption as its whole seconds)
  env.tracker.setAnnouncementFormatter((event: AnnouncementEvent) =>
    event.kind === "interrupted" ? `interrupted ${Math.round(event.durationMs / 1000)}` : event.kind,
  );
  return env;
};

afterEach(() => {
  for (const env of envs.splice(0)) env.tracker.dispose();
});

async function startRun(env: TrackerEnv, config = runConfig()) {
  await env.tracker.prepare(config, USER);
  await env.tracker.start();
  const id = env.tracker.getSnapshot().sessionId;
  if (!id) throw new Error("no session");
  return id;
}

describe("run tracker: screen kept on", () => {
  it("holds the screen from the GPS acquisition, and frees it when the preparation ends", async () => {
    const env = newEnv();
    await env.tracker.prepare(runConfig(), USER);
    expect(env.wakeLock.enable).toHaveBeenCalledTimes(1);
    expect(env.tracker.getSnapshot().wakeLock).toBe("active");
    env.tracker.cancelPreparation();
    expect(env.tracker.getSnapshot().wakeLock).toBe("inactive");

    // Off in the options: never held, until it is switched on during the acquisition
    await env.tracker.prepare(runConfig({}, { keepScreenOn: false }), USER);
    expect(env.tracker.getSnapshot().wakeLock).toBe("inactive");
    env.tracker.updateSettings({ keepScreenOn: true });
    expect(env.tracker.getSnapshot().wakeLock).toBe("active");

    // An acquisition that ends by itself frees it too
    await env.clock.advance(ACQUISITION_MAX_MS);
    expect(env.tracker.getSnapshot().phase).toBe("idle");
    expect(env.tracker.getSnapshot().wakeLock).toBe("inactive");
  });

  it("warns at once when the lock is lost on a visible page while recording: vibration and voice, or a beep", async () => {
    const env = newEnv();
    await startRun(env);
    env.wakeLock.set("denied");
    expect(env.announcer.announce).toHaveBeenCalledTimes(1);
    expect(env.announcer.announce).toHaveBeenLastCalledWith("screen_lost", { voice: true, vibrate: true });
    expect(env.tracker.getSnapshot().wakeLock).toBe("denied");

    // Taken back at a touch, then lost again with the voice off: a beep (no text) and the vibration
    env.wakeLock.set("active");
    env.tracker.updateSettings({ voice: false, vibrate: false });
    env.wakeLock.set("denied");
    expect(env.announcer.announce).toHaveBeenCalledTimes(2);
    expect(env.announcer.announce).toHaveBeenLastCalledWith(null, { voice: true, vibrate: true });
  });

  it("holds the screen while the black screen is locked, whatever the setting says, and leaves the setting as it is", async () => {
    const env = newEnv();
    const id = await startRun(env, runConfig({}, { keepScreenOn: false }));
    expect(env.tracker.getSnapshot().wakeLock).toBe("inactive");

    env.tracker.holdScreen(true);
    expect(env.wakeLock.enable).toHaveBeenCalledTimes(1);
    expect(env.tracker.getSnapshot().wakeLock).toBe("active");
    expect(env.tracker.getSnapshot().config?.settings.keepScreenOn).toBe(false);
    // Lost on a visible page while locked: the screen is about to go off, as with the setting on
    env.wakeLock.set("denied");
    expect(env.announcer.announce).toHaveBeenLastCalledWith("screen_lost", { voice: true, vibrate: true });
    env.wakeLock.set("active");
    // The setting switched on then off while locked: the lock stays
    env.tracker.updateSettings({ keepScreenOn: true });
    env.tracker.updateSettings({ keepScreenOn: false });
    expect(env.tracker.getSnapshot().wakeLock).toBe("active");

    // Unlocked: the setting decides again (off: freed; on: kept)
    env.tracker.holdScreen(false);
    expect(env.tracker.getSnapshot().wakeLock).toBe("inactive");
    env.tracker.updateSettings({ keepScreenOn: true });
    env.tracker.holdScreen(true);
    env.tracker.holdScreen(false);
    expect(env.tracker.getSnapshot().wakeLock).toBe("active");
    env.tracker.updateSettings({ keepScreenOn: false });
    expect(env.tracker.getSnapshot().wakeLock).toBe("inactive");

    // The stored settings are the runner's, never the black screen's
    env.tracker.holdScreen(true);
    await env.tracker.flush();
    expect((await env.repository.getSession(id))?.config.settings.keepScreenOn).toBe(false);
  });

  it("asks again in the gesture that locks the black screen after a refusal, and lets go at the finish", async () => {
    const env = newEnv();
    await startRun(env);
    env.wakeLock.set("denied");
    const asked = env.wakeLock.enable.mock.calls.length;
    env.tracker.holdScreen(true);
    expect(env.wakeLock.enable).toHaveBeenCalledTimes(asked + 1);
    expect(env.tracker.getSnapshot().wakeLock).toBe("active");

    await env.tracker.finish();
    expect(env.tracker.getSnapshot().wakeLock).toBe("inactive");
    // No run any more: nothing is held (the black screen leaves by itself after the finish)
    env.tracker.holdScreen(true);
    env.tracker.holdScreen(false);
    expect(env.wakeLock.enable).toHaveBeenCalledTimes(asked + 1);
    expect(env.tracker.getSnapshot().wakeLock).toBe("inactive");
  });

  it("does not warn when the lock goes with the page hidden, during a pause, or when it was never held", async () => {
    const env = newEnv();
    await startRun(env);
    env.lifecycle.emit("hidden");
    env.wakeLock.set("inactive");
    env.lifecycle.emit("visible");
    env.wakeLock.set("denied");
    await env.tracker.pause();
    env.wakeLock.set("active");
    env.wakeLock.set("denied");
    expect(env.announcer.announce).not.toHaveBeenCalled();
  });
});

describe("run tracker: page hidden in a browser", () => {
  it("notifies the runner, then shows what was not counted from the gap: duration and straight line, never added", async () => {
    const env = newEnv();
    const id = await startRun(env);
    const runner = createRunner(env.clock, env.location);
    await runner.move(30, 3);

    env.lifecycle.emit("hidden");
    const hiddenAt = env.clock.now();
    expect(env.backgroundNotice.hidden).toHaveBeenCalledTimes(1);
    // The browser stops the GPS: 2 minutes without a position, while the runner covers 360 m
    await env.clock.advance(120_000);
    env.lifecycle.emit("visible");
    // Once at the start (a notice left by an earlier page), once at the return
    expect(env.backgroundNotice.visible).toHaveBeenCalledTimes(2);
    expect(env.tracker.getSnapshot().interruption).toEqual({
      hiddenAt,
      returnedAt: hiddenAt + 120_000,
      measured: false,
      gapMs: null,
      straightLineM: null,
    });
    // A short cue in the voice settings, and always a vibration
    expect(env.announcer.announce).toHaveBeenLastCalledWith("interrupted 120", { voice: true, vibrate: true });

    // The first positions after the return: the engine records the gap, the straight line is shown, not counted
    const back = createRunner(env.clock, env.location, runner.y + 360);
    await back.move(20, 3);
    const interruption = env.tracker.getSnapshot().interruption;
    expect(interruption?.measured).toBe(true);
    expect(interruption?.gapMs).toBe(121_000);
    expect(interruption?.straightLineM).toBeGreaterThan(355);
    expect(interruption?.straightLineM).toBeLessThan(370);
    // About 90 m before and 60 m after: the 363 m of the interruption are not in the distance
    expect(env.tracker.getSnapshot().summary?.liveDistanceM).toBeLessThan(170);

    env.tracker.dismissInterruption();
    expect(env.tracker.getSnapshot().interruption).toBeNull();

    // Nothing changes in the data: the stored log replays to the same numbers, with the same gap
    await env.tracker.finish();
    const records = await env.repository.getRecords(id);
    const replayed = replay(records, runConfig()).summary;
    expect(replayed.distanceM).toBeCloseTo(env.tracker.getSnapshot().summary?.distanceM ?? -1, 9);
    expect(replayed.gaps).toEqual([expect.objectContaining({ reason: "signal_lost", straightLineM: interruption?.straightLineM })]);
  });

  it("measures the hole after the last position of the hidden page, not an earlier short one while positions still came", async () => {
    const env = newEnv();
    await startRun(env);
    const runner = createRunner(env.clock, env.location);
    await runner.move(30, 3);

    // Hidden: the browser still sends positions for a while, with a short hole (a gap of its own), then stops
    env.lifecycle.emit("hidden");
    const hiddenAt = env.clock.now();
    await runner.move(10, 3);
    await env.clock.advance(20_000);
    await runner.move(10, 3);
    expect(env.tracker.getSnapshot().summary?.gaps).toHaveLength(1);
    await env.clock.advance(120_000);
    env.lifecycle.emit("visible");
    expect(env.tracker.getSnapshot().interruption).toMatchObject({ hiddenAt, measured: false, gapMs: null });
    expect(env.announcer.announce).toHaveBeenLastCalledWith("interrupted 120", { voice: true, vibrate: true });

    // The first positions after the return: the 2 minutes and the 360 m of the real hole, never the 21 s one
    const back = createRunner(env.clock, env.location, runner.y + 360);
    await back.move(20, 3);
    const interruption = env.tracker.getSnapshot().interruption;
    expect(interruption?.measured).toBe(true);
    expect(interruption?.gapMs).toBe(121_000);
    expect(interruption?.straightLineM).toBeGreaterThan(355);
    expect(interruption?.straightLineM).toBeLessThan(370);
    expect(env.tracker.getSnapshot().summary?.gaps).toHaveLength(2);
  });

  it("closes a notification left by an earlier page when a run is started or restored in this one", async () => {
    const factory = new IDBFactory();
    const clock = createFakeClock();
    const locks = createFakeLocks();
    const first = newEnv({ factory, clock, locks });
    const id = await startRun(first);
    expect(first.backgroundNotice.visible).toHaveBeenCalledTimes(1);
    const runner = createRunner(clock, first.location);
    await runner.move(10, 3);
    first.lifecycle.emit("hidden");
    expect(first.backgroundNotice.hidden).toHaveBeenCalledTimes(1);
    await first.tracker.flush();
    // The hidden tab is discarded with its notification in the tray, then reloaded
    first.tracker.dispose();
    await clock.advance(60_000);

    const second = newEnv({ factory, clock, locks });
    expect(second.backgroundNotice.visible).not.toHaveBeenCalled();
    await second.tracker.restore(id);
    expect(second.backgroundNotice.visible).toHaveBeenCalledTimes(1);

    // Never in the store app, whose GPS goes on in the background
    const native = newEnv({ locationKind: "native" });
    await startRun(native);
    expect(native.backgroundNotice.visible).not.toHaveBeenCalled();
  });

  it("closes it too when the run of the earlier page is ended with its data or deleted instead of restored", async () => {
    const factory = new IDBFactory();
    const clock = createFakeClock();
    const locks = createFakeLocks();
    // Two runs of a page discarded while hidden, each leaving its notification in the tray
    const leaveRun = async () => {
      const page = newEnv({ factory, clock, locks });
      const id = await startRun(page);
      await createRunner(clock, page.location).move(10, 3);
      page.lifecycle.emit("hidden");
      expect(page.backgroundNotice.hidden).toHaveBeenCalledTimes(1);
      await page.tracker.flush();
      page.tracker.dispose();
      await clock.advance(60_000);
      return id;
    };
    const finished = await leaveRun();
    const deleted = await leaveRun();

    const second = newEnv({ factory, clock, locks });
    await second.tracker.finishRecovered(finished);
    expect((await second.repository.getSession(finished))?.status).toBe("finished");
    expect(second.backgroundNotice.visible).toHaveBeenCalledTimes(1);
    await second.tracker.discard(deleted);
    expect(await second.repository.getSession(deleted)).toBeNull();
    expect(second.backgroundNotice.visible).toHaveBeenCalledTimes(2);
    expect(second.backgroundNotice.hidden).not.toHaveBeenCalled();

    // A run deleted from its own visible page closes it as well
    const own = await startRun(second);
    await second.tracker.discard(own);
    expect(second.backgroundNotice.visible).toHaveBeenCalledTimes(4);
  });

  it("leaves the notification of a run still recording in another tab, and never touches it in the store app", async () => {
    const factory = new IDBFactory();
    const clock = createFakeClock();
    const locks = createFakeLocks();
    const recording = newEnv({ factory, clock, locks });
    const id = await startRun(recording);
    recording.lifecycle.emit("hidden");

    // That tab still holds the run (and its truthful notice): nothing is closed from here
    const other = newEnv({ factory, clock, locks });
    await expect(other.tracker.finishRecovered(id)).rejects.toMatchObject({ code: "run_active_elsewhere" });
    await expect(other.tracker.discard(id)).rejects.toMatchObject({ code: "run_active_elsewhere" });
    expect(other.backgroundNotice.visible).not.toHaveBeenCalled();

    // The store app records in the background and shows no such notice
    const app = { factory: new IDBFactory(), clock: createFakeClock(), locks: createFakeLocks(), locationKind: "native" as const };
    const reloaded = newEnv(app);
    const earlier = await startRun(reloaded);
    await reloaded.tracker.flush();
    reloaded.tracker.dispose();
    const native = newEnv(app);
    await native.tracker.finishRecovered(earlier);
    expect((await native.repository.getSession(earlier))?.status).toBe("finished");
    await native.tracker.discard(await startRun(native));
    expect(native.backgroundNotice.visible).not.toHaveBeenCalled();
  });

  it("speaks nothing with the voice off, and shows no interruption after a short hide or while positions kept coming", async () => {
    const env = newEnv();
    await startRun(env, runConfig({}, { voice: false }));
    const runner = createRunner(env.clock, env.location);
    await runner.move(10, 3);

    // 5 s hidden: shorter than a gap, everything is counted
    env.lifecycle.emit("hidden");
    await env.clock.advance(5_000);
    env.lifecycle.emit("visible");
    expect(env.tracker.getSnapshot().interruption).toBeNull();

    // A browser that kept the GPS of the hidden page: nothing was interrupted
    env.lifecycle.emit("hidden");
    await runner.move(60, 3);
    env.lifecycle.emit("visible");
    expect(env.tracker.getSnapshot().interruption).toBeNull();
    expect(env.announcer.announce).not.toHaveBeenCalled();

    // A real interruption with the voice off: the vibration only
    env.lifecycle.emit("hidden");
    await env.clock.advance(60_000);
    env.lifecycle.emit("visible");
    expect(env.tracker.getSnapshot().interruption?.measured).toBe(false);
    expect(env.announcer.announce).toHaveBeenLastCalledWith(null, { voice: false, vibrate: true });
  });

  it("notifies during an automatic pause (it cannot end without positions), never during a manual one", async () => {
    const env = newEnv();
    await startRun(env, runConfig({}, { autoPause: true }));
    const runner = createRunner(env.clock, env.location);
    await runner.move(20, 3);
    await runner.stand(20);
    expect(env.tracker.getSnapshot().summary?.pauseKind).toBe("auto");
    env.lifecycle.emit("hidden");
    expect(env.backgroundNotice.hidden).toHaveBeenCalledTimes(1);
    env.lifecycle.emit("visible");

    await env.tracker.resume();
    await env.tracker.pause();
    expect(env.tracker.getSnapshot().summary?.pauseKind).toBe("manual");
    env.lifecycle.emit("hidden");
    expect(env.backgroundNotice.hidden).toHaveBeenCalledTimes(1);
  });

  it("does nothing of the kind in the store app (its GPS records in the background) nor on a treadmill", async () => {
    const native = newEnv({ locationKind: "native" });
    await startRun(native);
    const runner = createRunner(native.clock, native.location);
    await runner.move(10, 3);
    native.lifecycle.emit("hidden");
    await native.clock.advance(60_000);
    native.lifecycle.emit("visible");
    expect(native.backgroundNotice.hidden).not.toHaveBeenCalled();
    expect(native.tracker.getSnapshot().interruption).toBeNull();

    const treadmill = newEnv();
    await startRun(treadmill, runConfig({ mode: "treadmill" }));
    treadmill.lifecycle.emit("hidden");
    await treadmill.clock.advance(60_000);
    treadmill.lifecycle.emit("visible");
    expect(treadmill.backgroundNotice.hidden).not.toHaveBeenCalled();
    expect(treadmill.tracker.getSnapshot().interruption).toBeNull();
  });
});
