import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { feld, H, W } from '../src/sim/raster';
import { KARTE } from '../src/config';
import { vorkommenWare } from '../src/sim/satz';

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

  it.each([2, 4])('schließen bei %i Spielern je je eine Insel beider Farben ab, das erste Vorkommen bleibt frei', (spieler) => {
    const s = new Sim(1, spieler > 2 ? { teams: [0, 1, 2, 3] } : {});
    // alles, was man ohne Brücke vom eigenen Vortex aus erreicht
    const da = new Set([s.vortex(0).felder[0]]);
    for (const f of da) for (const g of [f - 1, f + 1, f - W, f + W])
      if (g >= 0 && g < W * H && Math.abs((g % W) - (f % W)) <= 1 && !s.loch[g]) da.add(g);
    for (const stelle of ['rot', 'blau'] as const) {
      const ware = vorkommenWare(s.satz, stelle), felder = s.vorkommen.map((w, f) => (w === ware ? f : -1)).filter((f) => f >= 0);
      const zu = felder.filter((f) => !da.has(f)).length;
      expect(zu, stelle).toBeGreaterThanOrEqual(9 * spieler);
      expect(felder.length - zu, stelle).toBeGreaterThanOrEqual(9 * spieler);
    }
  });

  it('um die Inseln braucht die Brücke einen oder zwei Ausbauten', () => {
    for (const [x, y, breit] of [[46, 102, 2], [80, 102, 3]]) {
      const s = probe(), x0 = x - 5 - breit, dig = { t: 'dig', p: 0, x0, y0: y, x1: x - 4, y1: y, dir: 0 } as const;
      s.seiten[0].forschung.tunnel = breit - 2;
      s.anwenden(dig);
      expect(s.bei(x0, y), `${breit} breit`).toBeUndefined();
      s.seiten[0].forschung.tunnel = breit - 1;
      s.anwenden(dig);
      expect(s.bei(x0, y)?.art, `${breit} breit`).toBe('untergrund');
    }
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
