// Henning: Klick wählt das Feld, Doppelklick das ganze Band, Umschalt-Klick bis hier, Alt-Klick ab hier.
import { describe, expect, it } from 'vitest';
import { klickWahl, Klickart } from '../src/ansicht/auswahl';
import type { BauBild } from '../src/protokoll';
import type { Sim } from '../src/sim/sim';
import { baue, leer, quelle, weg } from './hilfen';

function kette(s: Sim, x: number, y: number, art: Klickart = 'bis') {
  const bauten = new Map<number, BauBild>([...s.bauten.values()].map((b) => [b.id, b as unknown as BauBild]));
  const belegt = new Map<number, BauBild>([...bauten.values()].flatMap((b) => b.felder.map((f) => [f, b] as const)));
  return klickWahl(s.bei(x, y) as unknown as BauBild, art, belegt, bauten)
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

describe('Klickarten', () => {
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

  it('Klick: nur das Feld', () => expect(kette(netz(), 12, 10, 'feld')).toEqual(['band 12,10']));
  it('Alt-Klick: alles ab hier, samt Abzweigen, ohne Zuflüsse', () =>
    expect(kette(netz(), 11, 10, 'ab')).toEqual(['band 11,10', 'band 12,10', 'band 13,11', 'band 14,10', 'verteiler 13,10']));
  it('Doppelklick: das ganze Band, auch Nebenäste', () => {
    expect(kette(netz(), 14, 10, 'ganz')).toEqual(alle);
    expect(kette(netz(), 13, 11, 'ganz')).toEqual(alle);
  });
  it('ab hier geht durch Brücken', () => {
    const s = leer();
    baue(s, 'band', 10, 10);
    s.anwenden({ t: 'dig', p: 0, x0: 11, y0: 10, x1: 13, y1: 10, dir: 0 });
    baue(s, 'band', 14, 10);
    expect(kette(s, 10, 10, 'ab')).toEqual(['band 10,10', 'band 14,10', 'untergrund 11,10', 'untergrund 13,10']);
  });
  it('Maschinen bleiben bei jeder Klickart nur sie selbst', () => {
    const s = leer();
    quelle(s, 'CuCuCuCu', 9, 10);
    baue(s, 'band', 10, 10);
    const b = s.bei(9, 10)!;
    for (const art of ['feld', 'bis', 'ab', 'ganz'] as const) expect(kette(s, 9, 10, art)).toEqual([`${b.art} ${b.x},${b.y}`]);
  });
});
