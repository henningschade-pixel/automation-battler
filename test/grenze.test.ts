// Henning, 23.12.2026: Brücken gibt es erst nach dem ersten Ausbau,.
import { describe, expect, it } from 'vitest';
import { FORSCHUNG, UNTERGRUND_LAENGE } from '../src/config';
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
