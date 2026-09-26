import type { PulseSample } from "../model/pulse-signal";

/**
 * Capture for the pulse measurement, without any framework: the back camera with its flash on (torch), about 30 frames
 * a second, each drawn in a canvas that is never shown to read the mean red, green and blue of the centre of the image
 * (where the fingertip is). The samples fill an array passed at each frame to `onSamples`, the calculation (see
 * pulse-measurement.ts).
 */

export type PulseCameraErrorCode = "insecure" | "unsupported" | "denied" | "no_camera" | "busy" | "generic";

export class PulseCameraError extends Error {
  constructor(
    readonly code: PulseCameraErrorCode,
    cause?: unknown,
  ) {
    super(`Pulse camera: ${code}`, { cause });
  }
}

export interface PulseCameraOptions {
  /** Every frame: all the samples kept (oldest first), the latest last. */
  onSamples: (samples: readonly PulseSample[]) => void;
  /** A video element to show the camera in (a hidden one is made otherwise). */
  video?: HTMLVideoElement;
  fps?: number;
  /** Share of the width and height of the image read, around its centre. */
  centre?: number;
  /** Seconds of samples kept. */
  keepSeconds?: number;
}

export interface PulseCamera {
  /** Whether the flash could be turned on (not every phone lets the browser do it). */
  torch: boolean;
  stop: () => void;
}

// The flash is not in TypeScript's DOM types yet
type TorchCapabilities = MediaTrackCapabilities & { torch?: boolean };
type TorchConstraints = MediaTrackConstraintSet & { torch?: boolean };

const CANVAS_SIZE = 32;
const FRONT_LABEL = /front|user|selfie|avant|frontal|vorder|前|фронт|أمام/i;

function cameraError(error: unknown): PulseCameraError {
  if (error instanceof PulseCameraError) return error;
  const name = error instanceof DOMException || error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return new PulseCameraError("denied", error);
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") return new PulseCameraError("no_camera", error);
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return new PulseCameraError("busy", error);
  return new PulseCameraError("generic", error);
}

const hasTorch = (stream: MediaStream) => {
  const track = stream.getVideoTracks()[0];
  return Boolean(track && typeof track.getCapabilities === "function" && (track.getCapabilities() as TorchCapabilities).torch);
};

const stopStream = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());

/**
 * The back camera, preferring one with a flash: phones with several back cameras often give the browser one without
 * (wide angle), so the others are tried, one at a time (most phones cannot open two).
 */
async function openBackCamera(fps: number): Promise<MediaStream> {
  const video = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: fps } };
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...video, facingMode: { ideal: "environment" } } });
  if (hasTorch(stream)) return stream;

  const current = stream.getVideoTracks()[0]?.getSettings().deviceId;
  // Labels are readable once the camera is allowed
  const others = (await navigator.mediaDevices.enumerateDevices())
    .filter((device) => device.kind === "videoinput" && device.deviceId && device.deviceId !== current && !FRONT_LABEL.test(device.label))
    .slice(0, 4);
  if (others.length === 0) return stream;

  stopStream(stream);
  for (const device of others) {
    try {
      const deviceVideo = { ...video, deviceId: { exact: device.deviceId } };
      const candidate = await navigator.mediaDevices.getUserMedia({ audio: false, video: deviceVideo });
      if (hasTorch(candidate)) return candidate;
      stopStream(candidate);
    } catch {
      // That camera is not available: the next one
    }
  }
  // None has a flash the browser can use: the back camera, without it
  return navigator.mediaDevices.getUserMedia({ audio: false, video: { ...video, facingMode: { ideal: "environment" } } });
}

async function setTorch(track: MediaStreamTrack, on: boolean): Promise<boolean> {
  try {
    await track.applyConstraints({ advanced: [{ torch: on } as TorchConstraints] });
    return true;
  } catch {
    return false;
  }
}

/** Starts the camera and the capture; throws a PulseCameraError (the user refused, no camera…). */
export async function startPulseCamera(options: PulseCameraOptions): Promise<PulseCamera> {
  const { onSamples, video: shownVideo, fps = 30, centre = 0.5, keepSeconds = 30 } = options;
  if (typeof window === "undefined") throw new PulseCameraError("unsupported");
  if (!window.isSecureContext) throw new PulseCameraError("insecure");
  if (!navigator.mediaDevices?.getUserMedia) throw new PulseCameraError("unsupported");

  let stream: MediaStream;
  try {
    stream = await openBackCamera(fps);
  } catch (error) {
    throw cameraError(error);
  }
  const track = stream.getVideoTracks()[0];
  if (!track) {
    stopStream(stream);
    throw new PulseCameraError("no_camera");
  }

  const video = shownVideo ?? document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.srcObject = stream;
  try {
    await video.play();
  } catch (error) {
    stopStream(stream);
    video.srcObject = null;
    throw cameraError(error);
  }

  // Turned on once the video plays (some phones ignore it before), and kept on for the whole capture
  const torch = hasTorch(stream) && (await setTorch(track, true));

  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_SIZE;
  canvas.height = CANVAS_SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    stopStream(stream);
    video.srcObject = null;
    throw new PulseCameraError("unsupported");
  }

  const samples: PulseSample[] = [];
  const minInterval = (1000 / fps) * 0.8;
  let lastFrame = -Infinity;
  let stopped = false;
  let frameRequest = 0;
  const useVideoFrames = typeof video.requestVideoFrameCallback === "function";

  const readFrame = (time: number) => {
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (width === 0 || height === 0 || time - lastFrame < minInterval) return;
    lastFrame = time;
    // The centre of the image, shrunk to 32 × 32 pixels (the drawing already averages them)
    const sw = width * centre;
    const sh = height * centre;
    context.drawImage(video, (width - sw) / 2, (height - sh) / 2, sw, sh, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
    const { data } = context.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    let red = 0;
    let green = 0;
    let blue = 0;
    for (let index = 0; index < data.length; index += 4) {
      red += data[index];
      green += data[index + 1];
      blue += data[index + 2];
    }
    const pixels = data.length / 4;
    samples.push({ t: time, red: red / pixels, green: green / pixels, blue: blue / pixels });
    while (samples.length > 0 && time - samples[0].t > keepSeconds * 1000) samples.shift();
    onSamples(samples);
  };

  const next = () => {
    if (stopped) return;
    if (useVideoFrames) {
      frameRequest = video.requestVideoFrameCallback((now) => {
        readFrame(now);
        next();
      });
    } else {
      // Without video frame callbacks: at the screen's rate, a frame read only when the video moved on
      let lastTime = -1;
      const onAnimationFrame = (now: number) => {
        if (stopped) return;
        if (video.currentTime !== lastTime) {
          lastTime = video.currentTime;
          readFrame(now);
        }
        frameRequest = requestAnimationFrame(onAnimationFrame);
      };
      frameRequest = requestAnimationFrame(onAnimationFrame);
    }
  };
  next();

  return {
    torch,
    stop() {
      if (stopped) return;
      stopped = true;
      if (useVideoFrames) video.cancelVideoFrameCallback(frameRequest);
      else cancelAnimationFrame(frameRequest);
      if (torch) void setTorch(track, false);
      stopStream(stream);
      video.pause();
      video.srcObject = null;
    },
  };
}
