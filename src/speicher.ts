// Lokale Ablage im Browser (localStorage). Nichts verlässt das Gerät.

import type { Werte } from './felder';
import { normalisieren, type Auftrag } from './typen';
import type { EinsatzauftragLogo } from './vordruck/index';

const SCHLUESSEL = 'tz-einsatzauftrag-v1';
const EINSTELLUNGEN = 'tz-einsatzauftrag-einstellungen';

export function neueId(): string {
  return crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 16) : Math.random().toString(36).slice(2, 18);
}

function lies(schluessel: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(schluessel) ?? 'null') as unknown;
  } catch {
    return null;
  }
}

function schreibe(schluessel: string, wert: unknown): void {
  try {
    localStorage.setItem(schluessel, JSON.stringify(wert));
  } catch (e) {
    throw new Error('Speichern nicht möglich (Speicher voll oder privater Modus). Bitte den Auftrag als PDF sichern. (' + String(e) + ')');
  }
}

export function alle(): Auftrag[] {
  const roh = lies(SCHLUESSEL);
  return Array.isArray(roh) ? roh.map(normalisieren).filter((a): a is Auftrag => !!a) : [];
}

export const hole = (id: string): Auftrag | null => alle().find((a) => a.id === id) ?? null;

export function speichere(...neu: Auftrag[]): void {
  const liste = alle();
  for (const a of neu) {
    a.geaendert = new Date().toISOString();
    const i = liste.findIndex((e) => e.id === a.id);
    if (i >= 0) liste[i] = a;
    else liste.push(a);
  }
  schreibe(SCHLUESSEL, liste);
}

export function loesche(id: string): void {
  schreibe(SCHLUESSEL, alle().filter((a) => a.id !== id));
}

export const leer = (werte: Werte = {}): Auftrag => ({ id: neueId(), werte, erstellt: new Date().toISOString() });

// ---------- Kopf und Schrift ----------

export interface Einstellungen {
  kennung: string;
  organisation: string;
  /** true: immer 10 pt statt automatisch 10 bis 8 pt */
  fest10: boolean;
  logo?: EinsatzauftragLogo | undefined;
}

export function einstellungen(): Einstellungen {
  const r = (lies(EINSTELLUNGEN) ?? {}) as Partial<Einstellungen>;
  const e: Einstellungen = {
    kennung: typeof r.kennung === 'string' ? r.kennung : '',
    organisation: typeof r.organisation === 'string' ? r.organisation : '',
    fest10: r.fest10 === true,
  };
  if (r.logo && typeof r.logo.daten === 'string' && r.logo.daten.startsWith('data:image/')) e.logo = r.logo;
  return e;
}

export const einstellungenSpeichern = (e: Einstellungen): void => schreibe(EINSTELLUNGEN, e);
