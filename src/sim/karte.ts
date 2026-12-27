import { GEBAEUDE, GEBIET, KARTE, KARTE4 } from '../config';
import { feld, H, W } from './raster';
import { Mischzeichen, MISCHZEICHEN, zieheMisch } from './misch';
import { rng } from './rng';
import { KLASSISCH, Satz, vorkommenWare } from './satz';

// die Einträge der Karte benennen Stellen; was dort liegt, sagt der Satz der Partie
const STELLE = { CuCuCuCu: 'kreis', RuRuRuRu: 'quadrat', SuSuSuSu: 'stern', rot: 'rot', blau: 'blau', gelb: 'gelb', misch1: '1', misch2: '2', misch3: '3', misch4: '4', misch5: '5', misch6: '6' } as const;

/** (x, y) und seine Gegenstücke: bei zwei Spielern um 180° gedreht, sonst um je 90° (dafür ist die Karte quadratisch) */
export function drehbilder(spieler: number, x: number, y: number): [number, number][] {
  return spieler <= 2 ? [[x, y], [W - 1 - x, H - 1 - y]] : [[x, y], [W - 1 - y, x], [W - 1 - x, H - 1 - y], [y, H - 1 - x]];
}
export const vorlageFuer = (spieler: number) => (spieler <= 2 ? KARTE : KARTE4);

/** Vorkommen je Feld (Ware oder 0), drehsymmetrisch. Der Startwert franst nur die Ränder aus. */
export function vorkommenKarte(seed: number, satz: Satz = KLASSISCH, spieler = 2, misch: readonly number[] = zieheMisch(seed, satz)): number[] {
  const zufall = rng(seed);
  const out = new Array<number>(W * H).fill(0);
  for (const v of vorlageFuer(spieler).vorkommen) {
    const stelle = STELLE[v.ware], r = Math.ceil(v.r);
    const nr = (MISCHZEICHEN as readonly string[]).indexOf(stelle);
    const w = nr >= 0 ? misch[nr] : vorkommenWare(satz, stelle as Exclude<typeof stelle, Mischzeichen>);
    // die Mitte darf zwischen vier Feldern liegen (x, y auf ,5)
    for (let y = Math.ceil(v.y - v.r); y <= v.y + r; y++)
      for (let x = Math.ceil(v.x - v.r); x <= v.x + r; x++) {
        const d2 = (x - v.x) ** 2 + (y - v.y) ** 2;
        // kleine Vorkommen bleiben ganz: dort zählt jedes Feld
        if (d2 > v.r * v.r || (v.r > 2 && d2 >= (v.r - 1) ** 2 && zufall() >= 0.7)) continue;
        for (const [a, b] of drehbilder(spieler, x, y)) out[feld(a, b)] = w;
      }
  }
  return out;
}

/** linke obere Ecken der Türme bzw. Siegpunkte, drehsymmetrisch: gedreht wird die Mitte */
const lagen = (spieler: number, liste: readonly { x: number; y: number }[]) =>
  liste.flatMap((t) => drehbilder(spieler, t.x + 1, t.y + 1).map(([x, y]): [number, number] => [x - 1, y - 1]));
export const turmLagen = (spieler = 2) => lagen(spieler, vorlageFuer(spieler).tuerme);
export const punktLagen = (spieler = 2) => lagen(spieler, vorlageFuer(spieler).punkte);

/** 1 = Loch, drehsymmetrisch */
export function lochKarte(spieler = 2): Uint8Array {
  const out = new Uint8Array(W * H);
  for (const l of vorlageFuer(spieler).loecher)
    for (let y = l.y; y < l.y + l.h; y++)
      for (let x = l.x; x < l.x + l.b; x++) for (const [a, b] of drehbilder(spieler, x, y)) out[feld(a, b)] = 1;
  return out;
}
