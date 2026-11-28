// QR rendering engine.
// The `qrcode` package only does the encoding (text -> bit matrix). Drawing is
// done here so we control module shapes, finder-pattern ("eye") shapes, colours
// and a logo cut-out, and so PNG and SVG exports come from the exact same SVG.
import QRCode from "qrcode";

export type Ecc = "L" | "M" | "Q" | "H";
export type DotStyle = "square" | "rounded" | "dots";
export type EyeStyle = "square" | "rounded" | "circle";

export interface QrStyle {
  fg: string;
  bg: string;
  transparent: boolean;
  eyeColor: string;
  dot: DotStyle;
  eye: EyeStyle;
  /** Quiet zone in modules. The spec asks for 4; 2 still scans on most phones. */
  margin: number;
  /** Data URL of the centre logo, or null for none. */
  logo: string | null;
  /** Logo width as a fraction of the code width (0.15 – 0.3). */
  logoScale: number;
}

export interface QrResult {
  svg: string;
  version: number;
  modules: number;
  ecc: Ecc;
}

const EYE = 7; // finder patterns are always 7x7 modules

/** Encode `text` and render it as a standalone SVG string. Throws when the text is too long. */
export function renderQr(text: string, ecc: Ecc, s: QrStyle): QrResult {
  // A logo hides modules, so it needs the highest error correction (≈30% recoverable).
  const level: Ecc = s.logo ? "H" : ecc;
  const qr = QRCode.create(text, { errorCorrectionLevel: level });
  const n = qr.modules.size;
  const raw = qr.modules;

  // Logo cut-out, kept on the module grid and centred (same parity as n).
  let cut = 0;
  if (s.logo) {
    cut = Math.round(n * s.logoScale);
    if ((n - cut) % 2) cut += 1;
  }
  const cutStart = (n - cut) / 2;
  const inCut = (r: number, c: number) =>
    cut > 0 && r >= cutStart - 1 && r < cutStart + cut + 1 && c >= cutStart - 1 && c < cutStart + cut + 1;
  const inEye = (r: number, c: number) =>
    (r < EYE && c < EYE) || (r < EYE && c >= n - EYE) || (r >= n - EYE && c < EYE);

  // Alignment patterns (5x5, version 2+) are drawn solid like the eyes. Rendered
  // as loose dots they stop looking like a pattern and decoders lose their grip.
  // Centres hidden by the logo are skipped: those modules are excavated anyway.
  const align = alignmentCentres(qr.version, n).filter(([r, c]) => !inCut(r, c));
  const inAlign = (r: number, c: number) => align.some(([ar, ac]) => Math.abs(r - ar) <= 2 && Math.abs(c - ac) <= 2);

  // A module is drawn by the data layer only if it is dark and not covered by an eye, alignment pattern or the logo.
  const on = (r: number, c: number) =>
    r >= 0 && c >= 0 && r < n && c < n && raw.get(r, c) === 1 && !inEye(r, c) && !inAlign(r, c) && !inCut(r, c);

  let body = "";
  if (s.dot === "square") body = squarePath(n, on);
  else if (s.dot === "rounded") body = roundedPath(n, on);
  else body = dotsPath(n, on);

  const m = s.margin;
  const full = n + 2 * m;
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-m} ${-m} ${full} ${full}" width="${full * 10}" height="${full * 10}"${s.dot === "square" ? ' shape-rendering="crispEdges"' : ""}>`,
  );
  if (!s.transparent) parts.push(`<rect x="${-m}" y="${-m}" width="${full}" height="${full}" fill="${s.bg}"/>`);
  parts.push(`<path d="${body}" fill="${s.fg}"/>`);
  for (const [r, c] of [[0, 0], [0, n - EYE], [n - EYE, 0]] as const) parts.push(eye(c, r, s));
  for (const [r, c] of align) parts.push(alignment(c, r, s));

  if (s.logo) {
    const pad = 0.6;
    const x = cutStart - pad;
    const w = cut + 2 * pad;
    if (!s.transparent) parts.push(`<rect x="${x}" y="${x}" width="${w}" height="${w}" rx="${w * 0.18}" fill="${s.bg}"/>`);
    parts.push(
      `<image href="${s.logo}" x="${cutStart}" y="${cutStart}" width="${cut}" height="${cut}" preserveAspectRatio="xMidYMid meet"/>`,
    );
  }
  parts.push("</svg>");

  return { svg: parts.join(""), version: qr.version, modules: n, ecc: level };
}

type On = (r: number, c: number) => boolean;

/** Square modules, merged into horizontal runs to keep the path small and seam-free. */
function squarePath(n: number, on: On): string {
  let d = "";
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!on(r, c)) { c++; continue; }
      const start = c;
      while (c < n && on(r, c)) c++;
      d += `M${start} ${r}h${c - start}v1h${start - c}z`;
    }
  }
  return d;
}

/** "Liquid" modules: a corner is rounded only where both neighbours on that corner are empty. */
function roundedPath(n: number, on: On): string {
  const R = 0.5;
  let d = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!on(r, c)) continue;
      const N = on(r - 1, c), S = on(r + 1, c), W = on(r, c - 1), E = on(r, c + 1);
      const tl = !N && !W ? R : 0, tr = !N && !E ? R : 0, br = !S && !E ? R : 0, bl = !S && !W ? R : 0;
      const arc = (rad: number, x: number, y: number) => (rad ? `A${rad} ${rad} 0 0 1 ${x} ${y}` : `L${x} ${y}`);
      d +=
        `M${c + tl} ${r}H${c + 1 - tr}` + arc(tr, c + 1, r + tr) +
        `V${r + 1 - br}` + arc(br, c + 1 - br, r + 1) +
        `H${c + bl}` + arc(bl, c, r + 1 - bl) +
        `V${r + tl}` + arc(tl, c + tl, r) + "Z";
    }
  }
  return d;
}

/** Round dots, drawn as two half-circle arcs each so everything stays in one path. */
function dotsPath(n: number, on: On): string {
  const rad = 0.43;
  let d = "";
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (on(r, c)) {
        const cx = c + 0.5, cy = r + 0.5;
        d += `M${cx - rad} ${cy}a${rad} ${rad} 0 1 0 ${2 * rad} 0a${rad} ${rad} 0 1 0 ${-2 * rad} 0`;
      }
  return d;
}

/**
 * Centre coordinates of the alignment patterns for a version (ISO/IEC 18004, Annex E),
 * minus the three positions that overlap the finder patterns.
 */
function alignmentCentres(version: number, n: number): [number, number][] {
  if (version < 2) return [];
  const count = Math.floor(version / 7) + 2;
  const step = n === 145 ? 26 : Math.ceil((n - 13) / (2 * count - 2)) * 2;
  const pos = [n - 7];
  for (let i = 1; i < count - 1; i++) pos.push(pos[i - 1] - step);
  pos.push(6);
  pos.reverse();
  const out: [number, number][] = [];
  for (const r of pos)
    for (const c of pos) {
      const last = n - 7;
      if ((r === 6 && c === 6) || (r === 6 && c === last) || (r === last && c === 6)) continue;
      out.push([r, c]);
    }
  return out;
}

/** One alignment pattern (5x5 ring + centre module) around centre module (cx, cy), in the code colour. */
function alignment(cx: number, cy: number, s: QrStyle): string {
  const col = s.fg;
  if (s.eye === "circle") {
    return (
      `<circle cx="${cx + 0.5}" cy="${cy + 0.5}" r="2" fill="none" stroke="${col}" stroke-width="1"/>` +
      `<circle cx="${cx + 0.5}" cy="${cy + 0.5}" r="0.55" fill="${col}"/>`
    );
  }
  const rx = s.eye === "rounded" ? 1 : 0;
  return (
    `<rect x="${cx - 1.5}" y="${cy - 1.5}" width="4" height="4" rx="${rx}" fill="none" stroke="${col}" stroke-width="1"/>` +
    `<rect x="${cx}" y="${cy}" width="1" height="1" fill="${col}"/>`
  );
}

/** One finder pattern: a 7x7 ring with a 3x3 centre, at module position (x, y). */
function eye(x: number, y: number, s: QrStyle): string {
  const col = s.eyeColor;
  if (s.eye === "circle") {
    return (
      `<circle cx="${x + 3.5}" cy="${y + 3.5}" r="3" fill="none" stroke="${col}" stroke-width="1"/>` +
      `<circle cx="${x + 3.5}" cy="${y + 3.5}" r="1.5" fill="${col}"/>`
    );
  }
  const ro = s.eye === "rounded" ? 2 : 0; // outer ring radius
  const ri = s.eye === "rounded" ? 1 : 0; // inner square radius
  return (
    `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="${ro ? ro - 0.5 : 0}" fill="none" stroke="${col}" stroke-width="1"/>` +
    `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="${ri}" fill="${col}"/>`
  );
}
