// Zielformen je Partie: ausgeloste Bauschritte, Formen und Farben.
import { describe, expect, it } from 'vitest';
import { AB_STUFE, FARBE, STUFEN } from '../src/config';
import { canon, code, parse, istForm } from '../src/sim/formen';
import { artVon, FOLGEN, grundfarben, KLASSISCH, malt, mische, stufenFarbe, stufenFormen, stufenWaren, vorkommenWare, zieheSatz } from '../src/sim/satz';
import { Sim } from '../src/sim/sim';

const VIELE = Array.from({ length: 500 }, (_, i) => zieheSatz(i * 977 + 1));

describe('Zielformen je Partie', () => {
  it('der klassische Satz sind die bisherigen fünf Formen', () => {
    expect(stufenFormen(KLASSISCH)).toEqual(STUFEN.map((s) => s.form));
    expect(FOLGEN).toContainEqual(KLASSISCH.schritte);
  });

  it('gleicher Startwert, gleiche Formen; die Partien unterscheiden sich auch im Aufbau', () => {
    expect(zieheSatz(7)).toEqual(zieheSatz(7));
    expect(new Set(VIELE.map((s) => s.schritte.map((q) => q.bau).join())).size).toBeGreaterThan(50);
    for (const s of VIELE) expect(s.schritte.map(artVon)).toEqual(['roh', expect.stringMatching(/halb|viertel/), expect.anything(), 'faerben', expect.anything()]);
  });

  it('Kreis und Quadrat bleiben Grundformen, der Stern kommt erst auf Stufe 5', () => {
    for (const s of VIELE) {
      expect([...s.formen.slice(0, 2)].sort()).toEqual(['C', 'R']);
      expect(s.formen[2]).toBe('S');
      expect([...s.farben.slice(0, 2)].sort()).toEqual([FARBE.rot, FARBE.blau].sort());
      expect(s.farben[2]).toBe(FARBE.gelb);
      const formen = stufenFormen(s);
      formen.slice(0, 4).forEach((f) => expect(f).not.toMatch(/S/));
      expect(formen[4]).toMatch(/S/);
    }
  });

  it('gefärbt wird erst ab Stufe 4 mit der nahen Farbe, 5 bringt eine Gelbmischung', () => {
    for (const s of VIELE) {
      const formen = stufenFormen(s);
      expect(s.schritte.findIndex(malt)).toBe(3);
      formen.slice(0, 3).forEach((f) => expect(f).not.toMatch(/[CRS][^u]/));
      expect(stufenFarbe(s, 4)).toBe(s.farben[0]);
      expect([FARBE.orange, FARBE.gruen]).toContain(s.mix);
      expect(formen[4]).toContain(`S${' rbyvog'[s.mix]}`);
    }
    expect(new Set(VIELE.map((s) => s.mix)).size).toBe(2);
  });

  it('gemischt wird aus den Grundfarben der Vorkommen', () => {
    for (const s of VIELE) {
      expect(grundfarben(s, 4)).toEqual([s.farben[0]]);
      expect(grundfarben(s, 5)).toContain(FARBE.gelb);
      expect(mische(...(grundfarben(s, 5) as [number, number]))).toBe(stufenFarbe(s, 5));
    }
  });

  it('je Stufe kommt ein Gerät dazu', () => {
    expect(AB_STUFE).toEqual({ zerschneider: 2, rotor: 2, stapler: 3, faerber: 4, mischer: 5 });
    const s = new Sim(1, { wechselnd: true });
    expect(stufenFormen(s.satz)[0]).toMatch(/^(CuCuCuCu|RuRuRuRu)$/);
  });

  // Henning, 27.12.2026: in jedem Aufbau Quadrat und Kreis mischen
  it('ab Stufe 3 stecken in jeder Zielform Kreis und Quadrat', () => {
    for (const schritte of FOLGEN) for (const formen of [['C', 'R', 'S'], ['R', 'C', 'S']] as const) {
      for (const w of stufenWaren({ ...KLASSISCH, formen: [...formen], schritte }).slice(2)) {
        expect(code(w)).toContain('C');
        expect(code(w)).toContain('R');
      }
    }
  });

  it('Stufe 2 ist zur Hälfte ein Viertel und zur Hälfte eine Hälfte', () => {
    for (const bau of ['halb', 'viertel']) {
      const n = VIELE.filter((s) => s.schritte[1].bau === bau).length;
      expect(n, bau).toBeGreaterThan(200);
    }
  });

  it('Stufe 3 setzt Viertel, Hälften, Dreiviertel oder ganze Formen auf, auch über Eck und mit beiden Formen', () => {
    const arten = VIELE.map((s) => artVon(s.schritte[2]));
    for (const art of ['viertel', 'halb', 'dreiviertel', 'ganz']) expect(arten.filter((a) => a === art).length, art).toBeGreaterThan(60);
    const dritte = VIELE.map((s) => stufenFormen(s)[2]);
    expect(dritte.some((f) => /^--[CR]u--[CR]u$|^[CR]u--[CR]u--$/.test(f))).toBe(true); // über Eck
    expect(dritte.some((f) => f.includes('C') && f.includes('R'))).toBe(true);
    expect(new Set(dritte).size).toBeGreaterThan(20);
  });

  it('jede Folge ergibt fünf verschiedene Formen aus höchstens drei Ebenen', () => {
    for (const schritte of FOLGEN) {
      const w = stufenWaren({ ...KLASSISCH, schritte });
      expect(w.every(istForm)).toBe(true);
      expect(new Set(w.map(canon)).size).toBe(5);
      expect(w.every((n) => code(n).split(':').length <= 3)).toBe(true);
    }
  });

  it('ab Stufe 2 lässt sich keine Form unbearbeitet aus einem Vorkommen liefern', () => {
    const roh = ['CuCuCuCu', 'RuRuRuRu', 'SuSuSuSu'].map(parse);
    for (const schritte of FOLGEN) for (const w of stufenWaren({ ...KLASSISCH, schritte }).slice(1)) expect(roh, code(w)).not.toContain(w);
  });

  it('die Partie nimmt ihre eigenen Formen an und zeigt passende Vorkommen', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = new Sim(seed, { wechselnd: true });
      s.seiten[0].forschung.stufe = 4;
      stufenFormen(s.satz).forEach((f, i) => expect(s.zaehlt(0, parse(f))).toBe(i + 1));
      const da = new Set(s.vorkommen.filter(Boolean));
      // das Quadrat liegt nur in den Mischfeldern
      for (const stelle of ['kreis', 'stern', 'rot', 'blau', 'gelb'] as const) expect(da).toContain(vorkommenWare(s.satz, stelle));
    }
  });
});
