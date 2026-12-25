// Henning: Doppelklick auf ein Band wählt alles, was auf diesen Punkt zuläuft.
import { describe, expect, it } from 'vitest';
import { zulaufKette } from '../src/ansicht/auswahl';
import type { BauBild } from '../src/protokoll';
import type { Sim } from '../src/sim/sim';
import { baue, leer, quelle, weg } from './hilfen';

function kette(s: Sim, x: number, y: number) {
  const bauten = new Map<number, BauBild>([...s.bauten.values()].map((b) => [b.id, b as unknown as BauBild]));
  const belegt = new Map<number, BauBild>([...bauten.values()].flatMap((b) => b.felder.map((f) => [f, b] as const)));
  return zulaufKette(s.bei(x, y) as unknown as BauBild, belegt, bauten)
    .map((id) => { const b = bauten.get(id)!; return `${b.art} ${b.x},${b.y}`; }).sort();
}

describe('Zulauf-Kette', () => {
  it('nimmt alles stromaufwärts samt Einmündung, nichts stromabwärts', () => {
    const s = leer();
    weg(s, [[10, 10], [14, 10]]);
    weg(s, [[12, 12], [12, 10]]); // mündet bei (12,10) von unten ein
    expect(kette(s, 12, 10)).toEqual(['band 10,10', 'band 11,10', 'band 12,10', 'band 12,11', 'band 12,12']);
  });

  it('hört an Maschinen auf und läuft nicht in abzweigende Äste eines Verteilers', () => {
    const s = leer();
    quelle(s, 'CuCuCuCu', 9, 10);
    baue(s, 'band', 10, 10);
    baue(s, 'verteiler', 11, 10);
    baue(s, 'band', 12, 10);
    baue(s, 'band', 11, 11, 1); // zweiter Ausgang des Verteilers
    expect(kette(s, 12, 10)).toEqual(['band 10,10', 'band 12,10', 'verteiler 11,10']);
  });

  it('geht durch Brücken und Filter', () => {
    const s = leer();
    baue(s, 'band', 10, 10);
    s.anwenden({ t: 'dig', p: 0, x0: 11, y0: 10, x1: 13, y1: 10, dir: 0 });
    baue(s, 'filter', 14, 10);
    baue(s, 'band', 15, 10);
    expect(kette(s, 15, 10)).toEqual(['band 10,10', 'band 15,10', 'filter 14,10', 'untergrund 11,10', 'untergrund 13,10']);
  });
});
