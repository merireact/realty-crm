export interface OfferImage {
  id: string;
  name: string;
  /** JPEG data URL, already scaled for the PDF */
  dataUrl: string;
}

const MAX_SIDE = 1600;

/**
 * Converts any image the browser can read (jpg, png, webp, gif, avif…) to a JPEG data URL
 * of reasonable size. PDF only embeds jpg and png, so everything is normalised here.
 */
export async function imageToJpegDataUrl(blob: Blob): Promise<string> {
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Не удалось подготовить изображение.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", 0.88);
  } finally {
    bitmap.close();
  }
}

let counter = 0;
export function newImageId() {
  counter += 1;
  return `img-${Date.now()}-${counter}`;
}

/** Reads files chosen, dropped or pasted by the user. Non-images are skipped; failures are listed. */
export async function filesToImages(files: File[]): Promise<{ images: OfferImage[]; failed: string[] }> {
  const images: OfferImage[] = [];
  const failed: string[] = [];
  for (const file of files) {
    if (!file.type.startsWith("image/")) continue;
    try {
      images.push({ id: newImageId(), name: file.name || "Изображение", dataUrl: await imageToJpegDataUrl(file) });
    } catch {
      failed.push(file.name || "Изображение");
    }
  }
  return { images, failed };
}

export async function urlToImage(url: string, name: string): Promise<OfferImage> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Фото недоступно.");
  return { id: newImageId(), name, dataUrl: await imageToJpegDataUrl(await response.blob()) };
}
