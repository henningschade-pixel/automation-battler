// Vortex: vier Eingänge. Frontposten: vier, je Seite in der Mitte.
import { describe, expect, it } from 'vitest';
import { VORTEX_PLAETZE } from '../src/config';
import { parse } from '../src/sim/formen';
import { feld, nachbar, gegen } from '../src/sim/raster';
import { Sim } from '../src/sim/sim';
import { leer } from './hilfen';

const ZIEL = parse('CuCu----');

/** von welchen der 12 Randfelder aus nimmt das Gebäude an? */
function offene(s: Sim, id: number) {
  const b = s.bauten.get(id)!, offen: [number, number][] = [];
  for (const f of b.felder)
    for (let d = 0; d < 4; d++) {
      const aussen = nachbar(f, gegen(d));
      if (!b.felder.includes(aussen) && s.annehmen(b.p, f, d, ZIEL)) offen.push([f, d]);
      b.vorrat.length = 0;
    }
  return offen;
}

describe('Eingänge', () => {
  it('der Vortex hat von Anfang an vier Eingänge, gedreht für jede Seite', () => {
    const s = new Sim(1, { ohneVorkommen: true });
    for (const p of [0, 1]) {
      const { x, y } = s.vortex(p);
      const offen = offene(s, p + 1);
      expect(offen).toHaveLength(4);
      expect(new Set(offen.map(([, d]) => d)).size).toBe(4); // je Seite einer
      // der erste zeigt zur Front
      expect(s.eingaenge(s.vortex(p))[0]).toEqual(p ? { f: feld(x, y + 1), d: 0 } : { f: feld(x + 2, y + 1), d: 2 });
    }
    expect(VORTEX_PLAETZE).toHaveLength(4);
  });

  it.each([0, 1, 2, 3])('der Frontposten nimmt in der Mitte jeder Seite an (Richtung %i)', (dir) => {
    const s = leer();
    const b = s.setze('posten', 0, 30, 30, dir);
    const offen = offene(s, b.id);
    expect(offen).toHaveLength(4);
    expect(new Set(offen.map(([f]) => f))).toEqual(new Set([[30, 31], [31, 30], [32, 31], [31, 32]].map(([x, y]) => feld(x, y))));
    expect(new Set(offen.map(([, d]) => d)).size).toBe(4);
  });
});
