import { describe, expect, it } from 'vitest';
import { BAND_TICKS } from '../src/config';
import { parse } from '../src/sim/formen';
import { Sim } from '../src/sim/sim';
import { baue, lauf, leer, weg } from './hilfen';

const KREIS = parse('CuCuCuCu');

/** hält das erste Feld voll und zählt, was am Ende (vor dem Müll) ankommt */
function durchsatz(s: Sim, x: number, y: number, letztes: [number, number], ticks = 12000) {
  const erstes = s.bei(x, y)!, ende = s.bei(...letztes)!;
  let n = 0;
  for (let t = -2000; t < ticks; t++) {
    if (!erstes.ware) erstes.ware = KREIS, (erstes.alter = 0);
    s.schritt();
    if (t >= 0 && ende.ware && ende.alter === 0) n++; // eben erst angekommen
  }
  return n;
}

const soll = (stufe: number, ticks = 12000) => ticks / BAND_TICKS[stufe];
const genau = (ist: number, ziel: number) => expect(Math.abs(ist - ziel) / ziel).toBeLessThanOrEqual(0.01);

describe.each([0, 1, 2, 3, 4])('Bandtempo, Stufe %i', (stufe) => {
  it.each([false, true])('volles Band liefert die Sollmenge (rückwärts gebaut: %s)', (rueck) => {
    const s = leer();
    s.seiten[0].forschung.band = stufe;
    weg(s, [[20, 2], [40, 2], [40, 8], [25, 8], [25, 12]], rueck);
    baue(s, 'muell', 25, 12);
    genau(durchsatz(s, 20, 2, [25, 11]), soll(stufe));
  });

  it('auch durch Untergrund und Verteiler', () => {
    const s = leer();
    s.seiten[0].forschung.band = stufe;
    weg(s, [[20, 2], [24, 2]]);
    s.anwenden({ t: 'dig', p: 0, x0: 24, y0: 2, x1: 29, y1: 2, dir: 0 });
    weg(s, [[30, 2], [36, 2]]);
    baue(s, 'verteiler', 36, 2);
    weg(s, [[37, 2], [40, 2]]);
    baue(s, 'muell', 40, 2);
    genau(durchsatz(s, 20, 2, [39, 2]), soll(stufe));
  });
});

describe('Verteiler, Einmündung, Ring, Untergrund', () => {
  const zaehle = (s: Sim) => [...s.bauten.values()].reduce((n, b) => n + (b.ware ? 1 : 0) + b.schlange.length, 0);

  it('verteilt reihum auf wegführende Bänder', () => {
    const s = leer();
    weg(s, [[20, 10], [23, 10]]);
    baue(s, 'verteiler', 23, 10);
    weg(s, [[23, 9], [23, 3]]); weg(s, [[24, 10], [30, 10]]); weg(s, [[23, 11], [23, 17]]);
    const erstes = s.bei(20, 10)!;
    for (let i = 0; i < 9; i++) { erstes.ware = KREIS; erstes.alter = 0; lauf(s, 20); }
    lauf(s, 400);
    const auf = (xy: [number, number][]) => xy.filter(([x, y]) => s.bei(x, y)!.ware).length;
    expect(auf([[23, 4], [23, 5], [23, 6]])).toBe(3);
    expect(auf([[29, 10], [28, 10], [27, 10]])).toBe(3);
    expect(auf([[23, 16], [23, 15], [23, 14]])).toBe(3);
  });

  it('lässt an einer Einmündung beide Zuläufe gleich oft durch', () => {
    const s = leer();
    weg(s, [[20, 10], [30, 10]]); weg(s, [[25, 7], [25, 10]]);
    baue(s, 'muell', 30, 10);
    const a = s.bei(20, 10)!, b = s.bei(25, 7)!;
    let na = 0, nb = 0;
    for (let t = 0; t < 4000; t++) {
      if (!a.ware) a.ware = KREIS, (a.alter = 0), na++;
      if (!b.ware) b.ware = parse('RuRuRuRu'), (b.alter = 0), nb++;
      s.schritt();
    }
    expect(Math.abs(na - nb)).toBeLessThanOrEqual(8);
  });

  it('lässt einen vollen Ring weiterlaufen', () => {
    const s = leer();
    weg(s, [[20, 10], [23, 10], [23, 13], [20, 13], [20, 10]]);
    const ring = [...s.bauten.values()].filter((b) => b.art === 'band');
    ring.forEach((b, i) => (b.ware = i + 4));
    lauf(s, 20);
    expect(ring.map((b) => b.ware).sort((a, b) => a - b)).toEqual(ring.map((_, i) => i + 4));
    expect(ring[1].ware).toBe(4);
  });

  it('nimmt keine Ware von vorn an und verliert keine', () => {
    const s = leer();
    weg(s, [[20, 10], [23, 10]]); weg(s, [[24, 10], [23, 10]]);
    s.bei(20, 10)!.ware = KREIS;
    lauf(s, 200);
    expect(s.bei(22, 10)!.ware).toBe(KREIS);
    expect(zaehle(s)).toBe(1);
  });

  it('Untergrund staut sich ohne Verlust und gibt nach dem Stau alles her', () => {
    const s = leer();
    weg(s, [[20, 10], [23, 10]]);
    s.anwenden({ t: 'dig', p: 0, x0: 23, y0: 10, x1: 28, y1: 10, dir: 0 });
    baue(s, 'band', 29, 10);
    const erstes = s.bei(20, 10)!;
    let rein = 0;
    for (let t = 0; t < 1000; t++) {
      if (!erstes.ware) erstes.ware = KREIS, (erstes.alter = 0), rein++;
      s.schritt();
    }
    expect(zaehle(s)).toBe(rein);
  });

  it('Untergrundwege kreuzen sich nicht, Abreißen räumt beide Schächte', () => {
    const s = leer();
    s.anwenden({ t: 'dig', p: 0, x0: 24, y0: 10, x1: 26, y1: 10, dir: 0 });
    s.anwenden({ t: 'dig', p: 0, x0: 26, y0: 9, x1: 26, y1: 11, dir: 1 });
    const zweiter = s.bei(26, 9)!;
    expect(zweiter.weg.length).toBe(3); // Umweg um den anderen Schacht statt Kreuzung
    s.anwenden({ t: 'remove', p: 0, x: 26, y: 10 });
    expect(s.bei(24, 10)).toBeUndefined();
    expect(s.unter.filter((u) => u && u !== zweiter.id)).toHaveLength(0);
  });
});

describe('sehr lange Bänder', () => {
  it('eine volle Kette über die ganze Karte läuft ohne Überlauf und ohne Verlust', () => {
    const s = leer();
    for (const b of [...s.bauten.values()]) s.entferne(b);
    const p: [number, number][] = [];
    for (let r = 0; r < 60; r++) p.push(r % 2 ? [95, r] : [0, r], r % 2 ? [0, r] : [95, r]);
    weg(s, p);
    const baender = [...s.bauten.values()];
    baender.forEach((b) => (b.ware = KREIS));
    lauf(s, 60);
    expect(baender.length).toBeGreaterThan(5700);
    expect(baender.every((b) => b.ware === KREIS)).toBe(true);
    s.anwenden({ t: 'remove', p: 0, x: 1, y: 59 }); // vorderstes Band weg: der Rest staut sich
    lauf(s, 60);
    expect([...s.bauten.values()].filter((b) => b.ware)).toHaveLength(baender.length - 1);
  });
});
