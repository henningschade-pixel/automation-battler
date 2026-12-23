import { KARTE } from '../config';
import { feld, H, W } from './raster';
import { rng } from './rng';
import { KLASSISCH, Satz, vorkommenWare } from './satz';

// die Einträge der Karte benennen Stellen; was dort liegt, sagt der Satz der Partie
const STELLE = { CuCuCuCu: 'kreis', RuRuRuRu: 'quadrat', SuSuSuSu: 'stern', rot: 'rot', blau: 'blau', gruen: 'gruen' } as const;

/** Vorkommen je Feld (Ware oder 0), um 180° drehsymmetrisch. Der Startwert franst nur die Ränder aus. */
export function vorkommenKarte(seed: number, satz: Satz = KLASSISCH): number[] {
  const zufall = rng(seed);
  const out = new Array<number>(W * H).fill(0);
  for (const v of KARTE.vorkommen) {
    const w = vorkommenWare(satz, STELLE[v.ware]), r = Math.ceil(v.r);
    for (let y = v.y - r; y <= v.y + r; y++)
      for (let x = v.x - r; x <= v.x + r; x++) {
        const d2 = (x - v.x) ** 2 + (y - v.y) ** 2;
        if (d2 > v.r * v.r || (d2 >= (v.r - 1) ** 2 && zufall() >= 0.7)) continue;
        out[feld(x, y)] = w;
        out[feld(W - 1 - x, H - 1 - y)] = w;
      }
  }
  return out;
}

/** 1 = Loch, um 180° drehsymmetrisch */
export function lochKarte(): Uint8Array {
  const out = new Uint8Array(W * H);
  for (const l of KARTE.loecher)
    for (let y = l.y; y < l.y + l.h; y++)
      for (let x = l.x; x < l.x + l.b; x++) out[feld(x, y)] = out[feld(W - 1 - x, H - 1 - y)] = 1;
  return out;
}
