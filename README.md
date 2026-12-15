# DSC QR Maker

A QR code maker in the DSC house style. Everything runs in the browser: no content
goes to a server, so Wi-Fi passwords and contact details stay on your own device.

## What it does

- **Content types:** link, text, Wi-Fi (WPA/WEP/open, hidden network), email
  (with subject and message), phone, SMS and contact card (vCard 3.0).
- **Style:** custom colours for the code, corners and background, transparent background,
  square/rounded/dot modules, square/rounded/round corners, quick colours.
- **Logo in the middle:** the DSC icon or your own image. With a logo, error correction
  is automatically set to H (30%), so the code stays readable.
- **Scan check:** after every change the app reads the code back itself (jsQR) and shows
  whether it returns exactly your content. Plus warnings for low contrast,
  a light code on a dark background or a quiet zone that is too narrow.
- **Export:** PNG (512 – 4096 px), SVG (sharp at any size, for print)
  or copy straight to the clipboard.
- **Bilingual** (English by default, with an NL button) and a light/dark theme. Style settings are remembered,
  the content you enter deliberately is not.

## Development

```powershell
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production build to dist/
```

## Deploying (Firebase Hosting)

```powershell
npm run build
firebase deploy --only hosting --account HBLegandary@live.nl
```

## Tech

- Vite + TypeScript, no framework.
- [`qrcode`](https://www.npmjs.com/package/qrcode) only does the encoding (text → bit matrix);
  the drawing happens in `src/qr.ts`, so shapes, colours and the logo cut-out
  live in one SVG that both the PNG and the SVG download come from.
- Alignment patterns (the small squares from version 2 up) are always drawn solid;
  as separate dots, scanners recognise them poorly.
- [`jsQR`](https://www.npmjs.com/package/jsqr) for the scan check, only loaded at the first check.

## Folders

| Path | Contents |
| --- | --- |
| `src/qr.ts` | Bit matrix → SVG (shapes, corners, alignment patterns, logo) |
| `src/payload.ts` | Text formats per content type (WIFI:, mailto:, vCard, …) |
| `src/export.ts` | PNG/SVG download and clipboard |
| `src/scan.ts` | Scan check with jsQR |
| `src/i18n.ts` | Texts NL/EN |
| `src/main.ts` | UI, state and live preview |
