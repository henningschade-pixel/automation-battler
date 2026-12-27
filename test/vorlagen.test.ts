import { GEBIET } from '../src/config';
import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { kartePasst, maengel, mitVortexen, neueKarte, pruefeKarte, setzeVortex, standardVorlage, male, partner } from '../src/sim/landkarte';
import { STANDARDKARTEN } from '../src/sim/vorlagen';

const ZWEI = [0, 1], ZU_ZWEIT = [0, 0, 1, 1];

describe('Karten für zwei gegen zwei', () => {
  const leer = () => neueKarte('Vier', 144, 120, 'kreuz', 4);
  it('stellt die Teams links und rechts, gespiegelt', () => {
    expect(leer().vortex).toEqual([[9, 27], [9, 90], [132, 27], [132, 90]]);
  });
  it('spiegelt Gemaltes in alle vier Ecken', () => {
    const k = leer();
    male(k, 30, 10, 'K', 1);
    for (const [x, y] of [[30, 10], [113, 10], [30, 109], [113, 109]]) expect(k.felder[y * k.breite + x]).toBe('K');
    expect(partner(k, 30, 10)).toEqual([113, 10]);
  });
  it('führt den Verbündeten beim Verschieben mit', () => {
    const k = leer();
    setzeVortex(k, 1, 30, 80);
    expect(k.vortex).toEqual([[30, 39], [30, 78], [111, 39], [111, 78]]);
  });
  it('wechselt zwischen zwei und vier Vortexen', () => {
    const k = mitVortexen(standardVorlage(), 4);
    expect([k.vortex.length, k.symmetrie]).toEqual([4, 'kreuz']);
    expect(mitVortexen(k, 2).vortex).toHaveLength(2);
  });
  it('passt nur zu zwei Teams zu zweit', () => {
    expect(kartePasst(leer(), ZU_ZWEIT)).toBe(true);
    for (const teams of [ZWEI, [0, 1, 2, 3], [0, 0, 0, 1], [0, 0, 1]]) expect(kartePasst(leer(), teams)).toBe(false);
    expect(kartePasst(standardVorlage(), ZWEI)).toBe(true);
    expect(kartePasst(standardVorlage(), ZU_ZWEIT)).toBe(false);
  });
  it('übersteht Speichern und Laden', () => {
    expect(pruefeKarte(JSON.parse(JSON.stringify(leer())))).toEqual(leer());
  });
});

describe('neue Standardkarten', () => {
  const namen = STANDARDKARTEN.map((k) => k.name);
  it('sind hauptsächlich für eins gegen eins, einige für zwei gegen zwei', () => {
    expect(STANDARDKARTEN.filter((k) => k.vortex.length === 2).length).toBeGreaterThanOrEqual(4);
    expect(STANDARDKARTEN.filter((k) => k.vortex.length === 4).length).toBeGreaterThanOrEqual(2);
    expect(new Set(namen).size).toBe(namen.length);
  });
  describe.each(STANDARDKARTEN.map((k) => [k.name, k] as const))('%s', (_, k) => {
    it('ist eine heile, spielbare Karte', () => {
      expect(pruefeKarte(JSON.parse(JSON.stringify(k)))).toEqual(k);
      expect(maengel(k)).toEqual([]);
    });
    it('ist für alle Plätze gleich', () => {
      for (let y = 0; y < k.hoehe; y++)
        for (let x = 0; x < k.breite; x++) {
          const c = k.felder[y * k.breite + x];
          const bilder = k.vortex.length === 4 ? [[k.breite - 1 - x, y], [x, k.hoehe - 1 - y]] : [[partner(k, x, y)![0], partner(k, x, y)![1]]];
          for (const [a, b] of bilder) if (k.felder[b * k.breite + a] !== c) throw new Error(`ungleich bei ${x},${y}`);
        }
    });
    it('hat schwächende Türme, für alle Plätze gleich weit', () => {
      const t = k.tuerme!;
      expect(t.length).toBe(k.vortex.length);
      const nah = k.vortex.map(([vx, vy]) => Math.min(...t.map(([x, y]) => (x - vx) ** 2 + (y - vy) ** 2)));
      expect(new Set(nah).size).toBe(1);
    });
    it('hat Gräben, die erst eine ausgebaute Brücke überwindet', () => {
      expect(k.felder).toContain('#');
    });
    it('gibt jedem nur die reine Grundform im Startgebiet: Mischfelder, Stern und Farben liegen außerhalb', () => {
      const s = new Sim(1, { teams: k.vortex.length === 4 ? ZU_ZWEIT : ZWEI, karte: k });
      expect([s.vortex(0).x, s.vortex(0).y]).toEqual(k.vortex[0]);
      for (let p = 0; p < k.vortex.length; p++) {
        const [vx, vy] = k.vortex[p];
        const nah = new Set([...k.felder].filter((c, f) => (f % k.breite - vx - 1) ** 2 + (Math.floor(f / k.breite) - vy - 1) ** 2 <= GEBIET.startRadius ** 2));
        expect(['K', '1', '2', '3', '4', '5', '6', 'S', 'g'].filter((z) => nah.has(z))).toEqual(['K']);
      }
    });
  });
});
