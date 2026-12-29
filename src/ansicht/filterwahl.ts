// Das Fenster eines gesetzten Filters: „Was soll durchlaufen?“ und der Editor für eigene Formen.
import { code, fromLayers, quarter, stack } from '../sim/formen';
import { ZIELFORMEN } from '../sim/weiche';
import { ebenenFeld, warenBild } from './formbild';
import { FARBNAMEN, FARBTOENE } from './texte';

export const MAX_EBENEN = 3;
const FARBEN = [1, 2, 3, 4, 5, 6];
const ELEMENTE = ['Kreis', 'Quadrat', 'Stern'];

export interface Angebot { stufen: readonly number[]; missionen: readonly number[]; eigene: readonly number[] }

/** Antippen: rein oder raus. „Alle Zielformen“ steht nie neben einzelnen Waren */
export function waehleWare(liste: readonly number[], w: number): number[] {
  if (liste.includes(w)) return liste.filter((x) => x !== w);
  return w === ZIELFORMEN ? [w] : [...liste.filter((x) => x !== ZIELFORMEN), w];
}

const kopf = (titel: string) => `<header><b>${titel}</b><button data-tat="zu" aria-label="Schließen">✕</button></header>`;

export function filterHtml(liste: readonly number[], { stufen, missionen, eigene }: Angebot, restLinks: boolean): string {
  const knopf = (w: number, inhalt: string, titel: string) => `<button data-ware="${w}" title="${titel}" aria-pressed="${liste.includes(w)}" class="${liste.includes(w) ? 'an' : ''}">${inhalt}</button>`;
  const reihe = (titel: string, inhalt: string) => `<div class="reihe"><span>${titel}</span>${inhalt}</div>`;
  return kopf('Was soll durchlaufen?')
    + reihe('Stufen', knopf(ZIELFORMEN, 'Alle', 'Jede Zielform, die gerade zählt') + stufen.map((w, i) => knopf(w, `${warenBild(w, 28)}${i + 1}`, `Stufe ${i + 1}`)).join(''))
    + (missionen.length ? reihe('Missionen', missionen.map((w) => knopf(w, warenBild(w, 28), code(w))).join('')) : '')
    + reihe('Eigene', eigene.map((w) => knopf(w, warenBild(w, 28), code(w))).join('') + '<button data-tat="editor">Form bauen …</button>')
    + reihe('Farben', FARBEN.map((w) => knopf(w, warenBild(w, 22), `Farbe ${FARBNAMEN[w]}`)).join(''))
    + `<footer><small>Alles andere geht nach ${restLinks ? 'links' : 'rechts'}.</small><button data-tat="seite">Seite wechseln</button></footer>`;
}

// ---------- Editor: je Ebene eine Zahl wie in toLayers ----------
/** Viertel i der Ebene e mit Element (1 Kreis, 2 Quadrat, 3 Stern) und Farbe belegen; steht genau das schon dort, leeren */
export function tippe(ebenen: readonly number[], e: number, i: number, typ: number, farbe: number): number[] {
  const neu = (typ << 3) | farbe, wert = quarter(ebenen[e], i) === neu ? 0 : neu;
  return ebenen.map((l, n) => (n === e ? (l & ~(31 << (5 * i))) | (wert << (5 * i)) : l));
}

/** die Ware, wie das Spiel sie stapeln würde; 0 = leer */
export const editorForm = (ebenen: readonly number[]) => ebenen.reduce((unten, l) => stack(unten, fromLayers([l])), 0);

export function editorHtml(ebenen: readonly number[], typ: number, farbe: number): string {
  const wahl = (attr: string, an: boolean, inhalt: string) => `<button ${attr} aria-pressed="${an}" class="${an ? 'an' : ''}">${inhalt}</button>`;
  const elemente = ELEMENTE.map((name, i) => wahl(`data-typ="${i + 1}"`, typ === i + 1, `${warenBild(fromLayers([[0, 1, 2, 3].reduce((l, v) => l | (((i + 1) << 3) << (5 * v)), 0)]), 22)}${name}`)).join('');
  const farben = ['Ohne', ...FARBNAMEN.slice(1)].map((name, f) => wahl(`data-farbe="${f}" title="${name}" aria-label="${name}"`, farbe === f, `<i style="background:${f ? FARBTOENE[f] : '#c3cad3'}"></i>`)).join('');
  const schichten = ebenen.map((l, e) => `<figure>${ebenenFeld(l, e, 92)}<figcaption>Ebene ${e + 1}</figcaption></figure>`).join('');
  const ware = editorForm(ebenen);
  return kopf('Form bauen')
    + `<div class="reihe">${elemente}</div><div class="reihe farbwahl">${farben}</div>`
    + `<div class="reihe schichten">${schichten}<figure>${ware ? warenBild(ware, 92) : '<svg width="92" height="92"></svg>'}<figcaption>Ergebnis</figcaption></figure></div>`
    + '<small>Viertel antippen setzt es, nochmal antippen leert es. Die Form zählt nur in genau dieser Drehung.</small>'
    + `<footer><button data-tat="ebene-neu"${ebenen.length >= MAX_EBENEN ? ' disabled' : ''}>Ebene dazu</button><button data-tat="ebene-weg"${ebenen.length <= 1 ? ' disabled' : ''}>Ebene weg</button>`
    + `<button data-tat="zurueck">Zurück</button><button data-tat="nimm" class="haupt"${ware ? '' : ' disabled'}>Durchlassen</button></footer>`;
}
