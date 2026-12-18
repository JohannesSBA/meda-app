import { centerSquare, PROFILE_PICTURE_SIZE } from "@/lib/profile/picture-rules";

/**
 * Crops a picture the person chose to its centered square and scales it to PROFILE_PICTURE_SIZE,
 * so a 5 MB phone photo uploads as a few kilobytes. WebP where the browser can write it, JPEG otherwise.
 * Browser only.
 */
export async function resizePicture(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const { x, y, side } = centerSquare(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = PROFILE_PICTURE_SIZE;
    canvas.height = PROFILE_PICTURE_SIZE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser can't draw pictures");
    context.drawImage(bitmap, x, y, side, side, 0, 0, PROFILE_PICTURE_SIZE, PROFILE_PICTURE_SIZE);

    const webp = await toBlob(canvas, "image/webp");
    // Browsers that can't write WebP silently hand back a PNG instead.
    return webp.type === "image/webp" ? webp : toBlob(canvas, "image/jpeg");
  } finally {
    bitmap.close();
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(`Couldn't encode the picture as ${type}`))), type, 0.85);
  });
}
