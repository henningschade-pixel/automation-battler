// Zielformen je Partie: ausgeloste Bauschritte, Formen und Farben.
import { describe, expect, it } from 'vitest';
import { FARBE, STUFEN } from '../src/config';
import { canon, code, parse } from '../src/sim/formen';
import { artVon, FOLGEN, grundfarben, KLASSISCH, malt, mische, stufenFarbe, stufenFormen, stufenWaren, vorkommenWare, zieheSatz } from '../src/sim/satz';
import { abStufe } from '../src/sim/bauplan';
import { Sim } from '../src/sim/sim';

const VIELE = Array.from({ length: 500 }, (_, i) => zieheSatz(i * 977 + 1));

describe('Zielformen je Partie', () => {
  it('der klassische Satz sind die bisherigen fünf Formen', () => {
    expect(stufenFormen(KLASSISCH)).toEqual(STUFEN.map((s) => s.form));
    expect(FOLGEN).toContainEqual(KLASSISCH.schritte);
  });

  it('gleicher Startwert, gleiche Formen; die Partien unterscheiden sich auch im Aufbau', () => {
    expect(zieheSatz(7)).toEqual(zieheSatz(7));
    expect(new Set(VIELE.map((s) => s.schritte.map((q) => q.bau).join())).size).toBeGreaterThan(100);
    for (let i = 0; i < 5; i++) expect(new Set(VIELE.map((s) => s.schritte[i].bau)).size, `Stufe ${i + 1}`).toBeGreaterThan(1);
  });

  it('Kreis und Quadrat bleiben Grundformen, der Stern kommt erst auf Stufe 5', () => {
    for (const s of VIELE) {
      expect([...s.formen.slice(0, 2)].sort()).toEqual(['C', 'R']);
      expect(s.formen[2]).toBe('S');
      expect([...s.farben.slice(0, 2)].sort()).toEqual([FARBE.rot, FARBE.blau].sort());
      expect(s.farben[2]).toBe(FARBE.gruen);
      const formen = stufenFormen(s);
      formen.slice(0, 4).forEach((f) => expect(f).not.toMatch(/S/));
      expect(formen[4]).toMatch(/S/);
    }
  });

  it('Stufe 1 bis 3 färben nur mit der nahen Farbe, 4 bringt Violett, 5 eine Grünmischung', () => {
    const erlaubt = (s: (typeof VIELE)[number], i: number) => ['u', ...[1, 2, 3, 4, 5].slice(0, i + 1).map((n) => ' rbvyc'[stufenFarbe(s, n)])];
    for (const s of VIELE) {
      const formen = stufenFormen(s);
      formen.forEach((f, i) => { for (const [, farbe] of f.matchAll(/[CRS]([urbvyc])/g)) expect(erlaubt(s, i)).toContain(farbe); });
      expect(stufenFarbe(s, 3)).toBe(s.farben[0]);
      expect(formen[3]).toMatch(/[CR]v/);
      expect([FARBE.gelb, FARBE.tuerkis]).toContain(s.mix);
      expect(formen[4]).toContain(`S${' rbvyc'[s.mix]}`);
    }
    expect(new Set(VIELE.map((s) => s.mix)).size).toBe(2);
  });

  it('gemischt wird aus den Grundfarben der Vorkommen', () => {
    for (const s of VIELE) {
      expect(grundfarben(s, 3)).toEqual([s.farben[0]]);
      expect(grundfarben(s, 4).sort()).toEqual([FARBE.rot, FARBE.blau].sort());
      expect(grundfarben(s, 5)).toContain(FARBE.gruen);
      for (const stufe of [4, 5]) expect(mische(...(grundfarben(s, stufe) as [number, number]))).toBe(stufenFarbe(s, stufe));
    }
  });

  it('Farbe kann vor der Form kommen, auch schon auf Stufe 1, und ist vor Stufe 4 immer da', () => {
    for (const art of [0, 1, 2]) expect(VIELE.filter((s) => malt(s.schritte[art])).length, `Stufe ${art + 1}`).toBeGreaterThan(50);
    for (const s of VIELE) expect(s.schritte.slice(0, 3).some(malt)).toBe(true);
  });

  it('ein gefärbtes Stück kommt erst, wenn das Färben schon da ist: je Stufe nur ein neuer Schritt', () => {
    for (const s of VIELE)
      s.schritte.slice(1, 3).forEach((q, i) => q.bau.endsWith('Farbig') && expect(s.schritte.slice(0, i + 1).some(malt)).toBe(true));
  });

  it('Stapler und Färber gibt es ab der Stufe, die sie zuerst braucht, den Mischer ab 4', () => {
    expect(abStufe(KLASSISCH)).toMatchObject({ stapler: 2, faerber: 3, mischer: 4 });
    for (const s of VIELE) {
      expect(abStufe(s).faerber).toBe(s.schritte.findIndex(malt) + 1);
      expect(abStufe(s).mischer).toBe(4);
    }
  });

  it('der Anfang ist zu je einem Drittel ein Viertel, eine Hälfte oder eine gefärbte Form', () => {
    for (const bau of ['halb', 'viertel', 'anstrich']) {
      const n = VIELE.filter((s) => s.schritte[0].bau === bau).length;
      expect(n, bau).toBeGreaterThan(125);
      expect(n, bau).toBeLessThan(210);
    }
  });

  it('kommt die Farbe früh, liegt sie im Startgebiet jeder Seite', () => {
    let gesehen = 0;
    for (let seed = 1; seed < 60; seed++) {
      const s = new Sim(seed, { wechselnd: true });
      if (!s.satz.schritte.slice(0, 2).some(malt)) continue;
      gesehen++;
      for (const p of [0, 1]) expect(s.vorkommen.some((w, f) => w === s.satz.farben[0] && s.eigen(p, f)), `${seed}/${p}`).toBe(true);
    }
    expect(gesehen).toBeGreaterThan(10);
  });

  it('Stufe 2 setzt Viertel, Hälften, Dreiviertel oder ganze Formen auf, auch über Eck und mit beiden Formen', () => {
    const arten = VIELE.map((s) => artVon(s.schritte[1]));
    for (const art of ['viertel', 'halb', 'dreiviertel', 'ganz']) expect(arten.filter((a) => a === art).length, art).toBeGreaterThan(60);
    const zweite = VIELE.map((s) => stufenFormen(s)[1]);
    expect(zweite.some((f) => /^--[CR]u--[CR]u$|^[CR]u--[CR]u--$/.test(f))).toBe(true); // über Eck
    expect(zweite.some((f) => f.length === 8 && f.split('--').length === 2)).toBe(true); // drei Viertel in einer Ebene
    expect(zweite.some((f) => f.includes('C') && f.includes('R'))).toBe(true);
    expect(new Set(zweite).size).toBeGreaterThan(40);
  });

  it('jede Folge ergibt fünf verschiedene Formen aus höchstens drei Ebenen', () => {
    for (const schritte of FOLGEN) {
      const w = stufenWaren({ ...KLASSISCH, schritte });
      expect(w.every((n) => n > 3)).toBe(true);
      expect(new Set(w.map(canon)).size).toBe(5);
      expect(w.every((n) => code(n).split(':').length <= 3)).toBe(true);
    }
  });

  it('keine Stufe lässt sich unbearbeitet aus einem Vorkommen liefern', () => {
    const roh = ['CuCuCuCu', 'RuRuRuRu', 'SuSuSuSu'].map(parse);
    for (const schritte of FOLGEN) for (const w of stufenWaren({ ...KLASSISCH, schritte })) expect(roh, code(w)).not.toContain(w);
  });

  it('die Partie nimmt ihre eigenen Formen an und zeigt passende Vorkommen', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = new Sim(seed, { wechselnd: true });
      s.seiten[0].forschung.stufe = 4;
      stufenFormen(s.satz).forEach((f, i) => expect(s.zaehlt(0, parse(f))).toBe(i + 1));
      const da = new Set(s.vorkommen.filter(Boolean));
      for (const stelle of ['kreis', 'quadrat', 'stern', 'rot', 'blau', 'gruen'] as const) expect(da).toContain(vorkommenWare(s.satz, stelle));
    }
  });
});
