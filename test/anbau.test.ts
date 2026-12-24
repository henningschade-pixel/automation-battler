// Henning: Verteiler direkt an jeden Anschluss, und jedes Gebäude darf über und an eigene Bänder.
import { describe, expect, it } from 'vitest';
import { parse } from '../src/sim/formen';
import { baue, lauf, leer, quelle } from './hilfen';

const KREIS = parse('CuCuCuCu');

describe('Verteiler direkt am Anschluss', () => {
  it('nimmt direkt am Ausgang an und gibt direkt an Maschinen weiter', () => {
    const s = leer();
    quelle(s, KREIS, 10, 10);
    baue(s, 'verteiler', 11, 10);
    const rotor = baue(s, 'rotor', 12, 10);
    lauf(s, 300);
    expect(rotor.aus[0] || rotor.ein[0] || rotor.arbeit[0]).toBeTruthy();
  });

  it('gibt an den nächsten Verteiler weiter, ohne zurückzuschicken', () => {
    const s = leer();
    quelle(s, KREIS, 10, 10);
    const a = baue(s, 'verteiler', 11, 10), b = baue(s, 'verteiler', 12, 10);
    const ende = baue(s, 'band', 13, 10);
    lauf(s, 600);
    expect(ende.ware).toBe(KREIS);
    lauf(s, 600); // Stau: nichts pendelt
    expect(b.her).toBe(0);
    expect(a.her).toBe(0);
  });

  it('wirft nichts in einen Müllschlucker daneben', () => {
    const s = leer();
    quelle(s, KREIS, 10, 10);
    const v = baue(s, 'verteiler', 11, 10);
    baue(s, 'muell', 11, 11);
    lauf(s, 300);
    expect(v.ware).toBe(KREIS);
  });
});

describe('Bauen über Bänder', () => {
  it.each(['zerschneider', 'stapler', 'rotor', 'muell', 'posten'] as const)('%s ersetzt eigene Bänder darunter', (art) => {
    const s = leer();
    for (const y of [10, 11]) for (const x of [10, 11]) baue(s, 'band', x, y);
    baue(s, art, 10, 10);
    expect(s.bei(10, 10)!.art).toBe(art);
    expect([...s.bauten.values()].filter((q) => q.art === 'band').every((q) => !q.felder.some((f) => s.bei(10, 10)!.felder.includes(f)))).toBe(true);
  });

  it('der Extraktor auch, aber nicht über andere Gebäude oder fremde Bänder', () => {
    const s = leer();
    quelle(s, KREIS, 10, 10);
    s.anwenden({ t: 'remove', p: 0, x: 10, y: 10 });
    baue(s, 'band', 10, 10);
    baue(s, 'extraktor', 10, 10);
    baue(s, 'rotor', 12, 11);
    s.anwenden({ t: 'place', p: 0, art: 'zerschneider', x: 12, y: 10, dir: 0 });
    expect(s.bei(12, 10)).toBeUndefined();
    s.anwenden({ t: 'place', p: 1, art: 'band', x: 20, y: 10, dir: 0 });
    s.anwenden({ t: 'place', p: 0, art: 'rotor', x: 20, y: 10, dir: 0 });
    expect(s.bei(20, 10)!.art).toBe('band');
  });
});
