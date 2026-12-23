// Henning, 23.12.2026: Brücken gibt es erst nach dem ersten Ausbau, und die Zahl der Gebäude ist begrenzt.
import { describe, expect, it } from 'vitest';
import { FORSCHUNG, GEBAEUDE_MAX, UNTERGRUND_LAENGE } from '../src/config';
import { Sim } from '../src/sim/sim';

describe('Brücken am Anfang', () => {
  it('gibt es nicht, auch nicht als zwei Schächte nebeneinander', () => {
    expect(UNTERGRUND_LAENGE[0]).toBe(0);
    const s = new Sim(1, { ohneVorkommen: true });
    const { x, y } = s.vortex(0);
    const grabe = (x1: number) => s.anwenden({ t: 'dig', p: 0, x0: x + 5, y0: y, x1, y1: y, dir: 0 });
    grabe(x + 6);
    expect(s.bei(x + 5, y)).toBeUndefined();
    s.seiten[0].punkte = FORSCHUNG.tunnel[0];
    s.anwenden({ t: 'research', p: 0, was: 'tunnel' });
    grabe(x + 7);
    expect(s.bei(x + 5, y)?.art).toBe('untergrund');
  });
});

describe('Gebäudeanzahl', () => {
  /** Zerschneider-freies Feld voller Rotoren neben dem Vortex */
  function voll() {
    const s = new Sim(1, { ohneVorkommen: true });
    const { x, y } = s.vortex(0);
    const platz: [number, number][] = [];
    for (let j = -12; j <= 12; j += 2) for (let i = 5; i <= 15; i += 2) platz.push([x + i, y + j]);
    const setze = (art: 'rotor' | 'band' | 'verteiler' | 'muell', n: number) => {
      const [px, py] = platz[n];
      s.anwenden({ t: 'place', p: 0, art, x: px, y: py, dir: 0 });
      return !!s.bei(px, py);
    };
    for (let n = 0; n < GEBAEUDE_MAX[0]; n++) expect(setze('rotor', n), `Rotor ${n}`).toBe(true);
    return { s, setze };
  }

  it('ist begrenzt; Bänder und Verteiler zählen nicht', () => {
    const { s, setze } = voll(), n = GEBAEUDE_MAX[0];
    expect(s.gebaeude(0)).toBe(n);
    expect(setze('rotor', n)).toBe(false);
    expect(setze('band', n)).toBe(true);
    expect(setze('verteiler', n + 1)).toBe(true);
    expect(setze('muell', n + 2)).toBe(true);
  });

  it('wird im Vortex erhöht', () => {
    const { s, setze } = voll(), n = GEBAEUDE_MAX[0];
    expect(GEBAEUDE_MAX).toHaveLength(FORSCHUNG.gebaeude.length + 1);
    s.seiten[0].punkte = FORSCHUNG.gebaeude[0];
    s.anwenden({ t: 'research', p: 0, was: 'gebaeude' });
    expect(setze('rotor', n)).toBe(true);
  });
});
