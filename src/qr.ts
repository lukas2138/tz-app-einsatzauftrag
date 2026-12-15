// QR-Code als SVG und PNG, Datei-Download

import { jsPDF } from 'jspdf';
import qrcode from 'qrcode-generator';
import { fuerPdf } from './vordruck/text';

/** QR-Code als SVG. Ohne px füllt er den Container, mit px hat er eine feste Größe (zum Zeichnen auf ein Canvas). */
export function qrSvg(text: string, px?: number): string {
  const qr = qrcode(0, 'L');
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const rand = 2;
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + rand},${y + rand}h1v1h-1z`;
  const g = n + rand * 2;
  const groesse = px ? `width="${px}" height="${px}"` : 'width="100%" height="100%"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g} ${g}" ${groesse}><rect width="${g}" height="${g}" fill="#fff"/><path d="${d}" fill="#000" shape-rendering="crispEdges"/></svg>`;
}

async function qrLeinwand(text: string, px: number): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(new Blob([qrSvg(text, px)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = px;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Canvas wird nicht unterstützt.');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, px, px);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function qrPng(text: string, px: number): Promise<Blob> {
  const c = await qrLeinwand(text, px);
  const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
  if (!b) throw new Error('PNG konnte nicht erzeugt werden.');
  return b;
}

export async function qrPngSpeichern(text: string, name: string): Promise<void> {
  herunterladen(await qrPng(text, 1024), name);
}

/** PDF mit einem QR-Code je Seite – zum Ausdrucken und Einlesen auf einem anderen Gerät. */
export async function qrPdf(codes: string[], titel: string): Promise<Blob> {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  pdf.setProperties({ title: fuerPdf(titel) });
  for (const [i, c] of codes.entries()) {
    if (i > 0) pdf.addPage('a4', 'p');
    pdf.setFont('helvetica', 'bold').setFontSize(16).text(fuerPdf(titel).slice(0, 60), 105, 24, { align: 'center' });
    pdf.setFont('helvetica', 'normal').setFontSize(12).text(`QR-Code ${i + 1} von ${codes.length}`, 105, 32, { align: 'center' });
    pdf.addImage((await qrLeinwand(c, 1600)).toDataURL('image/png'), 'PNG', 30, 42, 150, 150);
    pdf.setFontSize(10).text(
      [
        'Einlesen: In der App „Einsatzauftrag“ auf „QR-Code einlesen“ tippen und alle Codes nacheinander scannen.',
        'Der Einsatzauftrag steht danach auf dem Gerät und kann dort weiterbearbeitet werden.',
      ],
      21,
      205
    );
  }
  return pdf.output('blob');
}

export function herunterladen(blob: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}
