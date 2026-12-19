import { fitWithin } from "@/lib/pictures/rules";

/**
 * Scales a picture the person chose so its longer side is at most GALLERY_PICTURE_LONG_EDGE,
 * keeping its shape, so a 6 MB phone photo uploads as a few hundred kilobytes. WebP where the
 * browser can write it, JPEG otherwise. Browser only.
 */
export async function resizeGalleryPicture(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser can't draw pictures");
    context.drawImage(bitmap, 0, 0, width, height);

    const webp = await toBlob(canvas, "image/webp");
    // Browsers that can't write WebP silently hand back a PNG instead.
    return webp.type === "image/webp" ? webp : toBlob(canvas, "image/jpeg");
  } finally {
    bitmap.close();
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(`Couldn't encode the picture as ${type}`))), type, 0.82);
  });
}
