// Fachlogik: Bezeichnung, nächster Auftrag, Einlesen ohne Überschreiben.

import { bereinigt } from './codec';
import { auftragKopieren, hatInhalt, hochzaehlen, naechsterAuftrag, type Werte } from './felder';
import type { Auftrag } from './typen';

/** Kurzer Name für Liste und Meldungen, z. B. „Nr. 12 an B-Gruppe“. */
export function bezeichnung(w: Werte): string {
  const nr = w.laufendeNummer?.trim();
  const an = w.empfaenger?.trim();
  if (nr || an) return [nr ? `Nr. ${nr}` : '', an ? `an ${an}` : ''].filter(Boolean).join(' ');
  return w.einsatz?.trim() || w.auftrag?.trim().split('\n')[0]?.slice(0, 40) || 'Neuer Einsatzauftrag';
}

const gleicherEinsatz = (a: Werte, b: Werte): boolean => (a.einsatz ?? '').trim() === (b.einsatz ?? '').trim();

/**
 * Nummer des Folgeauftrags: hochgezählt, bis sie im selben Einsatz noch nicht vergeben ist.
 * Ohne Zahl in der Nummer bleibt sie unverändert.
 */
export function freieNummer(w: Werte, vorhandene: readonly Auftrag[]): string {
  const vergeben = new Set(vorhandene.filter((a) => gleicherEinsatz(a.werte, w)).map((a) => (a.werte.laufendeNummer ?? '').trim()));
  let nr = (w.laufendeNummer ?? '').trim();
  if (!/\d/.test(nr)) return nr;
  do nr = hochzaehlen(nr);
  while (vergeben.has(nr));
  return nr;
}

export function folgeauftrag(w: Werte, art: 'naechster' | 'kopie', vorhandene: readonly Auftrag[]): Werte {
  const neu = art === 'naechster' ? naechsterAuftrag(w) : auftragKopieren(w);
  const nr = freieNummer(w, vorhandene);
  if (nr) neu.laufendeNummer = nr;
  return neu;
}

const inhalt = (w: Werte): string => JSON.stringify(bereinigt(w));

/** Ein schon vorhandener Auftrag mit genau demselben Inhalt; sonst undefined. */
export function gleicher(w: Werte, vorhandene: readonly Auftrag[]): Auftrag | undefined {
  const i = inhalt(w);
  return vorhandene.find((a) => hatInhalt(a.werte) && inhalt(a.werte) === i);
}

/** Dateiname, z. B. „Einsatzauftrag_Nr12_B-Gruppe_15DEZ26.pdf“ */
export function dateiName(w: Werte, endung: string, datum: string): string {
  const teil = (t: string | undefined): string => (t ?? '').replace(/[^\p{L}\p{N}-]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 30);
  const nr = teil(w.laufendeNummer);
  return ['Einsatzauftrag', nr ? `Nr${nr}` : '', teil(w.empfaenger), datum].filter(Boolean).join('_') + endung;
}
