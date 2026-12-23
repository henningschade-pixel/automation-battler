// Die Zielformen einer Partie. Jede Stufe baut auf der vorigen auf, aber welcher Schritt dazukommt, wird je Partie
// ausgelost, dazu ob Kreis oder Quadrat und ob Rot oder Blau wo liegt. Stern und Grün bleiben an die hohen Stufen gebunden.
import { FARBE } from '../config';
import { code, cut, paint, parse, rotate, stack, toLayers } from './formen';
import { rng } from './rng';

export type Typ = 'C' | 'R' | 'S';
/** Welches Stück dazukommt: eine Hälfte (wie sie aus dem Zerschneider kommt: ost oder west, oder einmal gedreht: sued) oder die ganze Form */
export type Stueck = 'ost' | 'west' | 'sued' | 'ganz';
export type Bauart =
  | 'halb' // zerschneiden
  | 'viertel' // zerschneiden, drehen, noch einmal zerschneiden
  | 'faerben' // oberste Ebene färben
  // ein Stück auf die Vorstufe stapeln: ist dort Platz, rückt es daneben, sonst bildet es eine neue Ebene
  | Stueck
  | `${Stueck}Farbig`;

/** form: 0 und 1 die beiden Formen an der Basis, 2 die in der Kartenmitte */
export interface Schritt { bau: Bauart; form?: 0 | 1 | 2 }

export interface Satz {
  formen: [Typ, Typ, Typ]; // Basis A, Basis B, Kartenmitte
  farben: [number, number, number]; // nah, nahe der Mittellinie, Kartenmitte
  schritte: Schritt[]; // je Stufe einer
}

/** Farbstelle der Stufen: Stufe 3 die nahe, Stufe 4 die an der Mittellinie, Stufe 5 die aus der Mitte */
export const farbStelle = (stufe: number) => Math.max(0, stufe - 3) as 0 | 1 | 2;

const s = (bau: Bauart, form?: 0 | 1 | 2): Schritt => (form === undefined ? { bau } : { bau, form });
const STUECKE: Stueck[] = ['ost', 'west', 'sued', 'ganz'];
const stapeln = (farbig: boolean, ...formen: (0 | 1 | 2)[]) => formen.flatMap((f) => STUECKE.map((t) => s(farbig ? `${t}Farbig` : t, f)));
// Stufe 2 nur Basisformen, ab Stufe 3 immer die Farbe der Stufe, Stufe 5 immer die Form aus der Mitte
const AUSWAHL: Schritt[][] = [
  [s('halb', 0), s('viertel', 0)],
  stapeln(false, 0, 1),
  [s('faerben'), ...stapeln(true, 0, 1)],
  [s('faerben'), ...stapeln(true, 0, 1)],
  stapeln(true, 2),
];

// Die Logik bleibt: Kreis und Quadrat sind die Grundformen und der Stern kommt erst aus der Mitte,
// Rot und Blau sind die ersten Farben und Grün kommt zuletzt. Getauscht wird nur innerhalb dieser Paare.
const FORMEN: Satz['formen'][] = [['C', 'R', 'S'], ['R', 'C', 'S']];
const FARBEN: Satz['farben'][] = [[FARBE.rot, FARBE.blau, FARBE.gruen], [FARBE.blau, FARBE.rot, FARBE.gruen]];

const viertelZahl = (w: number) => toLayers(w).reduce((n, l) => n + [0, 4, 8, 12].filter((i) => (l >> i) & 15).length, 0);

/** Was der Schritt aus der Vorstufe macht; 0, wenn er hier nicht geht */
export function wende(schritt: Schritt, vor: number, formen: readonly Typ[], farbe: number): number {
  const ganz = schritt.form === undefined ? 0 : parse(`${formen[schritt.form]}u`.repeat(4));
  const halb = cut(ganz)[0];
  const oberste = code(vor).split(':').pop()!;
  switch (schritt.bau) {
    case 'halb': return halb;
    case 'viertel': return cut(rotate(halb))[0];
    // nur eine noch ungefärbte oberste Ebene: sonst verschwände eine frühere Farbe
    case 'faerben': return /[CRS][rgb]/.test(oberste) ? 0 : paint(vor, farbe);
  }
  const stueck = schritt.bau.replace('Farbig', '') as Stueck;
  let teil = { ost: halb, west: cut(ganz)[1], sued: rotate(halb), ganz }[stueck];
  if (schritt.bau.endsWith('Farbig')) teil = paint(teil, farbe);
  const n = stack(vor, teil);
  // passt nichts mehr drauf, fiele ein Teil weg
  return viertelZahl(n) === viertelZahl(vor) + viertelZahl(teil) ? n : 0;
}

/** Die fünf Zielformen als Waren, Stufe n an Index n - 1; 0 ab dem ersten Schritt, der nicht geht */
export function stufenWaren({ formen, farben, schritte }: Satz): number[] {
  let vor = 0;
  return schritte.map((schritt, i) => (vor = i && !vor ? 0 : wende(schritt, vor, formen, farben[farbStelle(i + 1)])));
}
export const stufenFormen = (satz: Satz) => stufenWaren(satz).map(code);

// Keine Stufe darf so aussehen wie ein Vorkommen, sonst könnte man sie unbearbeitet liefern
const ROH = ['CuCuCuCu', 'RuRuRuRu', 'SuSuSuSu'].map(parse);
// Welche Schrittfolgen aufgehen, hängt nicht davon ab, welche Form oder Farbe wo liegt
export const FOLGEN: Schritt[][] = AUSWAHL.reduce<Schritt[][]>(
  (folgen, wahl, i) => folgen.flatMap((f) => wahl.map((w) => [...f, w]).filter((g) => {
    const w5 = stufenWaren({ formen: ['C', 'R', 'S'], farben: [1, 3, 2], schritte: g });
    return w5[i] !== 0 && !ROH.includes(w5[i]) && w5.indexOf(w5[i]) === i;
  })),
  [[]],
);

export const KLASSISCH: Satz = {
  formen: ['C', 'R', 'S'],
  farben: [FARBE.rot, FARBE.blau, FARBE.gruen],
  schritte: [s('halb', 0), s('west', 1), s('faerben'), s('suedFarbig', 0), s('ganzFarbig', 2)],
};

export function zieheSatz(seed: number): Satz {
  const zufall = rng(seed ^ 0x5a7a);
  const zieh = <T>(a: T[]) => a[Math.floor(zufall() * a.length)];
  return { formen: zieh(FORMEN), farben: zieh(FARBEN), schritte: zieh(FOLGEN) };
}

/** Stelle auf der Karte, wie sie in KARTE.vorkommen benannt ist, zu dem, was dort in diesem Satz liegt */
export function vorkommenWare({ formen, farben }: Satz, stelle: 'kreis' | 'quadrat' | 'stern' | 'rot' | 'blau' | 'gruen'): number {
  const form = ['kreis', 'quadrat', 'stern'].indexOf(stelle);
  return form >= 0 ? parse(`${formen[form]}u`.repeat(4)) : farben[['rot', 'blau', 'gruen'].indexOf(stelle)];
}
