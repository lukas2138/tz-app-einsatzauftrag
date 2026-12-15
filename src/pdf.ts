// PDF der Einsatzaufträge: Satz und Zeichnung aus src/vordruck, die Eingaben zusätzlich in den Metadaten.

import { jsPDF } from 'jspdf';
import { PDF_KENNUNG, packen } from './codec';
import { zuDaten, type Werte } from './felder';
import type { Einstellungen } from './speicher';
import { setzeEinsatzauftrag, zeichneEinsatzauftrag, type EinsatzauftragOptionen, type Einsatzauftragsatz } from './vordruck/index';

export function optionen(e: Einstellungen): EinsatzauftragOptionen {
  const o: EinsatzauftragOptionen = { fusszeile: 'TZ-App Einsatzauftrag', logo: e.logo, schriftgroesse: e.fest10 ? 10 : undefined };
  if (e.kennung.trim()) o.kennung = e.kennung.trim();
  if (e.organisation.trim()) o.organisation = e.organisation.trim();
  return o;
}

const neuePdf = (): jsPDF => new jsPDF({ unit: 'mm', format: 'a4', orientation: 'p', compress: true });

let messPdf: jsPDF | undefined;
/** Satz für Vorschau und Seitenzahl – dieselben Elemente wie in der PDF. */
export function satz(w: Werte, e: Einstellungen): Einsatzauftragsatz {
  messPdf ??= neuePdf();
  return setzeEinsatzauftrag(messPdf, zuDaten(w), optionen(e));
}

/** Alle Aufträge in einer PDF; jeder beginnt auf einer neuen Seite. */
export function pdfErzeugen(alle: readonly Werte[], e: Einstellungen): ArrayBuffer {
  const pdf = neuePdf();
  pdf.setProperties({
    title: alle.length === 1 ? 'Einsatzauftrag' : 'Einsatzaufträge',
    creator: 'TZ-App Einsatzauftrag',
    keywords: PDF_KENNUNG + packen(alle),
  });
  alle.forEach((w, i) => {
    if (i > 0) pdf.addPage('a4', 'p');
    zeichneEinsatzauftrag(pdf, zuDaten(w), optionen(e));
  });
  return pdf.output('arraybuffer');
}
