import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { feld, H, W } from '../src/sim/raster';
import { KARTE } from '../src/config';

const L = KARTE.loecher[0];
const probe = () => { const s = new Sim(1, { frei: true }); return s; };

describe('Löcher', () => {
  it('liegen drehsymmetrisch und nie auf Vorkommen oder Startgebiet', () => {
    const s = new Sim(1);
    let n = 0;
    for (let f = 0; f < W * H; f++) {
      expect(s.loch[f]).toBe(s.loch[W * H - 1 - f]);
      if (!s.loch[f]) continue;
      n++;
      expect([s.vorkommen[f], s.gebiet.besitzer(f)]).toEqual([0, 0]);
    }
    expect(n).toBeGreaterThan(0);
  });

  it('sind unbebaubar, auch für Brückenpfeiler', () => {
    const s = probe();
    expect(s.darfSetzen('band', L.x, L.y, 0)).toBe(false);
    s.anwenden({ t: 'dig', p: 0, x0: L.x - 1, y0: L.y, x1: L.x, y1: L.y, dir: 0 });
    expect(s.bei(L.x - 1, L.y)).toBeUndefined();
  });

  it('sind erst mit ausgebauter Brücke zu überqueren', () => {
    expect(L.b).toBeGreaterThan(1);
    const s = probe();
    s.seiten[0].forschung.tunnel = 0;
    const bruecke = { t: 'dig', p: 0, x0: L.x - 1, y0: L.y, x1: L.x + L.b, y1: L.y, dir: 0 } as const;
    s.anwenden(bruecke);
    expect(s.bei(L.x - 1, L.y)).toBeUndefined();
    s.seiten[0].forschung.tunnel = L.b - 1;
    s.anwenden(bruecke);
    expect(s.bei(L.x - 1, L.y)?.art).toBe('untergrund');
    expect(s.loch[feld(L.x, L.y)]).toBe(1);
  });
});
