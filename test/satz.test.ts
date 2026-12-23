// Zielformen je Partie: ausgeloste Bauschritte, Formen und Farben.
import { describe, expect, it } from 'vitest';
import { FARBE, STUFEN } from '../src/config';
import { canon, code, parse } from '../src/sim/formen';
import { artVon, farbStelle, FOLGEN, KLASSISCH, stufenFormen, stufenWaren, vorkommenWare, zieheSatz } from '../src/sim/satz';
import { Sim } from '../src/sim/sim';

const VIELE = Array.from({ length: 500 }, (_, i) => zieheSatz(i * 977 + 1));

describe('Zielformen je Partie', () => {
  it('der klassische Satz sind die bisherigen fünf Formen', () => {
    expect(stufenFormen(KLASSISCH)).toEqual(STUFEN.map((s) => s.form));
    expect(FOLGEN).toContainEqual(KLASSISCH.schritte);
  });

  it('gleicher Startwert, gleiche Formen; die Partien unterscheiden sich auch im Aufbau', () => {
    expect(zieheSatz(7)).toEqual(zieheSatz(7));
    expect(new Set(VIELE.map((s) => s.schritte.map((q) => q.bau).join())).size).toBeGreaterThan(60);
    for (let i = 0; i < 5; i++) expect(new Set(VIELE.map((s) => s.schritte[i].bau)).size, `Stufe ${i + 1}`).toBeGreaterThan(1);
  });

  it('Kreis und Quadrat bleiben Grundformen, Stern und Grün kommen erst später', () => {
    for (const s of VIELE) {
      expect([...s.formen.slice(0, 2)].sort()).toEqual(['C', 'R']);
      expect(s.formen[2]).toBe('S');
      expect([...s.farben.slice(0, 2)].sort()).toEqual([FARBE.rot, FARBE.blau].sort());
      expect(s.farben[2]).toBe(FARBE.gruen);
      stufenFormen(s).slice(0, 4).forEach((f) => expect(f).not.toMatch(/S|g/));
    }
  });

  it('der Anfang ist zur Hälfte ein Viertel, zur Hälfte eine Hälfte', () => {
    const viertel = VIELE.filter((s) => s.schritte[0].bau === 'viertel').length;
    expect(viertel).toBeGreaterThan(200);
    expect(viertel).toBeLessThan(300);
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

  it('die Farbe der Stufe kommt von ihrer Stelle auf der Karte', () => {
    for (const s of VIELE)
      stufenFormen(s).forEach((f, i) => {
        const erlaubt = new Set(['u', ...s.farben.slice(0, farbStelle(i + 1) + 1).map((n) => 'urgb'[n])]);
        for (const [, farbe] of f.matchAll(/[CRS]([urgb])/g)) expect(erlaubt).toContain(farbe);
      });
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
