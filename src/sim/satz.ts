// Die Zielformen einer Partie. Jede Stufe baut auf der vorigen auf und bringt ein Gerät dazu (Henning):
// 1 rohe Form aus dem Vorkommen, 2 Zerschneider, 3 Stapler, 4 Färber, 5 Mischer. Ausgelost wird je Partie, wie
// geschnitten und was aufgesetzt wird, ob Kreis oder Quadrat und ob Rot oder Blau wo liegt.
import { FARBE, MISCHUNGEN } from '../config';
import { canon, code, cut, paint, parse, quarter, rotate, stack, toLayers } from './formen';
import { rng } from './rng';

export type Typ = 'C' | 'R' | 'S';
/** Welches Stück dazukommt: eine Hälfte (wie sie aus dem Zerschneider kommt: ost oder west, oder einmal gedreht: sued) oder die ganze Form */
export type Stueck = 'ost' | 'west' | 'sued' | 'ganz';
/** nur auf Stufe 2: ein Viertel oder Dreiviertel, die Zahl sagt, wie es zur Vorstufe liegt */
export type Ecke = `${'eck' | 'drei'}${0 | 1 | 2 | 3}`;
export type Bauart =
  | 'roh' // die Form, wie sie aus dem Vorkommen kommt (nur Stufe 1)
  | 'halb' // die Vorstufe zerschneiden
  | 'viertel' // zerschneiden, drehen, noch einmal zerschneiden
  | 'faerben' // oberste Ebene färben
  // ein Stück auf die Vorstufe stapeln: ist dort Platz, rückt es daneben, sonst bildet es eine neue Ebene
  | Stueck
  | `${Stueck}Farbig`
  | Ecke;

/** form: 0 und 1 die beiden Formen an der Basis, 2 die in der Kartenmitte */
export interface Schritt { bau: Bauart; form?: 0 | 1 | 2 }

export interface Satz {
  formen: [Typ, Typ, Typ]; // Basis A, Basis B, Kartenmitte
  farben: [number, number, number]; // Grundfarben der Vorkommen: nah, nahe der Mittellinie, Kartenmitte
  mix: number; // Farbe der Stufe 5: Orange oder Grün
  schritte: Schritt[]; // je Stufe einer
}

export const mische = (a: number, b: number): number =>
  a === b ? a : MISCHUNGEN.find((m) => (m[0] === a && m[1] === b) || (m[0] === b && m[1] === a))![2];

/** Womit die Stufe färbt: bis 4 mit der nahen Grundfarbe, 5 mit der gelosten Gelbmischung */
export const stufenFarbe = ({ farben, mix }: Pick<Satz, 'farben' | 'mix'>, stufe: number): number =>
  stufe <= 4 ? farben[0] : mix;

/** Die Grundfarben, die man dafür fördern muss: eine, oder zwei für den Mischer */
export function grundfarben(satz: Pick<Satz, 'farben' | 'mix'>, stufe: number): number[] {
  const farbe = stufenFarbe(satz, stufe);
  if (stufe <= 4) return [farbe];
  const m = MISCHUNGEN.find((m) => m[2] === farbe)!;
  return [m[0], m[1]];
}

export const malt = ({ bau }: Schritt) => bau === 'faerben' || bau.endsWith('Farbig');

const s = (bau: Bauart, form?: 0 | 1 | 2): Schritt => (form === undefined ? { bau } : { bau, form });
const STUECKE: Stueck[] = ['ost', 'west', 'sued', 'ganz'];
const stapeln = (farbig: boolean, ...formen: (0 | 1 | 2)[]) => formen.flatMap((f) => STUECKE.map((t) => s(farbig ? `${t}Farbig` : t, f)));
const ECKEN = (['eck', 'drei'] as const).flatMap((art) => ([0, 1, 2, 3] as const).map((n): Ecke => `${art}${n}`));
const AUSWAHL: Schritt[][] = [
  // immer die erste Grundform: nur sie liegt auf den Karten sicher rein vor (welche das ist, wird ausgelost)
  [s('roh', 0)],
  [s('halb'), s('viertel')],
  // immer die zweite Grundform: so stecken ab hier in jeder Zielform Kreis und Quadrat
  [...stapeln(false, 1), ...ECKEN.map((e) => s(e, 1))],
  [s('faerben')],
  stapeln(true, 2),
];

// Die Logik bleibt: Kreis und Quadrat sind die Grundformen und der Stern kommt erst aus der Mitte,
// Rot und Blau sind die ersten Farben und Gelb kommt zuletzt. Getauscht wird nur innerhalb dieser Paare.
const FORMEN: Satz['formen'][] = [['C', 'R', 'S'], ['R', 'C', 'S']];
const FARBEN: Satz['farben'][] = [[FARBE.rot, FARBE.blau, FARBE.gelb], [FARBE.blau, FARBE.rot, FARBE.gelb]];
const MIX = [FARBE.orange, FARBE.gruen];

const viertelZahl = (w: number) => toLayers(w).reduce((n, l) => n + [0, 1, 2, 3].filter((i) => quarter(l, i)).length, 0);

const drehe = (w: number, n: number): number => (n ? drehe(rotate(w), n - 1) : w);

/** Das Stück, so wie es aus den Maschinen kommt. Viertel: Lage 0 bis 3; Dreiviertel: linke Hälfte plus Viertel, n-mal gedreht */
export function stueck(name: Stueck | Ecke, ganz: number): number {
  const [ost, west] = cut(ganz);
  if (name.startsWith('eck')) return drehe(cut(rotate(ost))[0], (+name[3] + 3) % 4); // das Viertel kommt an Lage 1 heraus
  if (name.startsWith('drei')) return drehe(stack(ost, cut(rotate(west))[1]), +name[4]);
  return { ost, west, sued: rotate(ost), ganz }[name as Stueck];
}

/** Was der Schritt aus der Vorstufe macht; 0, wenn er hier nicht geht */
export function wende(schritt: Schritt, vor: number, formen: readonly Typ[], farbe: number): number {
  const ganz = schritt.form === undefined ? 0 : parse(`${formen[schritt.form]}u`.repeat(4));
  const oberste = code(vor).split(':').pop()!;
  switch (schritt.bau) {
    case 'roh': return ganz;
    case 'halb': return cut(vor)[0];
    case 'viertel': return cut(rotate(cut(vor)[0]))[0];
    // nur eine noch ungefärbte oberste Ebene: sonst verschwände eine frühere Farbe
    case 'faerben': return /[CRS][^u]/.test(oberste) ? 0 : paint(vor, farbe);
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

// Ab Stufe 2 darf keine Form wie ein Vorkommen aussehen, sonst könnte man sie unbearbeitet liefern
const ROH = ['CuCuCuCu', 'RuRuRuRu', 'SuSuSuSu'].map(parse);
/** Alle Schrittfolgen. Welche aufgehen, hängt nicht davon ab, welche Form oder Farbe wo liegt. */
export const FOLGEN: Schritt[][] = AUSWAHL.reduce<{ schritte: Schritt[]; waren: number[]; bilder: number[] }[]>(
  (folgen, wahl, i) => folgen.flatMap((f) => wahl.flatMap((w) => {
    const ware = wende(w, f.waren[i - 1] ?? 0, ['C', 'R', 'S'], stufenFarbe({ farben: [FARBE.rot, FARBE.blau, FARBE.gelb], mix: FARBE.orange }, i + 1));
    if (!ware || (i && ROH.includes(ware))) return [];
    const bild = canon(ware);
    // der andere Schnitt der Stufe 2 bleibt frei (bis zum 26.12. war er ihre Mission; so bleiben die Sätze wie gehabt)
    const frei = i === 1 ? [canon(wende({ bau: w.bau === 'halb' ? 'viertel' : 'halb' }, f.waren[0], ['C', 'R', 'S'], 0))] : [];
    return f.bilder.includes(bild) ? [] : [{ schritte: [...f.schritte, w], waren: [...f.waren, ware], bilder: [...f.bilder, bild, ...frei] }];
  })),
  [{ schritte: [], waren: [], bilder: [] }],
).map((f) => f.schritte);

export const KLASSISCH: Satz = {
  formen: ['C', 'R', 'S'],
  farben: [FARBE.rot, FARBE.blau, FARBE.gelb],
  mix: FARBE.orange,
  schritte: [s('roh', 0), s('halb'), s('west', 1), s('faerben'), s('ganzFarbig', 2)],
};

export function zieheSatz(seed: number): Satz {
  const zufall = rng(seed ^ 0x5a7a);
  const zieh = <T>(a: T[]) => a[Math.floor(zufall() * a.length)];
  const formen = zieh(FORMEN), farben = zieh(FARBEN), mix = zieh(MIX);
  // Stufe für Stufe: erst die Art (Viertel, Hälfte, Dreiviertel ...), dann der genaue Schritt. So kommt jede Art
  // gleich oft vor, egal in wie vielen Spielarten es sie gibt
  let folgen = FOLGEN;
  for (let i = 0; i < AUSWAHL.length; i++) {
    const art = zieh([...new Set(folgen.map((f) => artVon(f[i])))]);
    const schritt = zieh([...new Set(folgen.filter((f) => artVon(f[i]) === art).map((f) => f[i]))]);
    folgen = folgen.filter((f) => f[i] === schritt);
  }
  return { formen, farben, mix, schritte: folgen[0] };
}

/** wie ein Schritt aussieht, ohne Lage und Form */
export function artVon({ bau }: Schritt): 'roh' | 'viertel' | 'halb' | 'dreiviertel' | 'ganz' | 'faerben' {
  if (bau === 'roh') return 'roh';
  if (bau === 'viertel' || bau.startsWith('eck')) return 'viertel';
  if (bau.startsWith('drei')) return 'dreiviertel';
  if (bau.startsWith('ganz')) return 'ganz';
  return bau === 'faerben' ? 'faerben' : 'halb';
}

/** Stelle auf der Karte, wie sie in KARTE.vorkommen benannt ist, zu dem, was dort in diesem Satz liegt */
export function vorkommenWare({ formen, farben }: Satz, stelle: 'kreis' | 'quadrat' | 'stern' | 'rot' | 'blau' | 'gelb'): number {
  const form = ['kreis', 'quadrat', 'stern'].indexOf(stelle);
  return form >= 0 ? parse(`${formen[form]}u`.repeat(4)) : farben[['rot', 'blau', 'gelb'].indexOf(stelle)];
}
