# TZ-App Einsatzauftrag

Web-App für den **Einsatzauftrag (Fb Fü 3)** – ausfüllen, als PDF ausgeben, per Link und QR-Code weitergeben.
Alles läuft im Browser, kein Login, kein Server, keine Cloud.

**Aufruf:** https://einsatzauftrag.tz-lehrte.de/ (GitHub Pages)

Grundlage ist [wattnpapa/einsatzauftrag](https://github.com/wattnpapa/einsatzauftrag) von Johannes Rudolph (EUPL-1.2);
Layout, Anleitung und QR-Code folgen [tz-app-einsatztagebuch](https://github.com/lukas2138/tz-app-einsatztagebuch).

## Funktionen

Die ausführliche Bedienungsanleitung steht in der App unter **„Anleitung“** (auf dem Handy „?“) (`anleitung.html`).
**Sie wird bei jeder Änderung der App mit angepasst** (siehe `CLAUDE.md`).

- **Vordruck Fb Fü 3** mit allen Feldern (1a–1c, 2, 3a–3c, 4a–4g, 5, Unterschrift, Abgesandt) und **Live-Vorschau**
- **PDF** (A4, Vektortext): Schrift automatisch 10 bis 8 pt, möglichst eine Seite, sonst Fortsetzungsseiten;
  die Eingaben stecken zusätzlich in den Metadaten, die PDF lässt sich wieder einlesen
- **Übung**: Wasserzeichen „ÜBUNG“ auf jeder Seite
- **Nächster Auftrag / Auftrag kopieren** mit hochgezählter lfd. Nr.
- **Weitergabe**: PDF teilen, Link (`#a=…`), QR-Code (mehrteilig `#q=…` bei langen Aufträgen), QR-Codes als PDF,
  Handy als QR-Scanner für den PC
- **Übergabe an das Einsatztagebuch** (`tz-app-einsatztagebuch`): „→ An ETB übergeben“ bereitet im ETB einen Eintrag mit der
  PDF als Anlage vor – in einem bereits geöffneten ETB-Tab (über `bruecke.html` des ETB), sonst in einem neuen Tab;
  auf anderen Geräten die PDF im ETB über „➤ Einsatzauftrag übernehmen“ einlesen
- **Verbindung zu einem anderen Gerät**: „⇆ Mit ETB verbinden“ koppelt die App über einen 6-stelligen Code mit dem Einsatztagebuch
  auf einem anderen PC (WebRTC über PeerJS, Internet nötig). „→ An ETB übergeben“ geht dann in dessen Posteingang.
  Ohne Internet, im selben WLAN: „Ohne Internet koppeln“ per QR-Code, Datei oder Handscanner in beide Richtungen.
- **Viele Aufträge** aus Excel (.xlsx) oder CSV, mit Vorlagen zum Herunterladen
- **Kopf und Schrift**: Kennung, Organisation, eigenes Logo, feste Schriftgröße
- Mehrere Einsatzaufträge in der Liste, Sicherung als Datei, helles/dunkles Layout, offline-fähig (PWA)

## Aufbau

TypeScript (strict) mit [Vite](https://vite.dev/), Tests mit Vitest. GitHub Actions baut bei jedem Push auf `main`
und veröffentlicht `dist/` auf GitHub Pages (`.github/workflows/pages.yml`).
In den Repository-Einstellungen muss unter *Settings → Pages → Source* „GitHub Actions“ gewählt und als
*Custom domain* `einsatzauftrag.tz-lehrte.de` eingetragen sein (DNS: CNAME `einsatzauftrag` → `lukas2138.github.io`).

| Pfad | Inhalt |
|---|---|
| `index.html`, `src/style.css` | Oberfläche (Design wie TZ-App Einsatztagebuch) |
| `anleitung.html` | Anleitung – bei jeder Änderung mitpflegen |
| `src/main.ts` | Bedienung |
| `src/vordruck/` | Satz und Zeichnung des Vordrucks (unverändert aus wattnpapa/einsatzauftrag) |
| `src/felder.ts` | Felder, Tabellenspalten, nächster Auftrag (aus wattnpapa/einsatzauftrag) |
| `src/csv.ts`, `src/excel.ts`, `src/logo.ts`, `src/vorschau.ts` | Tabellen, Logo, Vorschau (aus wattnpapa/einsatzauftrag) |
| `src/auftrag.ts` | Bezeichnung, freie Nummer, Erkennen gleicher Aufträge |
| `src/pdf.ts` | PDF mit jsPDF, Daten in den Metadaten |
| `src/codec.ts` | Link/QR-Kodierung, PDF und Sicherungsdatei lesen |
| `src/etb.ts` | Übergabe an das Einsatztagebuch (postMessage, wie in tz-app-meldung) |
| `src/kopplung.ts`, `src/geraete.ts` | Verbindung zum Einsatztagebuch auf einem anderen Gerät (PeerJS/WebRTC) |
| `src/offline.ts`, `src/codeaustausch.ts` | Kopplung ohne Internet: Code bauen/lesen, anzeigen und einlesen |
| `src/fernscanner.ts` | Handy als QR-Scanner für den PC (PeerJS/WebRTC) |
| `src/qr.ts`, `src/qrleser.ts` | QR-Code erzeugen und lesen |
| `src/speicher.ts`, `src/thema.ts`, `src/zeit.ts` | localStorage, hell/dunkel, Zeitformate |
| `test/` | Tests |

```bash
npm ci
npm run dev        # Entwicklungsserver
npm test           # Tests
npm run build      # Typprüfung + Tests + Build nach dist/
```

Für einen lokalen Test der ETB-Übergabe: `VITE_ETB_ADRESSE=http://localhost:5174/ npm run dev`.

## Lizenz

**EUPL-1.2**, siehe [LICENSE](LICENSE) – wie die Vorlage, Copyright (c) 2025-2026 Johannes Rudolph. Übernommene Dateien
sind im Dateikopf gekennzeichnet; bearbeitet für diese App am 15.12.2026.

Verwendete Pakete: jsPDF: MIT · ExcelJS: MIT · PeerJS: MIT · fflate: MIT · qrcode-generator (Kazuhiko Arase): MIT ·
jsQR (Cosmo Wolfe): Apache 2.0

Kein amtliches Angebot des THW; das THW-Zeichen ist nicht enthalten.
