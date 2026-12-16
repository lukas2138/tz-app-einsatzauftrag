# Regeln für Änderungen an tz-app-einsatzauftrag

## Anleitung immer mitpflegen (verbindlich)

`anleitung.html` beschreibt die Nutzung und alle Möglichkeiten der App. **Bei jeder Änderung** an Funktionen,
Bedienung, Knopf- oder Feldbeschriftungen, Formaten, PDF-Ausgabe, Weitergabe/Einlesen, Tabellen, Grenzen oder Verhalten
**wird `anleitung.html` im selben Commit angepasst**. Die Anleitung darf nie etwas beschreiben, das es nicht (mehr) gibt,
und muss jede neue Funktion enthalten. Danach `README.md` auf Stimmigkeit prüfen.
`test/anleitung.test.ts` prüft, dass jeder Knopf der App in der Anleitung vorkommt.

Ausnahme: rein interne Änderungen ohne sichtbare Auswirkung (Refactoring, Tests, Build).

## Weitere Arbeitsweise

- Vom Nutzer im Chat genannte Issues als GitHub-Issue im Repo anlegen und mit `Fixes #n` im Commit schließen.
- Sprache in Oberfläche, Anleitung, Commits und Issues: Deutsch. Layout wie tz-app-einsatztagebuch.
- `npm run build` (Typprüfung + Tests + Build) muss vor dem Push durchlaufen.
- Link und QR-Code verwenden die feste Adresse `https://einsatzauftrag.tz-lehrte.de/` (`src/codec.ts`, `APP_ADRESSE`).
- Grundsätze der App: Daten bleiben lokal; Einlesen überschreibt nie einen vorhandenen Auftrag; Text in den Abschnitten
  wird in der PDF nie abgeschnitten; kein THW-Zeichen im Repository.
- Felder, Tabellenspalten und Einlesen kommen aus `src/felder.ts`; `data-feld` in `index.html` verweist darauf.
- Schnittstelle zur App Einsatztagebuch (`tz-app-einsatztagebuch`, Issue #3), Aufbau wie in tz-app-meldung (`src/etb.ts`):
  `tz-etb-bereit` → `tz-einsatzauftrag` { name, pdf } → `tz-etb-ergebnis`, neuer Tab über `#einsatzauftrag-empfang`,
  offene Tabs über das iframe `bruecke.html`. Das ETB liest die Daten aus dem PDF-Eintrag `einsatzauftrag:v1:` und die
  Feldnamen aus `src/felder.ts` – Änderungen dort in `src/einsatzauftrag.ts` des ETB nachziehen.
- Verbindung zu einem Einsatztagebuch auf einem anderen Gerät (Issue #4): `src/kopplung.ts` (Technik, gleichlautend in
  tz-app-einsatztagebuch, tz-app-meldung, tz-app-einsatzauftrag, tz-app-atemschutzueberwachung und tz-app-abstuetzen, samt
  `test/kopplung.test.ts`) und `src/geraete.ts` (Bedienung, gleichlautend in den vier sendenden Apps). Änderungen überall
  nachziehen, sonst verstehen sich die Apps nicht mehr. `VITE_PEER_SERVER` muss in allen Apps gleich sein.
- Kopplung ohne Internet (Issue #5): `src/offline.ts` (Code und Leitung), `src/codeaustausch.ts` (QR-Code, Datei, Kamera, Handscanner),
  `src/qrleser.ts` und `test/offline.test.ts`, ebenfalls gleichlautend in allen fünf Apps. Ändert sich der Aufbau des Codes, die Ziffer im
  Kennzeichen (`TKA1`/`TKB1`) erhöhen. `public/sw.js` ist bis auf den Namen des Zwischenspeichers in allen fünf gleich; was die
  Übergabe braucht, muss ohne Netz verfügbar sein (nicht erst bei Bedarf laden).

## Herkunft und Lizenz (EUPL-1.2)

- `src/vordruck/` ist unverändert aus `wattnpapa/einsatzauftrag` übernommen. Wird dort etwas geändert, den Vermerk
  „Unverändert“ im Dateikopf durch „Geändert am …“ ersetzen. Copyright-Vermerke und `LICENSE` nie entfernen.
- Das Datenformat von Link (`#a=`) und PDF (`einsatzauftrag:v1:`) ist mit einsatzauftrag.app austauschbar – nicht ohne Not ändern.
