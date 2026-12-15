// Ein gespeicherter Einsatzauftrag. Die Felder selbst (Werte) stehen in felder.ts.

import { FELDER, type Werte } from './felder';

export interface Auftrag {
  id: string;
  werte: Werte;
  erstellt: string;
  geaendert?: string;
  /** nur lokal: per Link, QR-Code oder Datei auf dieses Gerät gekommen */
  eingelesen?: boolean;
}

/** Bringt beliebige (z. B. eingelesene) Daten in die aktuelle Form. */
export function normalisieren(o: unknown): Auftrag | null {
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id || !r.werte || typeof r.werte !== 'object') return null;
  const roh = r.werte as Record<string, unknown>;
  const werte: Werte = {};
  for (const f of FELDER) {
    const w = roh[f.schluessel];
    if (typeof w === 'string' && w) werte[f.schluessel] = w;
  }
  const a: Auftrag = { id: r.id, werte, erstellt: typeof r.erstellt === 'string' ? r.erstellt : new Date().toISOString() };
  if (typeof r.geaendert === 'string') a.geaendert = r.geaendert;
  if (r.eingelesen === true) a.eingelesen = true;
  return a;
}
