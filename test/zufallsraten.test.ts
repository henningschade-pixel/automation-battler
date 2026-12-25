// Spieloption Raten: Standard, je Partie ausgelost (passt trotzdem zueinander und zum Band) oder selbst eingestellt.
import { describe, expect, it } from 'vitest';
import { lageText, raten } from '../src/ansicht/texte';
import { TICKS_PRO_SEKUNDE, ZUFALLSRATEN, type Forschung } from '../src/config';
import { Gast, Gastgeber } from '../src/net/gleichlauf';
import type { InfoBild } from '../src/protokoll';
import { KI } from '../src/sim/ki';
import { parse } from '../src/sim/formen';
import { jeMinute } from '../src/sim/bauplan';
import { Sim } from '../src/sim/sim';
import { liesRaten, STANDARD, STANDARD_RATEN, werteFuer, zieheWerte } from '../src/sim/werte';
import { lauf, quelle, baue, weg } from './hilfen';

const MASCHINEN = ['extraktor', 'zerschneider', 'rotor', 'stapler', 'faerber'] as const;
const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const ohne: Record<Forschung, number> = { stufe: 0, posten: 0, band: 0, foerderung: 0, maschine: 0, frontTempo: 0, tunnel: 0 };

describe('Zufällige Raten', () => {
  it('jede Rate ist ein Vielfaches von 5, füllt das Band mit ganzen Maschinen und hat ganze Takte', () => {
    for (const seed of SEEDS) {
      const w = zieheWerte(seed);
      for (const art of MASCHINEN) {
        const r = jeMinute(art, w);
        expect(ZUFALLSRATEN[art]).toContain(r);
        expect([r % 5, 60 % r, w.takt[art] % 1], `${art} ${r}`).toEqual([0, 0, 0]);
      }
      expect(ZUFALLSRATEN.farbe).toContain(w.menge.faerber![1]);
    }
  });
  it('gleicher Startwert, gleiche Raten; verschiedene Startwerte variieren jede Maschine', () => {
    expect(zieheWerte(7)).toEqual(zieheWerte(7));
    for (const art of MASCHINEN) expect(new Set(SEEDS.map((s) => zieheWerte(s).takt[art])).size).toBeGreaterThan(1);
    expect(new Set(SEEDS.map((s) => zieheWerte(s).menge.faerber![1])).size).toBe(ZUFALLSRATEN.farbe.length);
  });
  it('ohne die Option gelten die Standardraten', () => {
    expect(new Sim(3, { wechselnd: true }).werte).toEqual(STANDARD);
    expect(new Sim(3, { raten: 'zufall' }).werte).toEqual(zieheWerte(3));
  });
  it('die Simulation liefert im ausgelosten Takt', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = new Sim(seed, { ohneVorkommen: true, frei: true, raten: 'zufall' });
      quelle(s, 'CuCuCuCu', 20, 4);
      weg(s, [[21, 4], [23, 4]]);
      baue(s, 'muell', 24, 4);
      baue(s, 'band', 23, 4);
      let n = 0;
      const nimm = s.annehmen.bind(s);
      s.annehmen = (p, f, d, ware) => { const ok = nimm(p, f, d, ware); if (ok && s.bauten.get(s.belegt[f])?.art === 'muell') n++; return ok; };
      lauf(s, 70 * TICKS_PRO_SEKUNDE);
      n = 0;
      lauf(s, 60 * TICKS_PRO_SEKUNDE);
      expect(Math.abs(n - jeMinute('extraktor', s.werte))).toBeLessThanOrEqual(1);
    }
  });
  it('der Färber sammelt so viel Farbe wie ausgelost', () => {
    for (const menge of ZUFALLSRATEN.farbe) {
      const seed = SEEDS.find((x) => zieheWerte(x).menge.faerber![1] === menge)!;
      const s = new Sim(seed, { ohneVorkommen: true, frei: true, raten: 'zufall' });
      const b = baue(s, 'faerber', 20, 4);
      expect(s.annehmen(0, b.felder[0], 0, parse('CuCuCuCu'))).toBe(true);
      for (let i = 0; i < menge; i++) {
        lauf(s, 1);
        expect(b.laeuft).toBe(false);
        const i2 = { art: 'faerber', ein: b.ein, gesammelt: b.gesammelt, aus: b.aus, laeuft: false, spiegel: false } as unknown as InfoBild;
        expect(lageText(i2, undefined, s.werte).text).toContain('Farbe');
        expect(s.annehmen(0, b.felder[1], 0, 1)).toBe(true);
      }
      expect(s.annehmen(0, b.felder[1], 0, 1)).toBe(false);
      lauf(s, 1);
      expect(b.laeuft).toBe(true);
    }
  });
  it('die Infokarte zeigt die Raten der Partie', () => {
    const w = SEEDS.map(zieheWerte).find((x) => jeMinute('faerber', x) === 15 && x.menge.faerber![1] === 3)!;
    expect(raten('faerber', ohne, false, w)).toMatchObject({ ein: [['Form, links', '15'], ['Farbe, rechts', '45']], aus: [['', '15']] });
  });
  it('Gastgeber und Gast rechnen mit der Option dasselbe, auch mit KI', () => {
    const wer = { teams: [0, 1], ki: ['normal' as const, 'normal' as const], namen: ['', ''], kennungen: [[], []] };
    const a = new Gastgeber(11, [], 0, undefined, undefined, undefined, wer, 'zufall');
    const b = new Gast(11, [], 0, undefined, undefined, wer, 'zufall');
    for (let i = 0; i < 3000; i++) a.schritt();
    b.nimm(a.rahmen(1));
    while (b.kann()) b.schritt();
    expect(b.abweichung).toBe(-1);
    expect(b.sim.pruefsumme()).toBe(a.sim.pruefsumme());
    expect(a.sim.werte).toEqual(zieheWerte(11));
  });
  it('die KI baut mit zufälligen Raten eine Fabrik, die liefert', { timeout: 120000 }, async () => {
    for (const seed of [1, 2, 3]) {
      const s = new Sim(seed, { wechselnd: true, raten: 'zufall' }), ki = new KI(1, 'normal');
      while (s.tick < 15 * 60 * TICKS_PRO_SEKUNDE && s.sieger < 0) {
        ki.schritt(s);
        s.schritt();
        if (s.tick % 2000 === 0) await new Promise((r) => setTimeout(r));
      }
      // geliefert zählt nur den Vortex; die Linie der Stufe 2 darf auch zuerst an einen Frontposten gehen
      expect(s.seiten[1].geliefert[0], `Startwert ${seed}`).toBeGreaterThan(0);
      expect(ki.linien.some((l) => l.module.length >= 2), `Startwert ${seed}`).toBe(true);
    }
  });
});

describe('Eigene Raten', () => {
  const eigene = { extraktor: 20, zerschneider: 30, rotor: 15, stapler: 20, faerber: 15, mischer: 30, farbe: 3 };
  it('Simulation und Infokarte nehmen die eingestellten Werte', () => {
    const s = new Sim(3, { wechselnd: true, raten: eigene });
    for (const art of MASCHINEN) expect(jeMinute(art, s.werte)).toBe(eigene[art]);
    expect(s.werte.menge.faerber).toEqual([1, 3]);
    expect(raten('faerber', ohne, false, s.werte)).toMatchObject({ ein: [['Form, links', '15'], ['Farbe, rechts', '45']] });
  });
  it('die Vorbelegung ist der Standard', () => {
    expect(werteFuer(STANDARD_RATEN, 1)).toEqual(STANDARD);
  });
  it('Unbekanntes aus Speicher oder Netz wird je Eintrag zum Standard', () => {
    expect(liesRaten({ extraktor: 20, rotor: 7, stapler: '20', farbe: 99 })).toEqual({ ...STANDARD_RATEN, extraktor: 20 });
    for (const x of [null, undefined, 'x', 5]) expect(liesRaten(x)).toEqual(STANDARD_RATEN);
    expect(new Sim(3, { raten: 'quatsch' as never }).werte).toEqual(STANDARD);
  });
  it('Gastgeber und Gast rechnen mit eigenen Raten dasselbe', () => {
    const a = new Gastgeber(5, [], 0, undefined, undefined, undefined, undefined, eigene);
    const b = new Gast(5, [], 0, undefined, undefined, undefined, eigene);
    for (let i = 0; i < 200; i++) a.schritt();
    b.nimm(a.rahmen(1));
    while (b.kann()) b.schritt();
    expect(b.sim.pruefsumme()).toBe(a.sim.pruefsumme());
    expect(b.sim.werte).toEqual(werteFuer(eigene, 5));
  });
});
