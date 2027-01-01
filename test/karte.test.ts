// Kartenbild: die Grundformen liegen geschützt hinter dem eigenen Vortex, Umkämpftes weiter vorn.
import { describe, expect, it } from 'vitest';
import { feld, H, W } from '../src/sim/raster';
import { UEBUNG } from '../src/config';
import { Sim } from '../src/sim/sim';
import { KLASSISCH, vorkommenWare } from '../src/sim/satz';
import { zieheMisch } from '../src/sim/misch';

describe('Karte', () => {
  const s = new Sim(1);
  const felderVon = (w: number) => s.vorkommen.flatMap((v, f) => (v === w ? [f] : []));
  const eigene = (w: number) => felderVon(w).filter((f) => f % W < W / 2);

  it('nur die reine Grundform liegt im Startgebiet, weitere davon und die Mischfelder außerhalb', () => {
    const rein = eigene(vorkommenWare(KLASSISCH, 'kreis'));
    expect(rein.filter((f) => s.gebiet.besitzer(f) === 1).length).toBe(4);
    expect(rein.filter((f) => s.gebiet.besitzer(f) === 0).length).toBe(18);
    for (const ware of zieheMisch(1, KLASSISCH)) {
      expect(felderVon(ware).length).toBeGreaterThan(0);
      for (const f of felderVon(ware)) expect(s.gebiet.besitzer(f), `${f % W},${Math.floor(f / W)}`).toBe(0);
    }
  });

  it('Farben und Stern liegen vor der Basis, außerhalb beider Startgebiete', () => {
    for (const stelle of ['rot', 'blau', 'stern', 'gelb'] as const)
      for (const f of felderVon(vorkommenWare(KLASSISCH, stelle))) {
        expect(s.gebiet.besitzer(f)).toBe(0);
        expect(Math.min(f % W, W - 1 - (f % W))).toBeGreaterThanOrEqual(26);
      }
    expect(s.vorkommen[feld(10, 10)]).toBe(s.vorkommen[feld(W - 11, H - 11)]);
  });
});

describe('Übungsgegner auf der Spielkarte', () => {
  it('bekommt alle Posten gebaut und gewinnt gegen Nichtstun', { timeout: 60000 }, () => {
    const s = new Sim(1, { uebung: true });
    while (s.tick < 41 * 1200 && s.sieger < 0) s.schritt();
    expect(s.posten(1)).toBe(UEBUNG.filter((e) => e.minute * 1200 < s.tick).reduce((n, e) => n + e.neu.length, 0));
    expect(s.sieger).toBe(1);
  });
});
