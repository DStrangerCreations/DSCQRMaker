// App wiring: state, form rendering, live preview, warnings and export buttons.
import "./style.css";
import dscLogo from "./assets/dsc-icoon.svg?inline";
import { applyI18n, getLang, initLang, setLang, t, type Lang } from "./i18n";
import { buildPayload, FIELDS, type Fields, type Kind } from "./payload";
import { renderQr, type DotStyle, type Ecc, type EyeStyle, type QrResult } from "./qr";
import { copyPng, download, fileName, svgToPng } from "./export";
import { scanCheck } from "./scan";

type LogoMode = "none" | "dsc" | "own";

interface Settings {
  kind: Kind;
  fg: string;
  bg: string;
  eyeColor: string;
  transparent: boolean;
  dot: DotStyle;
  eye: EyeStyle;
  ecc: Ecc;
  margin: number;
  logo: LogoMode;
  logoScale: number;
  size: number;
}

const DEFAULTS: Settings = {
  kind: "url", fg: "#0070C4", bg: "#ffffff", eyeColor: "#10121c", transparent: false,
  dot: "rounded", eye: "rounded", ecc: "M", margin: 3, logo: "none", logoScale: 0.22, size: 1024,
};

const PRESETS: { fg: string; eye: string; bg: string }[] = [
  { fg: "#0070C4", eye: "#10121c", bg: "#ffffff" }, // DSC blue
  { fg: "#10121c", eye: "#10121c", bg: "#ffffff" }, // classic
  { fg: "#10121c", eye: "#0070C4", bg: "#FFD21F" }, // DSC yellow
  { fg: "#0090F8", eye: "#0090F8", bg: "#ffffff" }, // bright blue
  { fg: "#0b0d1a", eye: "#0090F8", bg: "#FFF4C2" }, // cream
];
// Every preset is dark-on-light on purpose: inverted codes fail in many camera apps.

const KINDS = Object.keys(FIELDS) as Kind[];
const STORE = "dscqr.settings";

// Only style settings are remembered. Field values (Wi-Fi passwords, contact
// details) are deliberately kept in memory only.
let S: Settings = { ...DEFAULTS };
try { S = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE) ?? "{}") }; } catch { /* storage blocked */ }
if (S.logo === "own") S.logo = "none"; // the uploaded image itself is not persisted
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch { /* storage blocked */ } };

const values: Record<Kind, Fields> = Object.fromEntries(KINDS.map((k) => [k, {}])) as Record<Kind, Fields>;
values.url.url = "https://dstrangercreations.nl";
values.wifi.security = "WPA";
let ownLogo: string | null = null;
let current: { payload: string; qr: QrResult } | null = null;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------- content type tabs + fields ----------

function renderTabs() {
  const box = $("kinds");
  box.replaceChildren(
    ...KINDS.map((k) => {
      const b = document.createElement("button");
      b.type = "button";
      b.role = "tab";
      b.dataset.i18n = `kind.${k}`;
      b.setAttribute("aria-selected", String(k === S.kind));
      b.onclick = () => { S.kind = k; save(); renderTabs(); renderFields(); update(); };
      return b;
    }),
  );
  applyI18n(box);
}

function renderFields() {
  const box = $("fields");
  const v = values[S.kind];
  box.replaceChildren(
    ...FIELDS[S.kind].map(([name, type]) => {
      const wrap = document.createElement("label");
      wrap.className = "field" + (type === "textarea" || type === "url" || name === "address" ? " wide" : "");
      const cap = document.createElement("span");
      cap.dataset.i18n = `f.${name}`;
      let input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

      if (type === "textarea") {
        input = document.createElement("textarea");
        if (name === "text") input.dataset.i18nPh = "f.text.ph";
      } else if (type === "select") {
        input = document.createElement("select");
        for (const [val, label] of [["WPA", "WPA / WPA2 / WPA3"], ["WEP", "WEP"], ["none", ""]]) {
          const o = new Option(label, val);
          if (val === "none") o.dataset.i18n = "f.security.none";
          input.add(o);
        }
      } else {
        input = document.createElement("input");
        input.type = type;
        if (type === "url") input.dataset.i18nPh = "f.url.ph";
        if (type === "tel") input.dataset.i18nPh = "f.phone.ph";
      }

      if (type === "checkbox") {
        wrap.className = "field check wide";
        (input as HTMLInputElement).checked = v[name] === "true";
        input.onchange = () => { v[name] = String((input as HTMLInputElement).checked); update(); };
        wrap.append(input, cap);
        return wrap;
      }

      input.name = name;
      input.value = v[name] ?? "";
      input.autocomplete = "off";
      input.oninput = () => { v[name] = input.value; update(); };
      if (type === "url" || type === "email") input.spellcheck = false;

      if (type === "password") {
        // Show/hide toggle: people usually copy a Wi-Fi password from the router sticker.
        const pw = document.createElement("div");
        pw.className = "pw";
        const eye = document.createElement("button");
        eye.type = "button";
        const sync = () => (eye.textContent = (input as HTMLInputElement).type === "password" ? "👁" : "✕");
        eye.onclick = () => { (input as HTMLInputElement).type = (input as HTMLInputElement).type === "password" ? "text" : "password"; sync(); };
        sync();
        pw.append(input, eye);
        wrap.append(cap, pw);
      } else {
        wrap.append(cap, input);
      }
      return wrap;
    }),
  );
  applyI18n(box);
}

// ---------- style controls ----------

function bindSeg<K extends keyof Settings>(id: string, key: K, after?: () => void) {
  const box = $(id);
  box.querySelectorAll<HTMLButtonElement>("button").forEach((b) => {
    b.onclick = () => { (S as unknown as Record<string, string>)[key] = b.dataset.v!; save(); syncControls(); after?.(); update(); };
  });
}

function syncControls() {
  for (const id of ["dot", "eye", "logo", "ecc"] as const) {
    $(id).querySelectorAll<HTMLButtonElement>("button").forEach((b) => {
      const v = S[id as keyof Settings];
      b.setAttribute("aria-pressed", String(b.dataset.v === v));
    });
  }
  // A logo forces error correction H, so the other levels are locked meanwhile.
  const locked = S.logo !== "none";
  $("ecc").querySelectorAll<HTMLButtonElement>("button").forEach((b) => {
    b.disabled = locked && b.dataset.v !== "H";
    if (locked) b.setAttribute("aria-pressed", String(b.dataset.v === "H"));
  });
  $("eccHelp").textContent = t(locked ? "s.ecc.locked" : "s.ecc.help");
  $("logoScaleRow").hidden = !locked;

  ($<HTMLInputElement>("fg")).value = S.fg;
  ($<HTMLInputElement>("bg")).value = S.bg;
  ($<HTMLInputElement>("eyeColor")).value = S.eyeColor;
  ($<HTMLInputElement>("bg")).disabled = S.transparent;
  ($<HTMLInputElement>("transparent")).checked = S.transparent;
  ($<HTMLInputElement>("margin")).value = String(S.margin);
  $("marginOut").textContent = String(S.margin);
  ($<HTMLInputElement>("logoScale")).value = String(S.logoScale);
  $("logoScaleOut").textContent = Math.round(S.logoScale * 100) + "%";
  ($<HTMLSelectElement>("size")).value = String(S.size);
}

function bindControls() {
  bindSeg("dot", "dot");
  bindSeg("eye", "eye");
  bindSeg("ecc", "ecc");
  bindSeg("logo", "logo", () => {
    if (S.logo === "own" && !ownLogo) $<HTMLInputElement>("logoFile").click();
  });
  // Clicking "own" again while it is active lets you pick a different image.
  $("logo").querySelector<HTMLButtonElement>('[data-v="own"]')!.addEventListener("click", () => {
    if (ownLogo) $<HTMLInputElement>("logoFile").click();
  });

  $<HTMLInputElement>("logoFile").onchange = async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) ownLogo = await readLogo(file);
    if (!ownLogo) S.logo = "none";
    syncControls();
    update();
  };
  // Closing the picker without a file falls back to "no logo".
  $<HTMLInputElement>("logoFile").addEventListener("cancel", () => {
    if (!ownLogo) { S.logo = "none"; syncControls(); update(); }
  });

  for (const id of ["fg", "bg", "eyeColor"] as const) {
    $<HTMLInputElement>(id).oninput = (e) => { S[id] = (e.target as HTMLInputElement).value; save(); update(); };
  }
  $<HTMLInputElement>("transparent").onchange = (e) => { S.transparent = (e.target as HTMLInputElement).checked; save(); syncControls(); update(); };
  $<HTMLInputElement>("margin").oninput = (e) => { S.margin = +(e.target as HTMLInputElement).value; save(); syncControls(); update(); };
  $<HTMLInputElement>("logoScale").oninput = (e) => { S.logoScale = +(e.target as HTMLInputElement).value; save(); syncControls(); update(); };
  $<HTMLSelectElement>("size").onchange = (e) => { S.size = +(e.target as HTMLSelectElement).value; save(); };

  $("presets").replaceChildren(
    ...PRESETS.map((p) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "preset";
      b.style.background = p.bg;
      b.title = `${p.fg} / ${p.bg}`;
      const dot = document.createElement("span");
      dot.style.background = p.fg;
      b.append(dot);
      b.onclick = () => { S.fg = p.fg; S.eyeColor = p.eye; S.bg = p.bg; S.transparent = false; save(); syncControls(); update(); };
      return b;
    }),
  );

  $("reset").onclick = () => { S = { ...DEFAULTS, kind: S.kind }; save(); syncControls(); update(); };
}

/** Read an uploaded logo as a data URL; raster images are scaled down to keep the SVG small. */
async function readLogo(file: File): Promise<string | null> {
  const url = await new Promise<string>((ok) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.readAsDataURL(file);
  });
  if (file.type === "image/svg+xml") return url;
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const max = 512;
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/png");
  } catch {
    return null;
  }
}

// ---------- colour checks ----------

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

function warnings(payload: string): string[] {
  const w: string[] = [];
  if (S.transparent) w.push("warn.transparent");
  else {
    if (luminance(S.fg) > luminance(S.bg) || luminance(S.eyeColor) > luminance(S.bg)) w.push("warn.inverted");
    else if (Math.min(contrast(S.fg, S.bg), contrast(S.eyeColor, S.bg)) < 3) w.push("warn.contrast");
  }
  if (S.margin < 2) w.push("warn.margin");
  if (S.kind === "url") {
    try {
      const u = new URL(payload);
      if (/^https?:$/.test(u.protocol) && !u.hostname.includes(".") && u.hostname !== "localhost") w.push("warn.url");
    } catch { w.push("warn.url"); }
  }
  return w;
}

// ---------- render loop ----------

let pending = false;
let scanTimer = 0;
let scanToken = 0;

/** Coalesce several state changes in one tick into a single redraw. */
function update() {
  if (pending) return;
  pending = true;
  queueMicrotask(() => { pending = false; draw(); });
}

function draw() {
  const payload = buildPayload(S.kind, values[S.kind]);
  const stage = $("stage");
  const list = $("warnings");
  const scan = $("scan");
  stage.classList.remove("err");
  list.replaceChildren();
  current = null;

  const logo = S.logo === "dsc" ? dscLogo : S.logo === "own" ? ownLogo : null;
  if (!payload) {
    stage.innerHTML = `<p class="empty">${t("empty")}</p>`;
    $("info").textContent = "";
    scan.hidden = true;
    setExport(false);
    return;
  }

  let qr: QrResult;
  try {
    qr = renderQr(payload, S.ecc, {
      fg: S.fg, bg: S.bg, eyeColor: S.eyeColor, transparent: S.transparent,
      dot: S.dot, eye: S.eye, margin: S.margin, logo, logoScale: S.logoScale,
    });
  } catch {
    stage.classList.add("err");
    stage.innerHTML = `<p class="empty">${t("too.long")}</p>`;
    $("info").textContent = "";
    scan.hidden = true;
    setExport(false);
    return;
  }

  current = { payload, qr };
  stage.innerHTML = qr.svg;
  const chars = [...payload].length;
  $("info").textContent = `${t("info.version")} ${qr.version} · ${qr.modules}×${qr.modules} · ECC ${qr.ecc} · ${chars} ${t("info.chars")}`;
  for (const k of warnings(payload)) {
    const li = document.createElement("li");
    li.textContent = t(k);
    list.append(li);
  }
  setExport(true);

  // Debounced scan check; a token drops results of codes that changed meanwhile.
  scan.hidden = false;
  scan.dataset.s = "busy";
  $("scanText").textContent = t("scan.busy");
  clearTimeout(scanTimer);
  const token = ++scanToken;
  scanTimer = window.setTimeout(async () => {
    let res: string;
    try { res = await scanCheck(qr.svg, payload, qr.modules, S.margin); } catch { res = "bad"; }
    if (token !== scanToken) return;
    scan.dataset.s = res;
    $("scanText").textContent = t(`scan.${res}`);
  }, 300);
}

function setExport(on: boolean) {
  for (const id of ["dlPng", "dlSvg", "copy"]) $<HTMLButtonElement>(id).disabled = !on;
}

function bindExport() {
  $("dlPng").onclick = async () => {
    if (!current) return;
    download(await svgToPng(current.qr.svg, S.size), fileName(current.payload, "png"));
  };
  $("dlSvg").onclick = () => {
    if (!current) return;
    // Give the SVG real pixel dimensions matching the chosen size.
    const svg = current.qr.svg.replace(/width="\d+" height="\d+"/, `width="${S.size}" height="${S.size}"`);
    download(new Blob([svg], { type: "image/svg+xml" }), fileName(current.payload, "svg"));
  };
  $("copy").onclick = async () => {
    if (!current) return;
    const b = $<HTMLButtonElement>("copy");
    const ok = await copyPng(current.qr.svg, S.size);
    b.textContent = t(ok ? "copied" : "copy.fail");
    setTimeout(() => (b.textContent = t("copy")), ok ? 1600 : 3500);
  };
}

// ---------- language + theme ----------

function bindChrome() {
  const langBox = $("lang");
  const syncLang = () =>
    langBox.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === getLang())));
  langBox.querySelectorAll<HTMLButtonElement>("button").forEach((b) => {
    b.onclick = () => { setLang(b.dataset.lang as Lang); applyI18n(); syncLang(); syncControls(); update(); };
  });
  syncLang();

  const root = document.documentElement;
  let theme: string | null = null;
  try { theme = localStorage.getItem("dscqr.theme"); } catch { /* storage blocked */ }
  if (theme) root.dataset.theme = theme;
  $("theme").onclick = () => {
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
    try { localStorage.setItem("dscqr.theme", root.dataset.theme); } catch { /* storage blocked */ }
  };
}

// ---------- boot ----------

initLang();
renderTabs();
renderFields();
bindControls();
bindExport();
bindChrome();
applyI18n();
syncControls();
update();
