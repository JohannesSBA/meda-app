import jsQR from "jsqr";
import QRCode from "qrcode";
import { afterEach, describe, expect, it, vi } from "vitest";
import { canUseCamera, createQrReader, detectorReader, frameSize, JSQR_FRAME_SIZE, jsqrReader } from "@/lib/tickets/qr-reader";

const CODE = "T1.3f2b8c1e9d4a4b6e8f001234567890ab.AbCdEfGhIjKlMnOpQrStUv";

/** A ticket's QR code as camera pixels: black modules on white, with a quiet zone, `scale` pixels a module. */
function ticketPixels(text: string, scale = 4): { data: Uint8ClampedArray; size: number } {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const quiet = 4;
  const size = (modules.size + quiet * 2) * scale;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const row = Math.floor(y / scale) - quiet;
      const col = Math.floor(x / scale) - quiet;
      if (row >= 0 && col >= 0 && row < modules.size && col < modules.size && modules.get(row, col)) {
        data.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3);
      }
    }
  }
  return { data, size };
}

/** A canvas whose 2D context hands back `pixels`, since jsdom has no real canvas. */
function fakeCanvas(pixels: { data: Uint8ClampedArray } | null) {
  const context = { drawImage: vi.fn(), getImageData: vi.fn(() => pixels ?? { data: new Uint8ClampedArray(4 * 4 * 4).fill(255) }) };
  const canvas = { width: 0, height: 0, getContext: vi.fn(() => context) } as unknown as HTMLCanvasElement;
  return { canvas, context };
}

const videoOf = (videoWidth: number, videoHeight: number) => ({ videoWidth, videoHeight }) as HTMLVideoElement;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("frameSize", () => {
  it("scales big frames down to the read size, keeping their shape, and leaves small ones", () => {
    expect(frameSize(1920, 1080)).toEqual({ width: JSQR_FRAME_SIZE, height: 360 });
    expect(frameSize(720, 1280)).toEqual({ width: 360, height: JSQR_FRAME_SIZE });
    expect(frameSize(320, 240)).toEqual({ width: 320, height: 240 });
  });

  it("is nothing while the video has no frame yet", () => {
    expect(frameSize(0, 0)).toBeNull();
  });
});

describe("jsqrReader", () => {
  it("reads a ticket's code from the camera frame", async () => {
    const pixels = ticketPixels(CODE);
    const { canvas, context } = fakeCanvas(pixels);
    const reader = jsqrReader(jsQR, canvas);

    await expect(reader.read(videoOf(pixels.size, pixels.size))).resolves.toBe(CODE);
    expect(context.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, pixels.size, pixels.size);
  });

  it("is null for a frame without a code, or before the video has a frame", async () => {
    const { canvas, context } = fakeCanvas(null);
    const reader = jsqrReader(jsQR, canvas);
    await expect(reader.read(videoOf(4, 4))).resolves.toBeNull();
    await expect(reader.read(videoOf(0, 0))).resolves.toBeNull();
    expect(context.drawImage).toHaveBeenCalledTimes(1);
  });

  it("fails loudly without a 2D canvas", () => {
    const canvas = { getContext: () => null } as unknown as HTMLCanvasElement;
    expect(() => jsqrReader(jsQR, canvas)).toThrow("no 2D canvas");
  });
});

describe("detectorReader", () => {
  it("asks the browser's reader for QR codes and returns the first one", async () => {
    const detect = vi.fn(async () => [{ rawValue: CODE }, { rawValue: "other" }]);
    const Detector = vi.fn(function (this: unknown) {
      return { detect };
    });
    const reader = detectorReader(Detector as never);
    expect(Detector).toHaveBeenCalledWith({ formats: ["qr_code"] });
    await expect(reader.read(videoOf(1, 1))).resolves.toBe(CODE);
    detect.mockResolvedValueOnce([]);
    await expect(reader.read(videoOf(1, 1))).resolves.toBeNull();
  });
});

describe("createQrReader", () => {
  function stubDetector(formats: string[] | undefined) {
    const detect = vi.fn(async () => [{ rawValue: "from the browser" }]);
    const Detector = Object.assign(
      vi.fn(function () {
        return { detect };
      }),
      formats ? { getSupportedFormats: async () => formats } : {},
    );
    vi.stubGlobal("BarcodeDetector", Detector);
    return Detector;
  }

  it("uses the browser's own reader when it reads QR codes", async () => {
    const Detector = stubDetector(["qr_code", "ean_13"]);
    const reader = await createQrReader();
    expect(Detector).toHaveBeenCalled();
    await expect(reader.read(videoOf(1, 1))).resolves.toBe("from the browser");
  });

  it("falls back to jsQR where the browser has no reader, or one without QR codes", async () => {
    // jsdom's canvas has no 2D context, so building the jsQR reader is what fails here.
    await expect(createQrReader()).rejects.toThrow("no 2D canvas");
    const Detector = stubDetector(["ean_13"]);
    await expect(createQrReader()).rejects.toThrow("no 2D canvas");
    expect(Detector).not.toHaveBeenCalled();
  });
});

describe("canUseCamera", () => {
  it("needs getUserMedia", () => {
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: () => {} } });
    expect(canUseCamera()).toBe(true);
    vi.stubGlobal("navigator", {});
    expect(canUseCamera()).toBe(false);
  });
});
