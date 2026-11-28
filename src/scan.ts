// Scan check: decode the rendered code with jsQR and compare it with the input.
// Styling (colours, dots, logo) can silently break a code; this catches that
// before someone prints 500 flyers. jsQR is loaded lazily on the first check.
import { svgToCanvas } from "./export";

export type ScanResult = "ok" | "bad" | "mismatch";

type JsQR = typeof import("jsqr").default;
let jsqr: Promise<JsQR> | null = null;

export async function scanCheck(svg: string, expected: string, modules: number, margin: number): Promise<ScanResult> {
  jsqr ??= import("jsqr").then((m) => m.default);
  const decode = await jsqr;
  // ~5 px per module is roughly what a phone camera sees at arm's length.
  // Transparent codes are judged on white, the most common surface.
  const px = Math.max(200, (modules + 2 * margin) * 5);
  const canvas = await svgToCanvas(svg, px, "#ffffff");
  const { data } = canvas.getContext("2d")!.getImageData(0, 0, px, px);
  // "dontInvert" mimics most camera apps, which only read dark-on-light codes.
  const res = decode(data, px, px, { inversionAttempts: "dontInvert" });
  if (!res) return "bad";
  return res.data === expected ? "ok" : "mismatch";
}
