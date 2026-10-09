import type { NativePlatform } from "@/shared/lib/native/native-app";
import type { PulseCameraErrorCode } from "../lib/pulse-camera";

/**
 * In the store app SahaFit is not a page in a browser (App Store guideline 4.2): the flash and camera messages name
 * SahaFit and the phone, and a refused camera is allowed again in the settings of the iPhone or the Android phone.
 */
export function cameraErrorKey(code: PulseCameraErrorCode, platform: NativePlatform | null) {
  if (platform && code === "denied")
    return platform === "ios" ? ("heart_rate.app.denied_ios" as const) : ("heart_rate.app.denied_android" as const);
  if (platform && code === "unsupported") return "heart_rate.app.unsupported" as const;
  return `heart_rate.error.${code}` as const;
}

/** The flash could not be turned on. */
export const torchOffKey = (platform: NativePlatform | null) =>
  platform ? ("heart_rate.app.torch_off" as const) : ("heart_rate.torch_off" as const);
