// Kartenbild: die Grundformen liegen geschützt hinter dem eigenen Vortex, Umkämpftes weiter vorn.
import { describe, expect, it } from 'vitest';
import { feld, H, W } from '../src/sim/raster';
import { Sim } from '../src/sim/sim';
import { KLASSISCH, vorkommenWare } from '../src/sim/satz';

describe('Karte', () => {
  const s = new Sim(1);
  const felderVon = (w: number) => s.vorkommen.flatMap((v, f) => (v === w ? [f] : []));
  const eigene = (w: number) => felderVon(w).filter((f) => f % W < W / 2);

  it('beide Grundformen liegen im Hinterland und ganz im Startgebiet', () => {
    for (const stelle of ['kreis', 'quadrat'] as const) {
      const fs = eigene(vorkommenWare(KLASSISCH, stelle));
      expect(fs.length).toBeGreaterThan(10);
      for (const f of fs) {
        expect(f % W).toBeLessThan(s.vortex(0).x);
        expect(s.gebiet.besitzer(f), `${f % W},${Math.floor(f / W)}`).toBe(1);
      }
    }
  });

  it('Farben und Stern liegen vor der Basis, außerhalb beider Startgebiete', () => {
    for (const stelle of ['rot', 'blau', 'stern', 'gruen'] as const)
      for (const f of felderVon(vorkommenWare(KLASSISCH, stelle))) {
        expect(s.gebiet.besitzer(f)).toBe(0);
        expect(Math.min(f % W, W - 1 - (f % W))).toBeGreaterThanOrEqual(26);
      }
    expect(s.vorkommen[feld(10, 10)]).toBe(s.vorkommen[feld(W - 11, H - 11)]);
  });
});
