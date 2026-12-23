import './klein';
import { describe, expect, it } from 'vitest';
import { STUFEN } from '../src/config';
import { code, parse } from '../src/sim/formen';
import { H, W } from '../src/sim/raster';
import { Sim } from '../src/sim/sim';
import { fabrikStufe5, lauf, leer } from './hilfen';

describe('Fabrik und Vortex', () => {
  it('baut Stufe 5 und der Vortex nimmt sie an', () => {
    const s = leer();
    fabrikStufe5(s);
    lauf(s, 6000);
    const [seite] = s.seiten, vorher = seite.geliefert[4];
    lauf(s, 1200);
    expect(seite.geliefert.slice(0, 4)).toEqual([0, 0, 0, 0]);
    expect(seite.geliefert[4] - vorher).toBe(30); // eine Minute: so viel, wie ein Extraktor je Rohstoff hergibt
    expect(seite.punkte).toBe(seite.geliefert[4] * STUFEN[4].punkte);
  });

  it('lässt andere Formen auf dem Band stehen', () => {
    const s = leer();
    s.anwenden({ t: 'place', p: 0, art: 'band', x: 12, y: 28, dir: 2 });
    s.bei(12, 28)!.ware = parse('CuCuCuCu');
    lauf(s, 100);
    expect([code(s.bei(12, 28)!.ware), s.seiten[0].punkte]).toEqual(['CuCuCuCu', 0]);
  });
});

describe('Karte', () => {
  const s = new Sim(7);
  it('ist um 180° drehsymmetrisch, mit je einem Vortex', () => {
    expect(s.vorkommen).toHaveLength(W * H);
    expect(s.vorkommen.slice().reverse()).toEqual(s.vorkommen);
    expect([s.bei(10, 28)?.p, s.bei(W - 11, H - 29)?.p]).toEqual([0, 1]);
  });
  it('hat alle Rohstoffe und keine unter einem Vortex', () => {
    const arten = new Set(s.vorkommen.filter(Boolean));
    expect(arten).toEqual(new Set([1, 2, 3, ...['CuCuCuCu', 'RuRuRuRu', 'SuSuSuSu'].map(parse)]));
    for (const b of s.bauten.values()) for (const f of b.felder) expect(s.vorkommen[f]).toBe(0);
  });
  it('erlaubt Extraktoren nur auf Vorkommen und nichts übereinander', () => {
    expect(s.darfSetzen('extraktor', 0, 0, 0)).toBe(false);
    expect(s.darfSetzen('extraktor', 4, 22, 0)).toBe(true);
    expect(s.darfSetzen('band', 10, 28, 0)).toBe(false);
    expect(s.darfSetzen('stapler', 50, H - 1, 0)).toBe(false); // zweites Feld außerhalb
  });
});

describe('Gleichlauf', () => {
  const partie = () => {
    const s = new Sim(3, { ohneVorkommen: true, frei: true });
    fabrikStufe5(s);
    for (let t = 0; t < 12000; t++) {
      if (t === 3000) s.befehle.push({ t: 'remove', p: 0, x: 23, y: 4 });
      if (t === 3600) s.befehle.push({ t: 'place', p: 0, art: 'band', x: 23, y: 4, dir: 0 });
      s.schritt();
    }
    return s;
  };

  it('zwei Läufe über 10 Minuten haben dieselbe Prüfsumme', () => {
    const a = partie(), b = partie();
    expect(a.pruefsumme()).toBe(b.pruefsumme());
    expect(a.seiten[0].punkte).toBeGreaterThan(0);
  });

  it('die Prüfsumme bemerkt eine falsche dritte Ebene', () => {
    const s = leer();
    s.anwenden({ t: 'place', p: 0, art: 'band', x: 20, y: 20, dir: 0 });
    s.bei(20, 20)!.ware = parse('CuCuCuCu:CuCuCuCu:SgSgSgSg');
    const a = s.pruefsumme();
    s.bei(20, 20)!.ware = parse('CuCuCuCu:CuCuCuCu:SrSrSrSr');
    expect(s.pruefsumme()).not.toBe(a);
  });

  it('die Simulation nutzt nichts, was zwischen Rechnern abweichen kann', () => {
    const dateien = import.meta.glob('../src/sim/*.ts', { query: '?raw', import: 'default', eager: true });
    expect(Object.keys(dateien).length).toBeGreaterThan(5);
    for (const [name, text] of Object.entries(dateien))
      // einzige Ausnahme: die auf 24 Bit gerundete Abfalltabelle in gebiet.ts
      expect((text as string).replace('Math.round(Math.exp(-1 / (10 * reichweite)) * 16777216) / 16777216', ''), name)
        .not.toMatch(/Math\.(random|sin|cos|exp|hypot)|\bDate\b/);
  });
});
