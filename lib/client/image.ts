const OK = ["image/jpeg", "image/png", "image/webp"];

async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file);
  } catch {
    // Some browsers (e.g. Safari with HEIC) can only decode through an <img>
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

/**
 * Downscale/convert a screenshot in the browser so uploads stay small (Vercel body limit 4.5 MB)
 * and always arrive as JPEG/PNG/WebP (iPhone photos can be HEIC).
 */
export async function downscale(file: File, maxSide = 2000): Promise<Blob> {
  if (OK.includes(file.type) && file.size < 2_500_000) {
    // Still check dimensions cheaply; small files are usually fine as-is
    return file;
  }
  let src: ImageBitmap | HTMLImageElement;
  try {
    src = await decode(file);
  } catch {
    throw new Error("Can't read this image. Take a normal screenshot (PNG/JPG) and try again.");
  }
  const w0 = src.width;
  const h0 = src.height;
  const scale = Math.min(1, maxSide / Math.max(w0, h0));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w0 * scale);
  canvas.height = Math.round(h0 * scale);
  canvas.getContext("2d")!.drawImage(src, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Image conversion failed"))), "image/jpeg", 0.9),
  );
}
