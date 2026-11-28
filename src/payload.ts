// Builds the text that goes into the QR code for each content type.
// These are the de-facto formats phone camera apps recognise
// (MECARD-style WIFI:, mailto:, tel:, SMSTO:, vCard 3.0).

export type Kind = "url" | "text" | "wifi" | "email" | "tel" | "sms" | "vcard";

export type Fields = Record<string, string>;

/** Field definitions per kind: [field name, input type]. Labels live in i18n.ts. */
export const FIELDS: Record<Kind, [string, string][]> = {
  url: [["url", "url"]],
  text: [["text", "textarea"]],
  wifi: [["ssid", "text"], ["password", "password"], ["security", "select"], ["hidden", "checkbox"]],
  email: [["to", "email"], ["subject", "text"], ["body", "textarea"]],
  tel: [["phone", "tel"]],
  sms: [["phone", "tel"], ["message", "textarea"]],
  vcard: [
    ["first", "text"], ["last", "text"], ["org", "text"], ["title", "text"],
    ["phone", "tel"], ["email", "email"], ["website", "url"], ["address", "text"],
  ],
};

/** Backslash-escape characters that are special in WIFI: and vCard values. */
const esc = (v: string, chars: string) =>
  v.replace(new RegExp(`[\\\\${chars.replace(/[\]\\^-]/g, "\\$&")}]`, "g"), (m) => "\\" + m);

/** Add https:// when the user typed a bare domain like "dsc.nl/abc". */
export function normaliseUrl(v: string): string {
  const t = v.trim();
  if (!t) return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return t; // already has a scheme (https:, mailto:, …)
  return "https://" + t;
}

const phone = (v: string) => v.replace(/[^\d+]/g, "");

/** Returns the QR payload, or "" when the required fields are still empty. */
export function buildPayload(kind: Kind, f: Fields): string {
  const g = (k: string) => (f[k] ?? "").trim();
  switch (kind) {
    case "url":
      return normaliseUrl(g("url"));
    case "text":
      return f.text ?? "";
    case "wifi": {
      if (!g("ssid")) return "";
      const sec = g("security") || "WPA";
      let s = `WIFI:T:${sec === "none" ? "nopass" : sec};S:${esc(g("ssid"), ';,:"')};`;
      if (sec !== "none") s += `P:${esc(f.password ?? "", ';,:"')};`;
      if (f.hidden === "true") s += "H:true;";
      return s + ";";
    }
    case "email": {
      if (!g("to")) return "";
      const q = new URLSearchParams();
      if (g("subject")) q.set("subject", g("subject"));
      if (g("body")) q.set("body", f.body ?? "");
      // URLSearchParams encodes spaces as "+", which mail apps show literally.
      const qs = q.toString().replace(/\+/g, "%20");
      return `mailto:${g("to")}${qs ? "?" + qs : ""}`;
    }
    case "tel":
      return g("phone") ? `tel:${phone(g("phone"))}` : "";
    case "sms":
      return g("phone") ? `SMSTO:${phone(g("phone"))}:${f.message ?? ""}` : "";
    case "vcard": {
      if (!g("first") && !g("last") && !g("org")) return "";
      const v = (k: string) => esc(g(k), ";,");
      const lines = [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `N:${v("last")};${v("first")};;;`,
        `FN:${[g("first"), g("last")].filter(Boolean).join(" ") || g("org")}`,
      ];
      if (g("org")) lines.push(`ORG:${v("org")}`);
      if (g("title")) lines.push(`TITLE:${v("title")}`);
      if (g("phone")) lines.push(`TEL;TYPE=CELL:${phone(g("phone"))}`);
      if (g("email")) lines.push(`EMAIL:${g("email")}`);
      if (g("website")) lines.push(`URL:${normaliseUrl(g("website"))}`);
      if (g("address")) lines.push(`ADR:;;${v("address")};;;;`);
      lines.push("END:VCARD");
      return lines.join("\r\n");
    }
  }
}
