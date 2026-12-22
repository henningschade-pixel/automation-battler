import { FARBE, KARTE } from '../config';
import { parse } from './formen';
import { feld, H, W } from './raster';
import { rng } from './rng';

const ware = (name: string) => (name in FARBE ? FARBE[name as keyof typeof FARBE] : parse(name));

/** Vorkommen je Feld (Ware oder 0), um 180° drehsymmetrisch. Der Startwert franst nur die Ränder aus. */
export function vorkommenKarte(seed: number): number[] {
  const zufall = rng(seed);
  const out = new Array<number>(W * H).fill(0);
  for (const v of KARTE.vorkommen) {
    const w = ware(v.ware), r = Math.ceil(v.r);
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
