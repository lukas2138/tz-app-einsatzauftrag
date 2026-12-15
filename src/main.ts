import './style.css';
import { bezeichnung, dateiName, folgeauftrag, gleicher } from './auftrag';
import { LANGER_LINK, TeileSammler, ausPdf, dateiInhalt, dateiLesen, istPdf, lesen, linkFuer, qrInhalte, type Teil } from './codec';
import { dekodiereCsv, leseCsv, schreibeCsv } from './csv';
import { ETB_ADRESSE, ETB_FENSTER, EtbBruecke, anEtbUebergeben } from './etb';
import { fuehrungText, fuehrungZeilen, hatInhalt, istJa, leseTabelle, vorlageTabelle, type Feldschluessel, type Tabellenzeile, type Werte } from './felder';
import { etbGeraet } from './geraete';
import { empfangen, scannerAdresse, scannerKennungAusAdresse, verbinden, type Empfaenger, type Sender } from './fernscanner';
import { leseLogo } from './logo';
import { pdfErzeugen, satz } from './pdf';
import { herunterladen, qrPdf, qrPngSpeichern, qrSvg } from './qr';
import { KameraLeser, codeAusDatei, kameraVerfuegbar } from './qrleser';
import * as speicher from './speicher';
import './thema';
import type { Auftrag } from './typen';
import { zeigeSeiten } from './vorschau';
import { datumTaktisch, taktisch, uhrzeit } from './zeit';

// ---------- Hilfen ----------

function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Element #${id} fehlt`);
  return el as T;
}

const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[z] ?? z);

let toastZeit = 0;
function melden(text: string, dauer = 3500): void {
  const m = $('toast');
  m.textContent = text;
  m.classList.add('sichtbar');
  clearTimeout(toastZeit);
  toastZeit = window.setTimeout(() => m.classList.remove('sichtbar'), dauer);
}

const fehlerText = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const fehler = (e: unknown): void => melden(fehlerText(e), 8000);

/** Führt eine Aktion aus, sperrt dabei den Knopf und meldet Fehler. */
async function mitKnopf(knopf: HTMLButtonElement, f: () => void | Promise<void>): Promise<void> {
  if (knopf.disabled) return;
  knopf.disabled = true;
  try {
    await f();
  } catch (e) {
    fehler(e);
  } finally {
    knopf.disabled = false;
  }
}

function beiKlick(id: string, f: () => void | Promise<void>): void {
  const k = $<HTMLButtonElement>(id);
  k.addEventListener('click', () => void mitKnopf(k, f));
}

/** Gewählte Dateien eines Datei-Felds; das Feld wird geleert, damit dieselbe Datei erneut gewählt werden kann. */
function beiDatei(id: string, f: (datei: File) => Promise<void>): void {
  $<HTMLInputElement>(id).addEventListener('change', (ev) => {
    const input = ev.target as HTMLInputElement;
    const datei = input.files?.[0];
    input.value = '';
    if (datei) f(datei).catch(fehler);
  });
}

const AKTIV_SCHLUESSEL = 'tz-einsatzauftrag-aktiv';

// ---------- Zustand ----------

let aktiv: Auftrag;
const kopf = speicher.einstellungen();
const felder = [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-feld]')];
const uebung = $<HTMLInputElement>('f-uebung');

// ---------- Liste ----------

function listeRendern(): void {
  const ul = $('auftraege');
  const liste = speicher.alle().sort((a, b) => (b.geaendert ?? b.erstellt).localeCompare(a.geaendert ?? a.erstellt));
  ul.innerHTML = '';
  for (const a of liste) {
    const li = document.createElement('li');
    const u = istJa(a.werte.uebung);
    li.innerHTML = `<button class="eintrag-liste${a.id === aktiv.id ? ' aktiv' : ''}">
        <span class="liste-symbol${u ? ' uebung' : ''}${hatInhalt(a.werte) ? '' : ' entwurf'}">${u ? 'ÜB' : 'EA'}</span>
        <span class="liste-text"><strong>${esc(bezeichnung(a.werte))}</strong>
        <small>${esc([a.werte.einsatz?.trim(), taktisch(a.geaendert ?? a.erstellt)].filter(Boolean).join(' · '))}</small></span>
      </button>`;
    li.querySelector('button')?.addEventListener('click', () => {
      laden(a.id);
      document.body.classList.remove('liste-offen');
    });
    ul.appendChild(li);
  }
}

// ---------- Anzeigen ----------

function laden(id: string): void {
  const a = speicher.hole(id);
  if (!a) return;
  aktiv = a;
  try {
    localStorage.setItem(AKTIV_SCHLUESSEL, id);
  } catch {
    // nur Komfort: beim nächsten Start denselben Auftrag öffnen
  }
  render();
}

/** Textfelder wachsen mit dem Text, damit nichts versteckt bleibt. */
function anpassen(f: HTMLElement): void {
  if (!(f instanceof HTMLTextAreaElement)) return;
  f.style.height = 'auto';
  f.style.height = `${f.scrollHeight + 2}px`;
}

const fuehrungFelder = (): HTMLTextAreaElement[] => [...$('fuehrung').querySelectorAll('textarea')];

/** Abschnitt 5: mindestens zwei Zeilen wie im Vordruck. */
function fuehrungRendern(zeilen: readonly string[], anzahl = Math.max(2, zeilen.length)): void {
  $('fuehrung').replaceChildren(
    ...Array.from({ length: anzahl }, (_, i) => {
      const l = document.createElement('label');
      l.className = 'feld';
      const t = document.createElement('textarea');
      t.rows = 1;
      t.value = zeilen[i] ?? '';
      l.append(`Zeile ${i + 1}`, t);
      return l;
    })
  );
  fuehrungFelder().forEach(anpassen);
}

function render(): void {
  for (const f of felder) {
    f.value = aktiv.werte[f.dataset.feld as Feldschluessel] ?? '';
    anpassen(f);
  }
  uebung.checked = istJa(aktiv.werte.uebung);
  fuehrungRendern(fuehrungZeilen(aktiv.werte.fuehrung ?? ''));
  $('herkunft').hidden = !aktiv.eingelesen;
  vorschauRendern();
  listeRendern();
  teilenVorbereiten();
}

const seitenText = (n: number): string => (n === 1 ? '1 Seite' : `${n} Seiten`);

function vorschauRendern(): void {
  const s = satz(aktiv.werte, kopf);
  const n = s.seiten.length;
  zeigeSeiten($('vorschau'), s.seiten);
  $('vorschau-stand').textContent = `Schrift ${String(s.schriftgroesse).replace('.', ',')} pt`;
  $('seiten').textContent = seitenText(n);
  $('seiten').className = n > 1 ? 'marke ersetzt' : 'marke';
  $('uebung-marke').hidden = !istJa(aktiv.werte.uebung);
  const h = $('seiten-hinweis');
  h.hidden = n === 1;
  h.textContent = kopf.fest10
    ? `Der Auftrag braucht mit fester Schrift 10 pt ${seitenText(n)}. Unter „Kopf und Schrift“ auf automatisch stellen oder den Text kürzen.`
    : `Der Auftrag passt auch mit 8 pt nicht auf eine Seite und läuft auf ${seitenText(n)}. Jede Seite trägt Kopf, lfd. Nr. und Seitenzahl.`;
}

// ---------- Bearbeiten ----------

let vorschauZeit = 0;
function aendern(schluessel: Feldschluessel, wert: string): void {
  if (wert) aktiv.werte[schluessel] = wert;
  else delete aktiv.werte[schluessel];
  try {
    speicher.speichere(aktiv);
  } catch (e) {
    fehler(e);
  }
  clearTimeout(vorschauZeit);
  vorschauZeit = window.setTimeout(() => {
    vorschauRendern();
    listeRendern();
  }, 200);
  teilenVorbereiten();
}

for (const f of felder) {
  f.addEventListener('input', () => {
    anpassen(f);
    aendern(f.dataset.feld as Feldschluessel, f.value);
  });
}
uebung.addEventListener('change', () => aendern('uebung', uebung.checked ? 'ja' : ''));
$('fuehrung').addEventListener('input', (ev) => {
  anpassen(ev.target as HTMLElement);
  aendern('fuehrung', fuehrungText(fuehrungFelder().map((f) => f.value)));
});
beiKlick('btn-zeile', () => {
  const werte = fuehrungFelder().map((f) => f.value);
  fuehrungRendern(werte, werte.length + 1);
  fuehrungFelder().at(-1)?.focus();
});

function setzen(schluessel: Feldschluessel, wert: string): void {
  const f = felder.find((x) => x.dataset.feld === schluessel);
  if (f) f.value = wert;
  aendern(schluessel, wert);
}
beiKlick('btn-heute', () => {
  // ein schon eingetragenes Datum am Ende ersetzen (TTMMMJJ oder TT.MM.JJJJ)
  const ort = (aktiv.werte.ortDatum ?? '').replace(/(^|[,\s]+)(\d{2}[A-Z]{3}\d{2}|\d{1,2}\.\d{1,2}\.(\d{2,4})?)\s*$/, '').trim();
  setzen('ortDatum', [ort, datumTaktisch(new Date())].filter(Boolean).join(', '));
});
beiKlick('btn-jetzt', () => {
  const jetzt = new Date();
  setzen('abgesandtAm', datumTaktisch(jetzt));
  setzen('abgesandtUm', uhrzeit(jetzt));
});

// ---------- Neu, nächster Auftrag, Kopie ----------

/** Legt neue Aufträge an und öffnet den ersten. Ein noch leerer offener Auftrag wird dabei ersetzt. */
function anlegen(neu: Auftrag[]): void {
  const leerer = hatInhalt(aktiv.werte) ? null : aktiv.id;
  speicher.speichere(...neu);
  if (leerer) speicher.loesche(leerer);
  if (neu[0]) laden(neu[0].id);
}

const fokus = (schluessel: Feldschluessel): void => felder.find((f) => f.dataset.feld === schluessel)?.focus();

beiKlick('btn-neu', () => {
  if (hatInhalt(aktiv.werte)) anlegen([speicher.leer()]);
  fokus('absender');
});

function folge(art: 'naechster' | 'kopie', text: string): void {
  if (!hatInhalt(aktiv.werte)) throw new Error('Der Einsatzauftrag ist noch leer.');
  const w = folgeauftrag(aktiv.werte, art, speicher.alle());
  anlegen([speicher.leer(w)]);
  window.scrollTo({ top: 0 });
  fokus('empfaenger');
  melden(`${text}${w.laufendeNummer ? `, lfd. Nr. ${w.laufendeNummer}` : ''}. Der bisherige Auftrag bleibt in der Liste.`, 6000);
}
beiKlick('btn-naechster', () => folge('naechster', 'Nächster Auftrag angelegt'));
beiKlick('btn-kopieren', () => folge('kopie', 'Auftrag kopiert'));

// ---------- PDF ----------

const pdfBlob = (w: readonly Werte[] = [aktiv.werte]): Blob => new Blob([pdfErzeugen(w, kopf)], { type: 'application/pdf' });
const aktivDatei = (endung: string): string => dateiName(aktiv.werte, endung, datumTaktisch(new Date()));
const pdfSpeichern = (): void => herunterladen(pdfBlob(), aktivDatei('.pdf'));

beiKlick('btn-pdf', pdfSpeichern);
beiKlick('btn-drucken', () => {
  const url = URL.createObjectURL(pdfBlob());
  const w = window.open(url, '_blank');
  if (!w) {
    pdfSpeichern();
    melden('Der Browser hat das neue Fenster gesperrt – die PDF wurde gespeichert.', 6000);
  }
  setTimeout(() => URL.revokeObjectURL(url), 120_000);
});

// Teilen über das Teilen-Menü des Geräts (Web Share API): navigator.share() muss unmittelbar aus dem Klick
// heraus aufgerufen werden – deshalb wird die PDF vorab erzeugt.
const teilenMoeglich = typeof navigator.share === 'function' && typeof navigator.canShare === 'function';
const pdfTeilbar = ((): boolean => {
  if (!teilenMoeglich) return false;
  try {
    return navigator.canShare({ files: [new File(['%PDF'], 'test.pdf', { type: 'application/pdf' })] });
  } catch {
    return false;
  }
})();

let fertigePdf: Blob | null = null;
let teilenZeit = 0;

function teilenVorbereiten(): void {
  if (!pdfTeilbar) return;
  fertigePdf = null;
  clearTimeout(teilenZeit);
  teilenZeit = window.setTimeout(() => (fertigePdf = pdfBlob()), 400);
}

$('btn-pdf-teilen').hidden = !pdfTeilbar;
$('btn-pdf-teilen').addEventListener('click', () => {
  const blob = fertigePdf ?? pdfBlob();
  const datei = new File([blob], aktivDatei('.pdf'), { type: 'application/pdf' });
  navigator.share({ files: [datei], title: `Einsatzauftrag ${bezeichnung(aktiv.werte)}` }).catch((e: unknown) => {
    if ((e as Error).name === 'AbortError') return;
    herunterladen(blob, datei.name);
    melden('Teilen wurde vom Browser abgelehnt – PDF gespeichert.', 6000);
  });
});

// ---------- Link & QR ----------

let qrCodes: string[] = [];
let qrIndex = 0;

function qrZeigen(): void {
  $('qr').innerHTML = qrSvg(qrCodes[qrIndex] ?? '');
  $('qr-blaettern').hidden = qrCodes.length < 2;
  $('qr-stand').textContent = `Code ${qrIndex + 1} von ${qrCodes.length}`;
}

beiKlick('btn-teilen', () => {
  if (!hatInhalt(aktiv.werte)) throw new Error('Der Einsatzauftrag ist noch leer.');
  qrCodes = qrInhalte(aktiv.werte);
  qrIndex = 0;
  const link = linkFuer(aktiv.werte);
  $<HTMLTextAreaElement>('link').value = link;
  const teile = [qrCodes.length > 1 ? `QR-Code: verteilt auf ${qrCodes.length} Codes – alle nacheinander einlesen.` : 'QR-Code: der ganze Einsatzauftrag in einem Code.'];
  if (kopf.logo || kopf.kennung.trim() || kopf.organisation.trim()) teile.push('Kennung, Organisation und Logo aus „Kopf und Schrift“ sind nicht enthalten.');
  if (link.length > LANGER_LINK) teile.push('Der Link ist sehr lang, manche Messenger kürzen ihn – dann besser die PDF schicken.');
  $('teilen-umfang').textContent = teile.join(' ');
  qrZeigen();
  $<HTMLDialogElement>('dlg-teilen').showModal();
});
for (const [id, schritt] of [['qr-zurueck', -1], ['qr-weiter', 1]] as const) {
  $(id).addEventListener('click', () => {
    qrIndex = (qrIndex + schritt + qrCodes.length) % qrCodes.length;
    qrZeigen();
  });
}
$('btn-link-kopieren').addEventListener('click', () => {
  const t = $<HTMLTextAreaElement>('link');
  navigator.clipboard.writeText(t.value).then(
    () => melden('Link kopiert.'),
    () => {
      t.select();
      melden('Bitte den markierten Link kopieren.');
    }
  );
});
$('btn-link-teilen').hidden = !('share' in navigator);
$('btn-link-teilen').addEventListener('click', () => {
  navigator.share({ title: `Einsatzauftrag ${bezeichnung(aktiv.werte)}`, url: $<HTMLTextAreaElement>('link').value }).catch(() => undefined);
});
beiKlick('btn-qr-png', () => qrPngSpeichern(qrCodes[qrIndex] ?? '', aktivDatei(qrCodes.length > 1 ? `_QR_${qrIndex + 1}von${qrCodes.length}.png` : '_QR.png')));
beiKlick('btn-qr-pdf', async () => herunterladen(await qrPdf(qrCodes, `Einsatzauftrag ${bezeichnung(aktiv.werte)}`), aktivDatei('_QR-Codes.pdf')));

// ---------- Übergabe an das Einsatztagebuch (Issue #3) ----------

const btnEtb = $<HTMLButtonElement>('btn-etb');
const bruecke = new EtbBruecke(() => {
  const einsatz = bruecke.tabs[0]?.einsatz;
  btnEtb.title = bruecke.vorhanden
    ? `Einsatztagebuch ist bereits geöffnet${einsatz ? ` („${einsatz}“)` : ''} – der Einsatzauftrag geht in diesen Tab.`
    : 'Öffnet das Einsatztagebuch in einem neuen Tab.';
});
const ergebnisMelden = (r: { ok: boolean; text: string }, zusatz = ''): void => melden(`${r.ok ? '✓' : '⚠'} ${r.text}${r.ok ? zusatz : ''}`, 10000);

async function etbUebergeben(aufDiesemGeraet = false): Promise<void> {
  if (!hatInhalt(aktiv.werte)) throw new Error('Der Einsatzauftrag ist noch leer.');
  const bytes = new Uint8Array(pdfErzeugen([aktiv.werte], kopf));
  // Mit dem Einsatztagebuch auf einem anderen Gerät verbunden (Issue #4)
  if (anderesGeraet.gekoppelt && !aufDiesemGeraet) return anderesGeraet.uebergeben(() => bytes);
  if (bruecke.vorhanden) {
    melden('Einsatzauftrag wird an das geöffnete Einsatztagebuch übergeben …');
    const r = await bruecke.senden(bytes);
    if (r) ergebnisMelden(r, ' Das Einsatztagebuch ist bereits in einem Tab geöffnet – bitte dorthin wechseln.');
    else melden('Das Einsatztagebuch ist nicht mehr geöffnet. Bitte noch einmal „→ An ETB übergeben“ tippen – es öffnet sich dann neu.', 8000);
    return;
  }
  // Fenster direkt im Klick öffnen, sonst blockiert der Browser das Pop-up.
  // Der feste Fenstername sorgt dafür, dass ein von hier geöffneter ETB-Tab wiederverwendet wird.
  const w = window.open(`${ETB_ADRESSE}#einsatzauftrag-empfang`, ETB_FENSTER);
  if (!w) {
    throw new Error('Das Einsatztagebuch konnte nicht geöffnet werden (Pop-up blockiert?). Alternativ die PDF speichern und im ETB über „➤ Einsatzauftrag übernehmen“ einlesen.');
  }
  melden('Einsatztagebuch wird geöffnet …');
  ergebnisMelden(await anEtbUebergeben(w, Promise.resolve({ name: aktivDatei('.pdf'), bytes })));
}
const anderesGeraet = etbGeraet({ app: 'einsatzauftrag', melden, lokal: () => void mitKnopf(btnEtb, () => etbUebergeben(true)) });
beiKlick('btn-etb', () => etbUebergeben());

// ---------- Einlesen (Link, QR-Code, Datei) ----------

/** Neue Aufträge kommen in die Liste; inhaltsgleiche werden nur geöffnet, vorhandene nie überschrieben. */
function uebernehmen(liste: readonly Werte[]): string {
  const neu: Auftrag[] = [];
  let vorhanden: Auftrag | undefined;
  for (const w of liste) {
    const g = gleicher(w, [...speicher.alle(), ...neu]);
    if (g) vorhanden ??= g;
    else neu.push({ ...speicher.leer(w), eingelesen: true });
  }
  const erster = neu[0];
  if (erster) anlegen(neu);
  else if (vorhanden) laden(vorhanden.id);
  const doppelt = liste.length - neu.length;
  if (liste.length === 1) return erster ? `Einsatzauftrag ${bezeichnung(erster.werte)} eingelesen.` : 'Dieser Einsatzauftrag ist auf diesem Gerät bereits vorhanden.';
  return `${neu.length} von ${liste.length} Einsatzaufträgen neu eingelesen${doppelt ? `, ${doppelt} bereits vorhanden` : ''}.`;
}

beiDatei('datei-import', async (datei) => {
  const bytes = new Uint8Array(await datei.arrayBuffer());
  melden(uebernehmen(istPdf(bytes) ? ausPdf(bytes) : dateiLesen(new TextDecoder().decode(bytes))), 7000);
});

beiKlick('btn-alle-sichern', () => {
  const liste = speicher.alle().filter((a) => hatInhalt(a.werte));
  if (!liste.length) throw new Error('Es gibt noch keinen ausgefüllten Einsatzauftrag.');
  herunterladen(new Blob([dateiInhalt(liste)], { type: 'application/json' }), `Einsatzauftraege_Sicherung_${datumTaktisch(new Date())}.json`);
});

// ---------- Löschen ----------

const dlgLoeschen = $<HTMLDialogElement>('dlg-loeschen');
$('btn-loeschen').addEventListener('click', () => {
  $('loeschen-name').textContent = bezeichnung(aktiv.werte);
  dlgLoeschen.showModal();
});
$('loeschen-abbrechen').addEventListener('click', () => dlgLoeschen.close());
beiKlick('loeschen-sichern', pdfSpeichern);
beiKlick('loeschen-ok', () => {
  speicher.loesche(aktiv.id);
  dlgLoeschen.close();
  oeffneVorhandenen();
  melden('Einsatzauftrag gelöscht.');
});

// ---------- Kopf und Schrift ----------

function kopfRendern(): void {
  $('e-logo-weg').hidden = !kopf.logo;
  $('e-logo-stand').textContent = kopf.logo ? `Logo: ${kopf.logo.breite} × ${kopf.logo.hoehe} Pixel, bleibt auf diesem Gerät` : 'Kein Logo. Ein eigenes Bild bleibt nur auf diesem Gerät.';
}
function kopfGeaendert(): void {
  kopfRendern();
  vorschauRendern();
  teilenVorbereiten();
  try {
    speicher.einstellungenSpeichern(kopf);
  } catch (e) {
    fehler(e);
  }
}
const eKennung = $<HTMLInputElement>('e-kennung');
const eOrganisation = $<HTMLTextAreaElement>('e-organisation');
const eFest10 = $<HTMLInputElement>('e-fest10');
$('btn-einstellungen').addEventListener('click', () => {
  eKennung.value = kopf.kennung;
  eOrganisation.value = kopf.organisation;
  eFest10.checked = kopf.fest10;
  kopfRendern();
  $<HTMLDialogElement>('dlg-einstellungen').showModal();
});
eKennung.addEventListener('input', () => ((kopf.kennung = eKennung.value), kopfGeaendert()));
eOrganisation.addEventListener('input', () => ((kopf.organisation = eOrganisation.value), kopfGeaendert()));
eFest10.addEventListener('change', () => ((kopf.fest10 = eFest10.checked), kopfGeaendert()));
beiDatei('e-logo', async (datei) => {
  kopf.logo = await leseLogo(datei);
  kopfGeaendert();
});
beiKlick('e-logo-weg', () => {
  delete kopf.logo;
  kopfGeaendert();
});

// ---------- Excel-/CSV-Tabelle ----------

let tabelle: Tabellenzeile[] = [];

function tabelleRendern(status: string, hinweise: string[] = [], istFehler = false): void {
  $('t-status').textContent = status;
  $('t-status').classList.toggle('fehler', istFehler);
  $('t-rahmen').hidden = !tabelle.length;
  for (const id of ['t-pdf', 't-uebernehmen']) $<HTMLButtonElement>(id).disabled = !tabelle.length;
  let mehrseitig = 0;
  $('t-zeilen').innerHTML = tabelle
    .map(({ zeile, werte: w }) => {
      const n = satz(w, kopf).seiten.length;
      if (n > 1) mehrseitig++;
      const auftrag = (w.auftrag ?? '').replace(/\s+/g, ' ');
      const nr = esc(w.laufendeNummer ?? '–') + (istJa(w.uebung) ? ' <span class="marke warn">ÜBUNG</span>' : '');
      return `<tr><td class="nr">${zeile}</td><td>${nr}</td><td>${esc(w.empfaenger ?? '–')}</td><td>${esc(auftrag.length > 80 ? auftrag.slice(0, 79) + '…' : auftrag || '–')}</td><td class="nr">${n}</td></tr>`;
    })
    .join('');
  if (mehrseitig) hinweise.push(`${mehrseitig === 1 ? 'Ein Auftrag braucht' : `${mehrseitig} Aufträge brauchen`} mehr als eine Seite.`);
  $('t-hinweise').innerHTML = hinweise.map((h) => `<li>${esc(h)}</li>`).join('');
}

$('btn-tabelle').addEventListener('click', () => {
  tabelle = [];
  tabelleRendern('');
  $<HTMLDialogElement>('dlg-tabelle').showModal();
});
beiKlick('t-vorlage-xlsx', async () => {
  const { erzeugeVorlage } = await import('./excel');
  herunterladen(await erzeugeVorlage(), 'Einsatzauftraege_Vorlage.xlsx');
});
beiKlick('t-vorlage-csv', () => herunterladen(new Blob([schreibeCsv(vorlageTabelle())], { type: 'text/csv;charset=utf-8' }), 'Einsatzauftraege_Vorlage.csv'));
beiDatei('t-datei', async (datei) => {
  const hinweise: string[] = [];
  try {
    tabelle = [];
    const bytes = await datei.arrayBuffer();
    const roh = /\.xlsx$/i.test(datei.name) ? await (await import('./excel')).leseExcel(bytes, hinweise) : leseCsv(dekodiereCsv(bytes), undefined, hinweise);
    const t = leseTabelle(roh);
    if (t.unbekannt.length) hinweise.push(`Nicht erkannte Spalten, nicht übernommen: ${t.unbekannt.map((k) => `„${k}“`).join(', ')}.`);
    if (!t.zeilen.length) throw new Error('Die Datei hat Spaltenüberschriften, aber keine ausgefüllte Zeile.');
    tabelle = t.zeilen;
    tabelleRendern(`${datei.name}: ${tabelle.length === 1 ? '1 Einsatzauftrag' : `${tabelle.length} Einsatzaufträge`}.`, hinweise);
  } catch (e) {
    tabelleRendern(fehlerText(e), [], true);
  }
});
beiKlick('t-pdf', () => herunterladen(pdfBlob(tabelle.map((z) => z.werte)), `Einsatzauftraege_${datumTaktisch(new Date())}.pdf`));
beiKlick('t-uebernehmen', () => {
  const text = uebernehmen(tabelle.map((z) => z.werte));
  $<HTMLDialogElement>('dlg-tabelle').close();
  melden(text, 7000);
});

// ---------- QR-Code einlesen ----------

const sammler = new TeileSammler();
const gefunden: Werte[] = [];
const teilStand = new Map<string, string>();
const leser = new KameraLeser($<HTMLVideoElement>('qrl-video'), (t) => codeVerarbeiten(t));
let letzterCode = '';

function qrlStatus(text: string, istFehler = false): void {
  const s = $('qrl-status');
  s.textContent = text;
  s.classList.toggle('fehler', istFehler);
}

function qrlListe(): void {
  $('qrl-liste').innerHTML =
    [...teilStand.values()].map((t) => `<li>▦ <span>${esc(t)}</span></li>`).join('') + gefunden.map((w) => `<li>✓ <span>${esc(bezeichnung(w))}</span></li>`).join('');
  $<HTMLButtonElement>('qrl-uebernehmen').disabled = !gefunden.length;
}

function gelesen(liste: Werte[], text: string): void {
  gefunden.push(...liste);
  qrlStatus(`${text}: ${liste.map(bezeichnung).join(', ')}.`);
  if (leser.aktiv) leserStoppen();
}

function teilAufnehmen(t: Teil): void {
  teilStand.delete(t.kennung);
  const r = sammler.hinzu(t);
  if (r.auftraege) gelesen(r.auftraege, `Alle ${r.n} Codes gelesen`);
  else {
    teilStand.set(t.kennung, `Mehrteiliger Code: ${r.vorhanden} von ${r.n} gelesen`);
    qrlStatus(`Code ${t.i} von ${t.n} gelesen – weiter mit dem nächsten.`);
  }
}

function codeVerarbeiten(text: string): void {
  if (text === letzterCode) return;
  letzterCode = text;
  try {
    const g = lesen(text);
    if (g.art === 'auftraege') gelesen(g.auftraege, 'Gelesen');
    else teilAufnehmen(g.teil);
  } catch (e) {
    qrlStatus(fehlerText(e), true);
  }
  qrlListe();
}

function leserStoppen(): void {
  leser.stoppen();
  $('qrl-kamera').hidden = true;
  $('qrl-kamera-btn').textContent = '📷 Kamera starten';
}

function qrLesenOeffnen(): void {
  gefunden.length = 0;
  teilStand.clear();
  letzterCode = '';
  qrlStatus('');
  qrlListe();
  $('qrl-kamera-btn').hidden = !kameraVerfuegbar();
  $<HTMLDialogElement>('dlg-qr-lesen').showModal();
}

$('btn-liste').addEventListener('click', () => document.body.classList.toggle('liste-offen'));
$('btn-qr-lesen').addEventListener('click', qrLesenOeffnen);
$('qrl-kamera-btn').addEventListener('click', () => {
  if (leser.aktiv) {
    leserStoppen();
    return;
  }
  $('qrl-kamera').hidden = false;
  $('qrl-kamera-btn').textContent = '■ Kamera stoppen';
  leser.starten().catch((e: unknown) => {
    leserStoppen();
    qrlStatus('Kamera nicht verfügbar: ' + (e instanceof Error ? e.message : String(e)), true);
  });
});
$<HTMLInputElement>('qrl-datei').addEventListener('change', (ev) => {
  const input = ev.target as HTMLInputElement;
  const dateien = [...(input.files ?? [])];
  input.value = '';
  void (async () => {
    for (const d of dateien) {
      const t = await codeAusDatei(d).catch(() => null);
      if (t) codeVerarbeiten(t);
      else qrlStatus(`In „${d.name}“ wurde kein QR-Code gefunden.`, true);
    }
  })();
});

// ---------- Handy als Scanner (PC-Seite) ----------

let empfaenger: Empfaenger | null = null;

function handyStatus(text: string, art: 'ok' | 'fehler' | '' = ''): void {
  const s = $('qrl-handy-status');
  s.textContent = text;
  s.className = 'qrl-status' + (art ? ' ' + art : '');
}

function handyBeenden(): void {
  empfaenger?.beenden();
  empfaenger = null;
  $('qrl-handy').hidden = true;
  $('qrl-handy-btn').hidden = false;
}

async function handyKoppeln(): Promise<void> {
  if (leser.aktiv) leserStoppen();
  $('qrl-handy').hidden = false;
  $('qrl-handy-btn').hidden = true;
  $('qrl-handy-qr').innerHTML = '';
  handyStatus('Verbindung wird vorbereitet …');
  try {
    empfaenger = await empfangen({
      verbunden: (geraet) => handyStatus(`✓ Handy verbunden (${geraet}) – QR-Codes jetzt mit dem Handy scannen.`, 'ok'),
      getrennt: () => handyStatus('Handy getrennt. Zum erneuten Verbinden den Code noch einmal scannen.'),
      fehler: (t) => handyStatus(t, 'fehler'),
      code: (text) => {
        letzterCode = '';
        codeVerarbeiten(text);
        const st = $('qrl-status');
        return { ok: !st.classList.contains('fehler'), text: st.textContent || 'Übertragen.' };
      },
    });
    $('qrl-handy-qr').innerHTML = qrSvg(scannerAdresse(empfaenger.kennung));
    handyStatus('Warte auf das Handy …');
  } catch (e) {
    handyStatus(e instanceof Error ? e.message : String(e), 'fehler');
  }
}

$('qrl-handy-btn').addEventListener('click', () => void handyKoppeln());
$('qrl-handy-ende').addEventListener('click', handyBeenden);

// ---------- Scanner-Modus (Handy-Seite) ----------

let sender: Sender | null = null;
let fsLeser: KameraLeser | null = null;
let fsLetzter = '';

function fsStatus(text: string, art: 'ok' | 'fehler' | '' = ''): void {
  const s = $('fs-status');
  s.textContent = text;
  s.className = 'qrl-status' + (art ? ' ' + art : '');
}

function fsKameraStarten(): void {
  if (!fsLeser || fsLeser.aktiv) return;
  $('fs-kamera').hidden = false;
  $('fs-kamera-btn').hidden = true;
  fsLeser.starten().catch((e: unknown) => {
    $('fs-kamera').hidden = true;
    $('fs-kamera-btn').hidden = false;
    fsStatus('Kamera nicht verfügbar: ' + (e instanceof Error ? e.message : String(e)), 'fehler');
  });
}

function scannerModus(kennung: string): void {
  $<HTMLDialogElement>('dlg-fernscanner').showModal();
  fsLeser = new KameraLeser($<HTMLVideoElement>('fs-video'), (text) => {
    if (text === fsLetzter || !sender) return;
    fsLetzter = text;
    sender.senden(text);
    fsStatus('Gesendet – warte auf den PC …');
  });
  verbinden(kennung, {
    verbunden: () => {
      fsStatus('✓ Mit dem PC verbunden – QR-Code vor die Kamera halten.', 'ok');
      fsKameraStarten();
    },
    getrennt: () => {
      fsStatus('Verbindung zum PC beendet.', 'fehler');
      fsLeser?.stoppen();
    },
    fehler: (t) => fsStatus(t, 'fehler'),
    antwort: (ok, text) => {
      fsStatus(`${ok ? '✓' : '⚠'} PC: ${text}`, ok ? 'ok' : 'fehler');
      $('fs-liste').insertAdjacentHTML('afterbegin', `<li>${ok ? '✓' : '⚠'} <span>${esc(text)}</span></li>`);
      if (navigator.vibrate) navigator.vibrate(ok ? 80 : [60, 60, 60]);
      if (!ok) setTimeout(() => (fsLetzter = ''), 2500);
    },
  })
    .then((s) => (sender = s))
    .catch((e: unknown) => fsStatus(e instanceof Error ? e.message : String(e), 'fehler'));
}

$('fs-kamera-btn').addEventListener('click', fsKameraStarten);
$('fs-ende').addEventListener('click', () => {
  fsLeser?.stoppen();
  sender?.beenden();
  sender = null;
  history.replaceState(null, '', location.pathname + location.search);
  $<HTMLDialogElement>('dlg-fernscanner').close();
});
$<HTMLDialogElement>('dlg-fernscanner').addEventListener('cancel', (ev) => ev.preventDefault());

const dlgQr = $<HTMLDialogElement>('dlg-qr-lesen');
dlgQr.addEventListener('close', () => {
  leserStoppen();
  handyBeenden();
});
$('qrl-abbrechen').addEventListener('click', () => dlgQr.close());
$('qrl-uebernehmen').addEventListener('click', () => {
  try {
    const text = uebernehmen(gefunden);
    dlgQr.close();
    melden(text, 7000);
  } catch (e) {
    fehler(e);
  }
});

// ---------- Start ----------

function oeffneVorhandenen(id?: string | null): void {
  const liste = speicher.alle().sort((a, b) => (b.geaendert ?? b.erstellt).localeCompare(a.geaendert ?? a.erstellt));
  const a = liste.find((e) => e.id === id) ?? liste[0] ?? speicher.leer();
  aktiv = a;
  if (!liste.length) {
    try {
      speicher.speichere(a);
    } catch (e) {
      fehler(e);
    }
  }
  render();
}

/** Weitergabe per Link: #a=… (komplett), #q=… (Teil eines mehrteiligen QR-Codes) oder #scanner=… (Handy als Scanner) */
function adresseAuswerten(): void {
  const hash = location.hash;
  const scannerKennung = scannerKennungAusAdresse(hash);
  if (scannerKennung) {
    scannerModus(scannerKennung);
    return;
  }
  if (!/^#[aq]=/.test(hash)) return;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const g = lesen(hash);
    if (g.art === 'auftraege') melden(uebernehmen(g.auftraege), 7000);
    else {
      qrLesenOeffnen();
      codeVerarbeiten(hash);
    }
  } catch (e) {
    melden(`Der Link ließ sich nicht einlesen: ${fehlerText(e)}`, 10000);
  }
}

let gemerkt: string | null = null;
try {
  gemerkt = localStorage.getItem(AKTIV_SCHLUESSEL);
} catch {
  // ohne Speicher startet die App mit einem leeren Auftrag
}
oeffneVorhandenen(gemerkt);
adresseAuswerten();
window.addEventListener('hashchange', adresseAuswerten);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => undefined);
}
