// Export helpers: rasterise the SVG to PNG, trigger downloads, copy to the clipboard.

/** Draw an SVG string onto a square canvas of `px` pixels. `under` paints a backdrop first. */
export async function svgToCanvas(svg: string, px: number, under?: string): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.decoding = "async";
  // A data URL (not a blob URL) keeps the nested logo <image> data URL working in every browser.
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext("2d")!;
  if (under) {
    ctx.fillStyle = under;
    ctx.fillRect(0, 0, px, px);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, px, px);
  return canvas;
}

export async function svgToPng(svg: string, px: number): Promise<Blob> {
  const canvas = await svgToCanvas(svg, px);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("toBlob failed"))), "image/png"));
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Copy a PNG to the clipboard. Returns false where the async clipboard API is missing. */
export async function copyPng(svg: string, px: number): Promise<boolean> {
  if (!("clipboard" in navigator) || typeof ClipboardItem === "undefined") return false;
  try {
    // Passing a promise keeps Safari's user-gesture requirement satisfied.
    await navigator.clipboard.write([new ClipboardItem({ "image/png": svgToPng(svg, px) })]);
    return true;
  } catch {
    return false;
  }
}

/** File name from the content, e.g. "qr-dscportfolio-web-app.png". */
export function fileName(payload: string, ext: string): string {
  const slug = payload
    .replace(/^[a-z]+:(\/\/)?/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `qr-${slug || "code"}.${ext}`;
}
