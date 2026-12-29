// Henning: Klicks auf dasselbe Feld wählen der Reihe nach Feld, bis hier, ab hier, ganzes Band.
import { describe, expect, it } from 'vitest';
import { klickWahl } from '../src/ansicht/auswahl';
import type { BauBild } from '../src/protokoll';
import type { Sim } from '../src/sim/sim';
import { baue, leer, quelle, weg } from './hilfen';

function kette(s: Sim, x: number, y: number, n = 2) {
  const bauten = new Map<number, BauBild>([...s.bauten.values()].map((b) => [b.id, b as unknown as BauBild]));
  const belegt = new Map<number, BauBild>([...bauten.values()].flatMap((b) => b.felder.map((f) => [f, b] as const)));
  return klickWahl(s.bei(x, y) as unknown as BauBild, n, belegt, bauten)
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

describe('Klickfolge', () => {
  // Stamm nach Osten, Einmündung bei (12,10) von unten, Verteiler bei (13,10) mit Abzweig nach Süden
  const netz = () => {
    const s = leer();
    for (const x of [10, 11, 12]) baue(s, 'band', x, 10);
    baue(s, 'band', 12, 11, 3);
    baue(s, 'verteiler', 13, 10);
    baue(s, 'band', 14, 10);
    baue(s, 'band', 13, 11, 1);
    return s;
  };
  const alle = ['band 10,10', 'band 11,10', 'band 12,10', 'band 12,11', 'band 13,11', 'band 14,10', 'verteiler 13,10'];

  it('erster Klick: nur das Feld', () => expect(kette(netz(), 12, 10, 1)).toEqual(['band 12,10']));
  it('dritter Klick: alles ab hier, samt Abzweigen, ohne Zuflüsse', () =>
    expect(kette(netz(), 11, 10, 3)).toEqual(['band 11,10', 'band 12,10', 'band 13,11', 'band 14,10', 'verteiler 13,10']));
  it('vierter Klick: das ganze Band, auch Nebenäste', () => {
    expect(kette(netz(), 14, 10, 4)).toEqual(alle);
    expect(kette(netz(), 13, 11, 4)).toEqual(alle);
  });
  it('ab hier geht durch Brücken', () => {
    const s = leer();
    baue(s, 'band', 10, 10);
    s.anwenden({ t: 'dig', p: 0, x0: 11, y0: 10, x1: 13, y1: 10, dir: 0 });
    baue(s, 'band', 14, 10);
    expect(kette(s, 10, 10, 3)).toEqual(['band 10,10', 'band 14,10', 'untergrund 11,10', 'untergrund 13,10']);
  });
  it('Maschinen bleiben bei jedem Klick nur sie selbst', () => {
    const s = leer();
    quelle(s, 'CuCuCuCu', 9, 10);
    baue(s, 'band', 10, 10);
    const b = s.bei(9, 10)!;
    for (const n of [1, 2, 3, 4]) expect(kette(s, 9, 10, n)).toEqual([`${b.art} ${b.x},${b.y}`]);
  });
});
