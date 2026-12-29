/**
 * Reads ticket QR codes from the check-in camera (issue #61). Browser-only.
 *
 * Where the browser has a built-in reader (`BarcodeDetector`: Chrome on Android) it is used, so
 * nothing extra is downloaded. Elsewhere (Safari on iPhone, Firefox) the jsQR library is loaded
 * on demand and reads frames drawn to a small canvas. Either way the desk gets the same
 * `QrReader`, so it doesn't care which one it has.
 */

export type QrReader = {
  /** The text of a QR code in the video's current frame, or null when there's none (yet). */
  read(video: HTMLVideoElement): Promise<string | null>;
};

type BarcodeDetectorLike = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type BarcodeDetectorClass = (new (options: { formats: string[] }) => BarcodeDetectorLike) & { getSupportedFormats?: () => Promise<string[]> };
type Jsqr = (data: Uint8ClampedArray, width: number, height: number, options?: { inversionAttempts?: "dontInvert" }) => { data: string } | null;

/** Frames are scaled down to at most this many pixels on the long side before jsQR reads them: big enough for a ticket held up to the camera, small enough to read in a few milliseconds on a phone. */
export const JSQR_FRAME_SIZE = 640;

/** Whether this browser can open a camera at all (it needs a secure page and getUserMedia). */
export function canUseCamera(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";
}

/** The browser's own reader, if it has one that reads QR codes (some only read other barcodes). */
async function builtInDetector(): Promise<BarcodeDetectorClass | null> {
  const Detector = (globalThis as { BarcodeDetector?: BarcodeDetectorClass }).BarcodeDetector;
  if (!Detector) return null;
  const formats = await Detector.getSupportedFormats?.().catch((): string[] => []);
  return !formats || formats.includes("qr_code") ? Detector : null;
}

/** A reader backed by the browser's BarcodeDetector. */
export function detectorReader(Detector: BarcodeDetectorClass): QrReader {
  const detector = new Detector({ formats: ["qr_code"] });
  return {
    async read(video) {
      const [found] = await detector.detect(video);
      return found?.rawValue || null;
    },
  };
}

/** The frame's size scaled to fit JSQR_FRAME_SIZE, keeping its shape; null while the video has no frame. */
export function frameSize(width: number, height: number): { width: number; height: number } | null {
  if (width <= 0 || height <= 0) return null;
  const scale = Math.min(1, JSQR_FRAME_SIZE / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** A reader backed by jsQR, drawing each frame to `canvas` first. */
export function jsqrReader(jsQR: Jsqr, canvas: HTMLCanvasElement): QrReader {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This browser has no 2D canvas, which reading QR codes needs.");
  return {
    async read(video) {
      const size = frameSize(video.videoWidth, video.videoHeight);
      if (!size) return null;
      canvas.width = size.width;
      canvas.height = size.height;
      context.drawImage(video, 0, 0, size.width, size.height);
      const { data } = context.getImageData(0, 0, size.width, size.height);
      // Tickets are dark on light, so trying the inverted image too would only double the work.
      return jsQR(data, size.width, size.height, { inversionAttempts: "dontInvert" })?.data || null;
    },
  };
}

const downloadJsqr = async (): Promise<Jsqr> => (await import("jsqr")).default;

/** The best reader this browser has: its own, or jsQR, downloaded now unless `loadJsqr` already has it. */
export async function createQrReader(loadJsqr = downloadJsqr): Promise<QrReader> {
  const Detector = await builtInDetector();
  if (Detector) return detectorReader(Detector);
  return jsqrReader(await loadJsqr(), document.createElement("canvas"));
}
