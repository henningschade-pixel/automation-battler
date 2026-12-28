// Was ein Filter wohin schickt: je Ausgang eine Liste von Waren. Alles, was nirgends steht, geht zur Restseite.
import { istForm } from './formen';

/** [geradeaus, rechts, links], in Blickrichtung des Filters */
export type Weiche = readonly [readonly number[], readonly number[], readonly number[]];
/** Eintrag in einer Liste: jede Zielform, die gerade zählt */
export const ZIELFORMEN = 0;
/** Drehung zur Blickrichtung je Ausgang */
export const AUSGANG_DREH = [0, 1, 3] as const;
export const STANDARD_WEICHE: Weiche = [[ZIELFORMEN], [], []];
const HOECHSTENS = 12; // Einträge je Ausgang

export const istEintrag = (w: unknown): w is number => Number.isSafeInteger(w) && ((w as number) >= 0 || istForm(w as number));

/** auch Werte aus Netz und Speicher: nur Brauchbares, jede Ware an höchstens einem Ausgang */
export function gueltigeWeiche(w?: unknown, einzeln?: number): Weiche {
  if (!Array.isArray(w)) return [[istEintrag(einzeln) ? einzeln : ZIELFORMEN], [], []];
  const schon = new Set<number>();
  const liste = (l: unknown) => (Array.isArray(l) ? l : []).filter((x): x is number => {
    if (!istEintrag(x) || schon.has(x)) return false;
    schon.add(x);
    return true;
  }).slice(0, HOECHSTENS);
  return [liste(w[0]), liste(w[1]), liste(w[2])];
}

export const spiegleWeiche = ([gerade, rechts, links]: Weiche): Weiche => [gerade, links, rechts];

/** Ware w an den Ausgang a schalten oder, steht sie schon dort, wegnehmen */
export function schalte(weiche: Weiche, a: number, w: number): Weiche {
  const da = weiche[a].includes(w);
  const [g, r, l] = weiche.map((liste, i) => [...liste.filter((x) => x !== w), ...(i === a && !da ? [w] : [])]);
  return [g, r, l];
}

/** Drehungen (zur Blickrichtung), in die der Filter überhaupt etwas abgibt; spiegel: die Restseite ist links */
export const ausgaenge = (weiche: Weiche, spiegel: boolean): number[] =>
  [0, 1, 3].filter((d) => d === (spiegel ? 3 : 1) || weiche[AUSGANG_DREH.indexOf(d as 0 | 1 | 3)].length > 0);
