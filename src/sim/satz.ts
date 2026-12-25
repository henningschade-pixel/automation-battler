// Die Zielformen einer Partie. Jede Stufe baut auf der vorigen auf, aber welcher Schritt dazukommt, wird je Partie
// ausgelost, dazu ob Kreis oder Quadrat und ob Rot oder Blau wo liegt. Form und Farbe dürfen in beliebiger
// Reihenfolge kommen (Henning); Stufe 4 braucht immer die Mischfarbe Violett, Stufe 5 den Stern in einer Grünmischung.
import { FARBE, MISCHUNGEN } from '../config';
import { canon, code, cut, paint, parse, quarter, rotate, stack, toLayers } from './formen';
import { rng } from './rng';

export type Typ = 'C' | 'R' | 'S';
/** Welches Stück dazukommt: eine Hälfte (wie sie aus dem Zerschneider kommt: ost oder west, oder einmal gedreht: sued) oder die ganze Form */
export type Stueck = 'ost' | 'west' | 'sued' | 'ganz';
/** nur auf Stufe 2: ein Viertel oder Dreiviertel, die Zahl sagt, wie es zur Vorstufe liegt */
export type Ecke = `${'eck' | 'drei'}${0 | 1 | 2 | 3}`;
export type Bauart =
  | 'halb' // zerschneiden
  | 'viertel' // zerschneiden, drehen, noch einmal zerschneiden
  | 'faerben' // oberste Ebene färben
  | 'anstrich' // eine ganze Form aus dem Vorkommen färben (nur Stufe 1)
  // ein Stück auf die Vorstufe stapeln: ist dort Platz, rückt es daneben, sonst bildet es eine neue Ebene
  | Stueck
  | `${Stueck}Farbig`
  | Ecke;

/** form: 0 und 1 die beiden Formen an der Basis, 2 die in der Kartenmitte */
export interface Schritt { bau: Bauart; form?: 0 | 1 | 2 }

export interface Satz {
  formen: [Typ, Typ, Typ]; // Basis A, Basis B, Kartenmitte
  farben: [number, number, number]; // Grundfarben der Vorkommen: nah, nahe der Mittellinie, Kartenmitte
  mix: number; // Farbe der Stufe 5: Gelb oder Türkis
  schritte: Schritt[]; // je Stufe einer
}

export const mische = (a: number, b: number): number =>
  a === b ? a : MISCHUNGEN.find((m) => (m[0] === a && m[1] === b) || (m[0] === b && m[1] === a))![2];

/** Womit die Stufe färbt: bis 3 mit der nahen Grundfarbe, 4 mit Violett, 5 mit der gelosten Grünmischung */
export const stufenFarbe = ({ farben, mix }: Pick<Satz, 'farben' | 'mix'>, stufe: number): number =>
  stufe <= 3 ? farben[0] : stufe === 4 ? mische(farben[0], farben[1]) : mix;

/** Die Grundfarben, die man dafür fördern muss: eine, oder zwei für den Mischer */
export function grundfarben(satz: Pick<Satz, 'farben' | 'mix'>, stufe: number): number[] {
  const farbe = stufenFarbe(satz, stufe);
  if (stufe <= 3) return [farbe];
  const m = MISCHUNGEN.find((m) => m[2] === farbe)!;
  return [m[0], m[1]];
}

export const malt = ({ bau }: Schritt) => bau === 'faerben' || bau === 'anstrich' || bau.endsWith('Farbig');

const s = (bau: Bauart, form?: 0 | 1 | 2): Schritt => (form === undefined ? { bau } : { bau, form });
const STUECKE: Stueck[] = ['ost', 'west', 'sued', 'ganz'];
const stapeln = (farbig: boolean, ...formen: (0 | 1 | 2)[]) => formen.flatMap((f) => STUECKE.map((t) => s(farbig ? `${t}Farbig` : t, f)));
const ECKEN = (['eck', 'drei'] as const).flatMap((art) => ([0, 1, 2, 3] as const).map((n): Ecke => `${art}${n}`));
// Stufe 2 nur Basisformen, Stufe 4 immer mit Farbe, Stufe 5 immer die Form aus der Mitte in Farbe
const AUSWAHL: Schritt[][] = [
  [s('halb', 0), s('viertel', 0), s('anstrich', 0)],
  [s('faerben'), ...stapeln(false, 0, 1), ...stapeln(true, 0, 1), ...[0, 1].flatMap((f) => ECKEN.map((e) => s(e, f as 0 | 1)))],
  [s('faerben'), ...stapeln(false, 0, 1), ...stapeln(true, 0, 1)],
  [s('faerben'), ...stapeln(true, 0, 1)],
  stapeln(true, 2),
];

/**
 * Jede Stufe bringt genau einen Schritt dazu: ein gefärbtes Stück erst, wenn das Färben schon da ist,
 * und vor Stufe 4 muss gefärbt worden sein, damit dort nur das Mischen neu ist.
 */
function folgtAuf(vorher: Schritt[], w: Schritt): boolean {
  const i = vorher.length, gemalt = vorher.some(malt);
  if (i === 3) return gemalt;
  return i === 0 || i === 4 || gemalt || !w.bau.endsWith('Farbig');
}

// Die Logik bleibt: Kreis und Quadrat sind die Grundformen und der Stern kommt erst aus der Mitte,
// Rot und Blau sind die ersten Farben und Grün kommt zuletzt. Getauscht wird nur innerhalb dieser Paare.
const FORMEN: Satz['formen'][] = [['C', 'R', 'S'], ['R', 'C', 'S']];
const FARBEN: Satz['farben'][] = [[FARBE.rot, FARBE.blau, FARBE.gruen], [FARBE.blau, FARBE.rot, FARBE.gruen]];
const MIX = [FARBE.gelb, FARBE.tuerkis];

const viertelZahl = (w: number) => toLayers(w).reduce((n, l) => n + [0, 1, 2, 3].filter((i) => quarter(l, i)).length, 0);

const drehe = (w: number, n: number): number => (n ? drehe(rotate(w), n - 1) : w);

/** Das Stück, so wie es aus den Maschinen kommt. Viertel: Lage 0 bis 3; Dreiviertel: linke Hälfte plus Viertel, n-mal gedreht */
function stueck(name: Stueck | Ecke, ganz: number): number {
  const [ost, west] = cut(ganz);
  if (name.startsWith('eck')) return drehe(cut(rotate(ost))[0], (+name[3] + 3) % 4); // das Viertel kommt an Lage 1 heraus
  if (name.startsWith('drei')) return drehe(stack(ost, cut(rotate(west))[1]), +name[4]);
  return { ost, west, sued: rotate(ost), ganz }[name as Stueck];
}

/** Was der Schritt aus der Vorstufe macht; 0, wenn er hier nicht geht */
export function wende(schritt: Schritt, vor: number, formen: readonly Typ[], farbe: number): number {
  const ganz = schritt.form === undefined ? 0 : parse(`${formen[schritt.form]}u`.repeat(4));
  const halb = cut(ganz)[0];
  const oberste = code(vor).split(':').pop()!;
  switch (schritt.bau) {
    case 'halb': return halb;
    case 'viertel': return cut(rotate(halb))[0];
    // nur eine noch ungefärbte oberste Ebene: sonst verschwände eine frühere Farbe
    case 'faerben': return /[CRS][^u]/.test(oberste) ? 0 : paint(vor, farbe);
    case 'anstrich': return paint(ganz, farbe);
  }
  let teil = stueck(schritt.bau.replace('Farbig', '') as Stueck | Ecke, ganz);
  if (schritt.bau.endsWith('Farbig')) teil = paint(teil, farbe);
  const n = stack(vor, teil);
  // passt nichts mehr drauf, fiele ein Teil weg
  return viertelZahl(n) === viertelZahl(vor) + viertelZahl(teil) ? n : 0;
}

/** Die fünf Zielformen als Waren, Stufe n an Index n - 1; 0 ab dem ersten Schritt, der nicht geht */
export function stufenWaren(satz: Satz): number[] {
  let vor = 0;
  return satz.schritte.map((schritt, i) => (vor = i && !vor ? 0 : wende(schritt, vor, satz.formen, stufenFarbe(satz, i + 1))));
}
export const stufenFormen = (satz: Satz) => stufenWaren(satz).map(code);

// Keine Stufe darf so aussehen wie ein Vorkommen, sonst könnte man sie unbearbeitet liefern
const ROH = ['CuCuCuCu', 'RuRuRuRu', 'SuSuSuSu'].map(parse);
/**
 * Alle Schrittfolgen. Welche aufgehen, hängt nicht davon ab, welche Form oder Farbe wo liegt.
 * Gerechnet wird Stufe für Stufe weiter, weil es zehntausende sind.
 */
export const FOLGEN: Schritt[][] = AUSWAHL.reduce<{ schritte: Schritt[]; waren: number[]; bilder: number[] }[]>(
  (folgen, wahl, i) => folgen.flatMap((f) => wahl.flatMap((w) => {
    if (!folgtAuf(f.schritte, w)) return [];
    const ware = wende(w, f.waren[i - 1] ?? 0, ['C', 'R', 'S'], stufenFarbe({ farben: [FARBE.rot, FARBE.blau, FARBE.gruen], mix: FARBE.gelb }, i + 1));
    if (!ware || ROH.includes(ware)) return [];
    const bild = canon(ware);
    return f.bilder.includes(bild) ? [] : [{ schritte: [...f.schritte, w], waren: [...f.waren, ware], bilder: [...f.bilder, bild] }];
  })),
  [{ schritte: [], waren: [], bilder: [] }],
).map((f) => f.schritte);

export const KLASSISCH: Satz = {
  formen: ['C', 'R', 'S'],
  farben: [FARBE.rot, FARBE.blau, FARBE.gruen],
  mix: FARBE.gelb,
  schritte: [s('halb', 0), s('west', 1), s('faerben'), s('suedFarbig', 0), s('ganzFarbig', 2)],
};

/** ohneFarbStart: die Farbe kommt erst ab Stufe 3 (für Karten ohne Platz für ein Startvorkommen) */
export function zieheSatz(seed: number, ohneFarbStart = false): Satz {
  const zufall = rng(seed ^ 0x5a7a);
  const zieh = <T>(a: T[]) => a[Math.floor(zufall() * a.length)];
  const formen = zieh(FORMEN), farben = zieh(FARBEN), mix = zieh(MIX);
  // Stufe für Stufe: erst die Art (Viertel, Hälfte, Dreiviertel ...), dann der genaue Schritt. So kommt jede Art
  // gleich oft vor, egal in wie vielen Spielarten es sie gibt
  let folgen = ohneFarbStart ? FOLGEN.filter((f) => !malt(f[0]) && !malt(f[1])) : FOLGEN;
  for (let i = 0; i < AUSWAHL.length; i++) {
    const art = zieh([...new Set(folgen.map((f) => artVon(f[i])))]);
    const schritt = zieh([...new Set(folgen.filter((f) => artVon(f[i]) === art).map((f) => f[i]))]);
    folgen = folgen.filter((f) => f[i] === schritt);
  }
  return { formen, farben, mix, schritte: folgen[0] };
}

/** wie ein Schritt aussieht, ohne Lage und Form */
export function artVon({ bau }: Schritt): 'viertel' | 'halb' | 'dreiviertel' | 'ganz' | 'faerben' {
  if (bau === 'viertel' || bau.startsWith('eck')) return 'viertel';
  if (bau.startsWith('drei')) return 'dreiviertel';
  if (bau.startsWith('ganz')) return 'ganz';
  return bau === 'faerben' || bau === 'anstrich' ? 'faerben' : 'halb';
}

/** Stelle auf der Karte, wie sie in KARTE.vorkommen benannt ist, zu dem, was dort in diesem Satz liegt */
export function vorkommenWare({ formen, farben }: Satz, stelle: 'kreis' | 'quadrat' | 'stern' | 'rot' | 'blau' | 'gruen'): number {
  const form = ['kreis', 'quadrat', 'stern'].indexOf(stelle);
  return form >= 0 ? parse(`${formen[form]}u`.repeat(4)) : farben[['rot', 'blau', 'gruen'].indexOf(stelle)];
}
