// Filter: lässt die gewählte Ware geradeaus durch und schiebt alles andere zur Seite.
import { describe, expect, it } from 'vitest';
import { drehe, kopiere, spiegle } from '../src/ansicht/auswahl';
import { parse, rotate } from '../src/sim/formen';
import { Sim } from '../src/sim/sim';
import { baue, lauf, leer } from './hilfen';

const KREIS = parse('SuSuSuSu'), ZIEL = parse('CuCu----'), ZIEL1 = parse('CuCuCuCu');

/** Filter bei (10,10) nach Osten, dahinter geradeaus und rechts (Süden) je ein Band; spiegel: Norden */
function aufbau(filter: number, spiegel = false) {
  const s = leer();
  s.anwenden({ t: 'place', p: 0, art: 'filter', x: 10, y: 10, dir: 0, spiegel, filter });
  const gerade = baue(s, 'band', 11, 10), rechts = baue(s, 'band', 10, 11, 1), links = baue(s, 'band', 10, 9, 3);
  const gib = (ware: number) => {
    expect(s.annehmen(0, s.bei(10, 10)!.felder[0], 0, ware)).toBe(true);
    lauf(s, 40);
  };
  return { s, gerade, rechts, links, gib };
}

describe('Filter', () => {
  it('lässt genau die gewählte Form durch, alles andere geht nach rechts', () => {
    const a = aufbau(ZIEL);
    a.gib(ZIEL);
    expect([a.gerade.ware, a.rechts.ware]).toEqual([ZIEL, 0]);
    const c = aufbau(ZIEL);
    c.gib(rotate(ZIEL)); // gedreht ist eine andere Form
    expect([c.gerade.ware, c.rechts.ware]).toEqual([0, rotate(ZIEL)]);
    const b = aufbau(ZIEL);
    b.gib(KREIS);
    expect([b.gerade.ware, b.rechts.ware]).toEqual([0, KREIS]);
  });

  it('ohne Auswahl lässt er die Zielformen durch, die gerade zählen', () => {
    const a = aufbau(0);
    a.gib(ZIEL1); // ohne Forschung zählt nur Stufe 1, der rohe Kreis
    expect(a.gerade.ware).toBe(ZIEL1);
    const b = aufbau(0);
    b.gib(KREIS);
    expect(b.rechts.ware).toBe(KREIS);
  });

  it('gespiegelt geht der Rest nach links', () => {
    const a = aufbau(ZIEL, true);
    a.gib(KREIS);
    expect([a.links.ware, a.rechts.ware]).toEqual([KREIS, 0]);
  });

  it('staut, wenn die Seite fehlt, und nimmt nur von hinten an', () => {
    const s = leer();
    s.anwenden({ t: 'place', p: 0, art: 'filter', x: 10, y: 10, dir: 0, filter: ZIEL });
    const f = s.bei(10, 10)!;
    expect(s.annehmen(0, f.felder[0], 1, KREIS)).toBe(false);
    s.annehmen(0, f.felder[0], 0, KREIS);
    lauf(s, 100);
    expect(f.ware).toBe(KREIS);
    baue(s, 'muell', 10, 11);
    lauf(s, 1);
    expect(f.ware).toBe(0);
  });

  it('lässt sich auf ein volles Band setzen und später umstellen', () => {
    const s = leer();
    const band = baue(s, 'band', 10, 10);
    band.ware = KREIS;
    s.anwenden({ t: 'place', p: 0, art: 'filter', x: 10, y: 10, dir: 0, filter: ZIEL });
    expect([s.bei(10, 10)!.art, s.bei(10, 10)!.ware, s.bei(10, 10)!.weiche![0]]).toEqual(['filter', KREIS, [ZIEL]]);
    const vorher = s.pruefsumme();
    s.anwenden({ t: 'place', p: 0, art: 'filter', x: 10, y: 10, dir: 0, filter: KREIS });
    expect(s.bei(10, 10)!.weiche).toEqual([[KREIS], [], []]);
    expect(s.pruefsumme()).not.toBe(vorher);
  });

  it('behält beim Kopieren, Drehen und Spiegeln seine Einstellung', () => {
    const s = new Sim(1, { ohneVorkommen: true, frei: true });
    s.anwenden({ t: 'place', p: 0, art: 'filter', x: 10, y: 10, dir: 0, filter: ZIEL });
    const b = s.bei(10, 10)!;
    const v = spiegle(drehe(kopiere([{ ...b, einstieg: false }])));
    expect(v.teile[0]).toMatchObject({ art: 'filter', weiche: [[ZIEL], [], []], spiegel: true });
  });
});
