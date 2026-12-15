import { describe, expect, it } from 'vitest';
import { bezeichnung, dateiName, folgeauftrag, gleicher } from '../src/auftrag';
import { APP_ADRESSE, QR_MAX_LAENGE, TeileSammler, ausPdf, dateiInhalt, dateiLesen, entpacken, istPdf, lesen, linkFuer, packen, qrInhalte } from '../src/codec';
import { fuehrungText, fuehrungZeilen, type Werte } from '../src/felder';
import { pdfErzeugen, satz } from '../src/pdf';
import type { Auftrag } from '../src/typen';

const w: Werte = {
  absender: 'ZTr TZ OV Lehrte',
  einsatz: 'Hochwasser',
  laufendeNummer: '12',
  empfaenger: 'B-Gruppe',
  '1a': 'Pegel steigt – „kritisch“\nDeich nass',
  auftrag: 'Deich sichern',
  '3a': 'Schwerpunkt Süd',
  fuehrung: fuehrungText(['TMO 1\n\nEA Süd', 'Platz des Führers: GKW']),
  abgesandtAm: '15DEZ26',
  abgesandtUm: '1534',
  uebung: 'ja',
};
const a = (id: string, werte: Werte): Auftrag => ({ id, werte, erstellt: '2026-12-15T12:00:00.000Z' });
const kopf = { kennung: '', organisation: '', fest10: false };
/** schlecht komprimierbarer Text */
const lang = (n: number): string => {
  let x = 7;
  return Array.from({ length: n }, () => ((x = (x * 48271) % 2147483647), x.toString(36))).join(' ');
};

describe('Link und QR-Code', () => {
  it('gibt alle Felder unverändert weiter', () => {
    const link = linkFuer(w);
    expect(link.startsWith('https://einsatzauftrag.tz-lehrte.de/#a=')).toBe(true);
    expect(lesen(link)).toEqual({ art: 'auftraege', auftraege: [w] });
    expect(fuehrungZeilen(entpacken(packen([w]))[0]?.fuehrung ?? '')).toEqual(['TMO 1\n\nEA Süd', 'Platz des Führers: GKW']);
  });

  it('verteilt lange Aufträge auf mehrere Codes, Reihenfolge beliebig', () => {
    const gross = { ...w, '3b': lang(900) };
    const codes = qrInhalte(gross);
    expect(codes.length).toBeGreaterThan(2);
    expect(codes.every((c) => c.length <= QR_MAX_LAENGE && c.startsWith(APP_ADRESSE + '#q='))).toBe(true);
    const s = new TeileSammler();
    let fertig: Werte[] | undefined;
    for (const c of [...codes].reverse()) {
      const g = lesen(c);
      if (g.art === 'teil') fertig = s.hinzu(g.teil).auftraege ?? fertig;
    }
    expect(fertig).toEqual([gross]);
  });

  it('lehnt fremde, gekürzte und überlange Daten ab', () => {
    expect(() => lesen('https://meldung.tz-lehrte.de/#m=abc')).toThrow('Kein Einsatzauftrag-Code');
    expect(() => lesen(linkFuer({ ...w, '3b': lang(50) }).slice(0, -20))).toThrow('beschädigt');
    expect(() => entpacken(packen([{ auftrag: 'x'.repeat(5 * 1024 * 1024) }]))).toThrow('beschädigt');
    expect(() => lesen('#q=abc.1.999999.xx')).toThrow();
  });
});

describe('PDF', () => {
  it('trägt die Daten und lässt sich wieder einlesen, auch mit mehreren Aufträgen', () => {
    const zwei = { ...w, laufendeNummer: '13' };
    const bytes = new Uint8Array(pdfErzeugen([w, zwei], kopf));
    expect(istPdf(bytes)).toBe(true);
    expect(ausPdf(bytes)).toEqual([w, zwei]);
    expect(() => ausPdf(new TextEncoder().encode('%PDF-1.4 leer'))).toThrow('keine Auftragsdaten');
  });

  it('passt normal auf eine Seite und läuft bei langem Text weiter', () => {
    expect(satz(w, kopf).seiten).toHaveLength(1);
    expect(satz({ ...w, '3b': lang(2000) }, kopf).seiten.length).toBeGreaterThan(1);
  });
});

describe('Liste', () => {
  it('zählt auf die nächste freie Nummer im selben Einsatz', () => {
    const vorhanden = [a('1', w), a('2', { ...w, laufendeNummer: '13' }), a('3', { einsatz: 'Anderer', laufendeNummer: '14' })];
    const kopie = folgeauftrag(w, 'kopie', vorhanden);
    expect(kopie.laufendeNummer).toBe('14');
    expect(kopie.empfaenger).toBeUndefined();
    expect(kopie.auftrag).toBe('Deich sichern');
    const naechster = folgeauftrag(w, 'naechster', vorhanden);
    expect([naechster.auftrag, naechster['3a'], naechster.abgesandtUm]).toEqual([undefined, undefined, undefined]);
    expect(naechster['1a']).toBe(w['1a']);
    expect(folgeauftrag({ auftrag: 'x' }, 'kopie', []).laufendeNummer).toBeUndefined();
  });

  it('erkennt inhaltsgleiche Aufträge', () => {
    expect(gleicher({ ...w, '4g': ' ' }, [a('1', w)])?.id).toBe('1');
    expect(gleicher({ ...w, auftrag: 'anders' }, [a('1', w)])).toBeUndefined();
  });

  it('sichert und liest die Datei', () => {
    expect(dateiLesen(dateiInhalt([a('1', w)]))).toEqual([w]);
    expect(() => dateiLesen('{}')).toThrow('keine Sicherungsdatei');
    expect(() => dateiLesen('abc')).toThrow('weder eine PDF');
  });

  it('bildet Bezeichnung und Dateiname', () => {
    expect(bezeichnung(w)).toBe('Nr. 12 an B-Gruppe');
    expect(bezeichnung({})).toBe('Neuer Einsatzauftrag');
    expect(dateiName({ laufendeNummer: '1/2', empfaenger: 'EA Süd' }, '.pdf', '15DEZ26')).toBe('Einsatzauftrag_Nr1_2_EA_Süd_15DEZ26.pdf');
  });
});
