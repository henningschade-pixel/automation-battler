// Vortex: ein Eingang, per Forschung bis neun. Frontposten: ein Eingang in der Mitte der Rückseite.
import { describe, expect, it } from 'vitest';
import { FORSCHUNG, VORTEX_PLAETZE } from '../src/config';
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
  it('der Vortex hat anfangs einen, zur Front hin, und jede Forschung bringt einen dazu', () => {
    const s = new Sim(1, { ohneVorkommen: true });
    const { x, y } = s.vortex(0);
    expect(offene(s, 1)).toEqual([[feld(x + 2, y + 1), 2]]);
    const v1 = s.vortex(1);
    expect(offene(s, 2)).toEqual([[feld(v1.x, v1.y + 1), 0]]); // gedreht: Westseite
    s.seiten[0].punkte = 10000;
    for (let n = 1; n <= FORSCHUNG.eingang.length; n++) {
      s.anwenden({ t: 'research', p: 0, was: 'eingang' });
      expect(offene(s, 1)).toHaveLength(n + 1);
    }
    expect(VORTEX_PLAETZE).toHaveLength(9);
    expect(FORSCHUNG.eingang).toHaveLength(8);
  });

  it.each([0, 1, 2, 3])('der Frontposten nimmt nur hinten in der Mitte an (Richtung %i)', (dir) => {
    const s = leer();
    const b = s.setze('posten', 0, 30, 30, dir);
    const hinten = [[30, 31], [31, 30], [32, 31], [31, 32]][dir];
    expect(offene(s, b.id)).toEqual([[feld(hinten[0], hinten[1]), dir]]);
  });
});
