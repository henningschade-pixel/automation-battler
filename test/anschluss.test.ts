// Vortex: ein Eingang, per Forschung bis neun. Frontposten: ein Eingang in der Mitte der Rückseite.
import { describe, expect, it } from 'vitest';
import { FORSCHUNG, VORTEX_PLAETZE } from '../src/config';
import { parse } from '../src/sim/formen';
import { DX, DY, feld, nachbar, gegen, W } from '../src/sim/raster';
import { Sim } from '../src/sim/sim';
import { RAND_STELLEN, stelle, stelleBei, ueblich } from '../src/sim/anschluss';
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
      expect([offene(s, 1).length, s.offeneEingaenge(0)]).toEqual([n, 1]); // erforscht, aber noch ohne Ort
      s.anwenden({ t: 'eingang', p: 0, platz: ueblich(s.front(0), n) });
      expect([offene(s, 1).length, s.offeneEingaenge(0)]).toEqual([n + 1, 0]);
    }
    expect(VORTEX_PLAETZE).toHaveLength(9);
    expect(FORSCHUNG.eingang).toHaveLength(8);
  });

  it('jeder neue Eingang sitzt dort, wohin man ihn setzt', () => {
    const s = new Sim(1, { ohneVorkommen: true });
    const { x, y } = s.vortex(0);
    s.seiten[0].punkte = 10000;
    s.anwenden({ t: 'eingang', p: 0, platz: 9 }); // ohne Forschung nichts
    expect(offene(s, 1)).toHaveLength(1);
    s.anwenden({ t: 'research', p: 0, was: 'eingang' });
    for (const platz of [1, -1, 12, 1.5]) s.anwenden({ t: 'eingang', p: 0, platz }); // belegt oder unsinnig
    expect(s.offeneEingaenge(0)).toBe(1);
    s.anwenden({ t: 'eingang', p: 0, platz: 9 }); // Nordseite, linkes Feld
    expect(offene(s, 1)).toContainEqual([feld(x, y), 1]);
    s.anwenden({ t: 'eingang', p: 0, platz: 10 }); // kein dritter ohne Forschung
    expect(offene(s, 1)).toHaveLength(2);
  });

  it('ein Klick an den Rand meint die Stelle davor', () => {
    const [x, y] = [30, 30];
    // jede Stelle wiederfinden: knapp innerhalb der Randmitte ihres Feldes
    for (let n = 0; n < RAND_STELLEN; n++) {
      const e = stelle(x, y, n);
      const px = (e.f % W) + 0.5 - 0.4 * DX[e.d], py = Math.floor(e.f / W) + 0.5 - 0.4 * DY[e.d];
      expect(stelleBei(x, y, px, py), String(n)).toBe(n);
    }
    expect(stelleBei(x, y, 31.5, 31.5)).toBeNull(); // Mitte
    expect(stelleBei(x, y, 36, 31)).toBeNull(); // weit weg
  });

  it.each([0, 1, 2, 3])('der Frontposten nimmt nur hinten in der Mitte an (Richtung %i)', (dir) => {
    const s = leer();
    const b = s.setze('posten', 0, 30, 30, dir);
    const hinten = [[30, 31], [31, 30], [32, 31], [31, 32]][dir];
    expect(offene(s, b.id)).toEqual([[feld(hinten[0], hinten[1]), dir]]);
  });
});
