import { describe, expect, it } from 'vitest';
import { Bauen, Verlauf } from '../src/ansicht/rueck';
import type { BauBild } from '../src/protokoll';
import type { Sim } from '../src/sim/sim';
import { baue, leer } from './hilfen';

function spiel() {
  const s = leer(), v = new Verlauf();
  const bilder = () => new Map<number, BauBild>([...s.bauten.values()].map((b) => [b.id, { ...b }]));
  const bei = (x: number, y: number) => s.bei(x, y) as BauBild | undefined;
  const tu = (c: Bauen) => { v.merke(c, bei, bilder()); s.anwenden(c); };
  const zurueck = () => { for (const c of v.zurueck(bei)) s.anwenden(c); v.beginne(); };
  const stand = () => [...s.bauten.values()].filter((b) => b.art !== 'vortex').map((b) => `${b.art} ${b.x},${b.y} ${b.dir}`).sort();
  return { s, v, tu, zurueck, stand };
}
const band = (x: number, dir = 0, y = 10): Bauen => ({ t: 'place', p: 0, art: 'band', x, y, dir });
const weg = (x: number, y = 10): Bauen => ({ t: 'remove', p: 0, x, y });

describe('Rückgängig', () => {
  it('nimmt Schritt für Schritt zurück, was gebaut wurde', () => {
    const { v, tu, zurueck, stand } = spiel();
    v.beginne(); tu(band(10)); tu(band(11));
    v.beginne(); tu(band(12));
    zurueck(); expect(stand()).toHaveLength(2);
    zurueck(); expect(stand()).toEqual([]);
    zurueck(); expect(stand()).toEqual([]);
  });

  it('stellt Abgerissenes wieder her, auch eine Brücke als Paar', () => {
    const { s, v, tu, zurueck, stand } = spiel();
    baue(s, 'zerschneider', 10, 10, 0);
    s.anwenden({ t: 'dig', p: 0, x0: 14, y0: 10, x1: 16, y1: 10, dir: 0 });
    const vorher = stand();
    expect(vorher).toHaveLength(3);
    v.beginne(); tu(weg(10)); tu(weg(10, 11)); tu(weg(16)); // zweimal dieselbe Maschine zählt einmal
    expect(stand()).toEqual([]);
    zurueck();
    expect(stand()).toEqual(vorher);
  });

  it('dreht Bänder zurück und gibt das Band unter einem Verteiler wieder', () => {
    const { s, v, tu, zurueck, stand } = spiel();
    baue(s, 'band', 10, 10, 0); baue(s, 'band', 11, 10, 0);
    const vorher = stand();
    v.beginne(); tu(band(10, 1)); tu({ t: 'place', p: 0, art: 'verteiler', x: 11, y: 10, dir: 0 });
    zurueck();
    expect(stand()).toEqual(vorher);
  });

  it('reißt nichts ab, was schon vorher dort stand', () => {
    const { s, v, tu, zurueck, stand } = spiel();
    baue(s, 'rotor', 10, 10, 0);
    v.beginne(); tu(band(10)); // abgelehnt
    zurueck();
    expect(stand()).toHaveLength(1);
  });
});

describe('Rückgängig über Bänder', () => {
  it('gibt alle Bänder unter einer Maschine wieder', () => {
    const { s, v, tu, zurueck, stand } = spiel();
    baue(s, 'band', 10, 10, 0); baue(s, 'band', 10, 11, 0);
    const vorher = stand();
    v.beginne(); tu({ t: 'place', p: 0, art: 'zerschneider', x: 10, y: 10, dir: 0 });
    expect(stand()).toEqual(['zerschneider 10,10 0']);
    zurueck();
    expect(stand()).toEqual(vorher);
  });
});

describe('Rückgängig nach einer Brücke', () => {
  it('gibt die Bänder unter den Schächten wieder', () => {
    const { s, v, tu, zurueck, stand } = spiel();
    baue(s, 'band', 10, 10, 0); baue(s, 'band', 12, 10, 0);
    const vorher = stand();
    v.beginne(); tu({ t: 'dig', p: 0, x0: 10, y0: 10, x1: 12, y1: 10, dir: 0 });
    expect(stand()).toHaveLength(2);
    zurueck();
    expect(stand()).toEqual(vorher);
  });
});
