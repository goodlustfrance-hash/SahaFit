import { afterEach, describe, expect, it, vi } from "vitest";

import { startWithMotionPermission } from "./motion-permission";

import { IOS_VOICES } from "@/shared/lib/speech/test-utils/voice-lists";
import { IOS_NATIVE_VOICES } from "@/shared/lib/speech/test-utils/native-voice-lists";
import { createFakeTts, flushPromises } from "@/shared/lib/speech/test-utils/fake-tts";
import { installFakeSpeech } from "@/shared/lib/speech/test-utils/fake-speech";
import { setNativeSpeechEngine } from "@/shared/lib/speech/speech";

/** iOS: the step counter needs DeviceMotionEvent.requestPermission, so speech is primed before the dialog. */
const provider = {
  support: () => ({ supported: true, needsPermission: true }),
  requestPermission: vi.fn(() => Promise.resolve("granted" as const)),
};

vi.mock("../service/step-provider", () => ({ getStepProvider: () => provider }));

afterEach(() => {
  setNativeSpeechEngine(undefined);
  vi.unstubAllGlobals();
});

describe("startWithMotionPermission", () => {
  it("in the iOS app, lists the native voices again and never drives the web view's synthesizer (the user's music)", async () => {
    const { synthesis } = installFakeSpeech({ voices: IOS_VOICES });
    const tts = createFakeTts(IOS_NATIVE_VOICES);
    setNativeSpeechEngine({ platform: "ios", tts });
    const start = vi.fn(() => Promise.resolve());
    await startWithMotionPermission(true, start);
    await flushPromises();
    expect(start).toHaveBeenCalledWith("granted");
    expect(tts.calls).toEqual(["getSupportedVoices"]);
    expect(synthesis.calls).toEqual([]);
  });

  it("on the website (Safari on iPhone), speaks the silent primer inside the tap, before the permission dialog", async () => {
    const { synthesis } = installFakeSpeech({ voices: IOS_VOICES });
    setNativeSpeechEngine(null);
    provider.requestPermission.mockClear();
    const start = vi.fn(() => Promise.resolve());
    const started = startWithMotionPermission(true, start);
    expect(synthesis.spoken).toHaveLength(1);
    expect(synthesis.spoken[0].volume).toBe(0);
    expect(provider.requestPermission).toHaveBeenCalledTimes(1);
    await started;
    expect(start).toHaveBeenCalledWith("granted");
  });
});
