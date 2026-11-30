# DSC QR Maker

Een QR-code maker in de DSC-huisstijl. Alles draait in de browser: er gaat geen
inhoud naar een server, dus wifi-wachtwoorden en contactgegevens blijven op je eigen apparaat.

## Wat kan het

- **Inhoudstypes:** link, tekst, wifi (WPA/WEP/open, verborgen netwerk), e-mail
  (met onderwerp en bericht), telefoon, SMS en contactkaart (vCard 3.0).
- **Stijl:** eigen kleuren voor code, hoeken en achtergrond, transparante achtergrond,
  blokjes vierkant/afgerond/stippen, hoeken vierkant/afgerond/rond, snelle kleuren.
- **Logo in het midden:** het DSC-icoon of een eigen afbeelding. Met een logo staat
  de foutcorrectie automatisch op H (30%), zodat de code leesbaar blijft.
- **Scancheck:** na elke wijziging leest de app de code zelf terug (jsQR) en laat zien
  of hij precies je inhoud teruggeeft. Plus waarschuwingen bij weinig contrast,
  een lichte code op donkere achtergrond of een te smalle witrand.
- **Exporteren:** PNG (512 – 4096 px), SVG (scherp op elk formaat, voor drukwerk)
  of direct kopiëren naar het klembord.
- **Tweetalig** (standaard Engels, met een NL-knop) en licht/donker thema. Stijlinstellingen worden onthouden,
  ingevulde inhoud bewust niet.

## Ontwikkelen

```powershell
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + productiebuild naar dist/
```

## Deployen (Firebase Hosting)

```powershell
npm run build
firebase deploy --only hosting --account HBLegandary@live.nl
```

## Techniek

- Vite + TypeScript, geen framework.
- [`qrcode`](https://www.npmjs.com/package/qrcode) doet alleen de codering (tekst → bitmatrix);
  het tekenen gebeurt zelf in `src/qr.ts`, zodat vormen, kleuren en logo-uitsparing
  in één SVG zitten waar zowel de PNG als de SVG-download uit komt.
- Uitlijnpatronen (de kleine vierkantjes vanaf versie 2) worden altijd massief getekend;
  als losse stippen worden ze door scanners slecht herkend.
- [`jsQR`](https://www.npmjs.com/package/jsqr) voor de scancheck, pas geladen bij de eerste check.

## Mappen

| Pad | Inhoud |
| --- | --- |
| `src/qr.ts` | Bitmatrix → SVG (vormen, hoeken, uitlijnpatronen, logo) |
| `src/payload.ts` | Tekstformaten per inhoudstype (WIFI:, mailto:, vCard, …) |
| `src/export.ts` | PNG/SVG-download en klembord |
| `src/scan.ts` | Scancheck met jsQR |
| `src/i18n.ts` | Teksten NL/EN |
| `src/main.ts` | UI, state en live voorbeeld |
