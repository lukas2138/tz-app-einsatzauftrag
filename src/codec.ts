// Weitergabe von Einsatzaufträgen über Link, QR-Code, PDF und Sicherungsdatei.
//   #a=…           kompletter Auftrag
//   #q=ID.i.n.…    Teil i von n – falls ein Auftrag nicht in einen QR-Code passt
// Der Teil hinter „#“ wird vom Browser nicht an den Server geschickt – die Daten bleiben beim Nutzer.
//
// Das Datenformat (JSON { v, auftraege } → deflate → base64url) und der PDF-Eintrag „einsatzauftrag:v1:…“ sind
// dieselben wie in https://github.com/wattnpapa/einsatzauftrag (web/src/austausch.ts, EUPL-1.2). PDFs und Links
// lassen sich deshalb in beiden Apps einlesen.

import { Inflate, deflateSync, strFromU8, strToU8 } from 'fflate';
import { FELDER, hatInhalt, type Werte } from './felder';
import { normalisieren, type Auftrag } from './typen';

export const FASSUNG = 1;
/** Kennung vor den Daten in den PDF-Metadaten (Eintrag „Keywords“). */
export const PDF_KENNUNG = `einsatzauftrag:v${FASSUNG}:`;
/** Obergrenze des entpackten Inhalts, damit ein präparierter Link den Browser nicht überlastet. */
const HOECHSTENS_BYTES = 4 * 1024 * 1024;
const BESCHAEDIGT = 'Die Auftragsdaten sind beschädigt oder unvollständig.';

export function b64url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function vonB64url(str: string): Uint8Array {
  return Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), (z) => z.charCodeAt(0));
}

/** Nur bekannte, ausgefüllte Felder in der Reihenfolge des Vordrucks. */
export function bereinigt(werte: Readonly<Record<string, unknown>>): Werte {
  const r: Werte = {};
  for (const f of FELDER) {
    const w = werte[f.schluessel];
    if (typeof w === 'string' && w.trim() !== '') r[f.schluessel] = w;
  }
  return r;
}

export function packen(auftraege: readonly Werte[]): string {
  return b64url(deflateSync(strToU8(JSON.stringify({ v: FASSUNG, auftraege: auftraege.map(bereinigt) })), { level: 9 }));
}

function aufblasen(daten: Uint8Array): Uint8Array {
  const teile: Uint8Array[] = [];
  let laenge = 0;
  let ende = false;
  const strom = new Inflate((teil, letzter) => {
    laenge += teil.length;
    if (laenge > HOECHSTENS_BYTES) throw new Error(BESCHAEDIGT);
    teile.push(teil);
    ende = letzter;
  });
  for (let i = 0; i < daten.length; i += 4096) strom.push(daten.subarray(i, i + 4096), i + 4096 >= daten.length);
  if (!ende) throw new Error(BESCHAEDIGT);
  const ganz = new Uint8Array(laenge);
  let stelle = 0;
  for (const t of teile) {
    ganz.set(t, stelle);
    stelle += t.length;
  }
  return ganz;
}

export function entpacken(str: string): Werte[] {
  let o: unknown;
  try {
    o = JSON.parse(strFromU8(aufblasen(vonB64url(str))));
  } catch {
    throw new Error(BESCHAEDIGT);
  }
  const r = (o ?? {}) as { v?: unknown; auftraege?: unknown };
  if (typeof r.v !== 'number' || !Array.isArray(r.auftraege)) throw new Error(BESCHAEDIGT);
  if (r.v > FASSUNG) throw new Error('Die Daten stammen aus einer neueren Fassung der App. Bitte die Seite neu laden und noch einmal einlesen.');
  const liste = r.auftraege.filter((a): a is Record<string, unknown> => !!a && typeof a === 'object').map(bereinigt).filter(hatInhalt);
  if (!liste.length) throw new Error('Die Daten enthalten keinen ausgefüllten Einsatzauftrag.');
  return liste;
}

// ---------- Link und QR-Code ----------

/**
 * Feste Adresse der App in Link und QR-Code – unabhängig davon, unter welcher Adresse die App gerade läuft.
 * Eingelesen werden Codes mit jeder Adresse, maßgeblich ist nur der Teil hinter „#“.
 */
export const APP_ADRESSE = 'https://einsatzauftrag.tz-lehrte.de/';

export const linkFuer = (w: Werte): string => `${APP_ADRESSE}#a=${packen([w])}`;

/** Ab dieser Länge kürzen manche Messenger einen Link. */
export const LANGER_LINK = 8000;
/** Höchstlänge eines Links pro QR-Code – darüber wird der Code zu dicht, um ihn vom Bildschirm sicher zu lesen. */
export const QR_MAX_LAENGE = 1300;
const HOECHSTENS_TEILE = 500;

/** Passt alles in einen Code, ist es der #a=-Link, sonst mehrere #q=-Teile. */
export function qrInhalte(w: Werte): string[] {
  const einzeln = linkFuer(w);
  if (einzeln.length <= QR_MAX_LAENGE) return [einzeln];
  const daten = packen([w]);
  const kennung = Math.random().toString(36).slice(2, 8);
  const stueck = QR_MAX_LAENGE - (APP_ADRESSE.length + kennung.length + 14);
  const n = Math.ceil(daten.length / stueck);
  return Array.from({ length: n }, (_, i) => `${APP_ADRESSE}#q=${kennung}.${i + 1}.${n}.${daten.slice(i * stueck, (i + 1) * stueck)}`);
}

export interface Teil {
  kennung: string;
  i: number;
  n: number;
  daten: string;
}
export type Gelesen = { art: 'auftraege'; auftraege: Werte[] } | { art: 'teil'; teil: Teil };

/** Liest einen Link bzw. QR-Code-Inhalt. */
export function lesen(text: string): Gelesen {
  const t = text.trim();
  const a = t.match(/#a=([A-Za-z0-9_-]+)/);
  if (a?.[1]) return { art: 'auftraege', auftraege: entpacken(a[1]) };
  const q = t.match(/#q=([a-z0-9]+)\.(\d+)\.(\d+)\.([A-Za-z0-9_-]+)/);
  if (q?.[1] && q[4]) {
    const i = Number(q[2]);
    const n = Number(q[3]);
    if (i >= 1 && i <= n && n <= HOECHSTENS_TEILE) return { art: 'teil', teil: { kennung: q[1], i, n, daten: q[4] } };
  }
  throw new Error('Kein Einsatzauftrag-Code.');
}

/** Sammelt die Teile mehrteiliger QR-Codes; liefert den Auftrag, sobald alle Teile da sind. */
export class TeileSammler {
  private readonly teile = new Map<string, Map<number, Teil>>();

  hinzu(t: Teil): { auftraege?: Werte[]; vorhanden: number; n: number } {
    const m = this.teile.get(t.kennung) ?? new Map<number, Teil>();
    this.teile.set(t.kennung, m);
    m.set(t.i, t);
    if (m.size < t.n) return { vorhanden: m.size, n: t.n };
    this.teile.delete(t.kennung);
    const daten = Array.from({ length: t.n }, (_, i) => m.get(i + 1)?.daten ?? '').join('');
    return { auftraege: entpacken(daten), vorhanden: t.n, n: t.n };
  }
}

// ---------- PDF ----------

const latin1 = new TextDecoder('latin1');

/** Sind das die Bytes einer PDF? */
export const istPdf = (bytes: Uint8Array): boolean => latin1.decode(bytes.subarray(0, 1024)).includes('%PDF-');

/** Liest die Aufträge aus einer PDF dieser App (oder von einsatzauftrag.app). Bei mehreren Einträgen zählt der letzte. */
export function ausPdf(bytes: Uint8Array): Werte[] {
  const treffer = [...latin1.decode(bytes).matchAll(/einsatzauftrag:v\d+:([A-Za-z0-9_-]+)/g)].at(-1)?.[1];
  if (!treffer) {
    throw new Error('Diese PDF enthält keine Auftragsdaten. Einlesen lassen sich nur unveränderte PDFs aus dieser App – keine Scans und keine in einem anderen Programm neu gespeicherten PDFs.');
  }
  return entpacken(treffer);
}

// ---------- Sicherungsdatei (JSON) ----------

export const DATEI_FORMAT = 'tz-einsatzauftrag';

export function dateiInhalt(auftraege: readonly Auftrag[], zeitpunkt = new Date()): string {
  return JSON.stringify({
    format: DATEI_FORMAT,
    version: 1,
    exportiert: zeitpunkt.toISOString(),
    // „eingelesen“ ist nur ein lokaler Vermerk
    auftraege: auftraege.map(({ eingelesen: _e, ...a }) => a),
  });
}

export function dateiLesen(text: string): Werte[] {
  let o: unknown;
  try {
    o = JSON.parse(text);
  } catch {
    throw new Error('Diese Datei ist weder eine PDF noch eine Sicherungsdatei dieser App.');
  }
  const r = (o ?? {}) as { format?: unknown; auftraege?: unknown };
  if (r.format !== DATEI_FORMAT || !Array.isArray(r.auftraege)) throw new Error('Diese Datei ist keine Sicherungsdatei der App „Einsatzauftrag“.');
  const liste = r.auftraege.map(normalisieren).filter((a): a is Auftrag => !!a && hatInhalt(a.werte));
  if (!liste.length) throw new Error('Die Datei enthält keinen ausgefüllten Einsatzauftrag.');
  return liste.map((a) => a.werte);
}
