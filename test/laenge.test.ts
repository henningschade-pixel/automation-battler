// Untergrund (Tunnel wie Brücke) hat eine Höchstlänge, die im Vortex ausgebaut wird.
import { describe, expect, it } from 'vitest';
import { FORSCHUNG, UNTERGRUND_LAENGE } from '../src/config';
import { Sim } from '../src/sim/sim';
import { leer } from './hilfen';

/** gräbt mit `zwischen` Feldern zwischen den Schächten auf freiem Feld der Seite 0 */
function grabe(stufe: number, zwischen: number) {
  const s = leer();
  s.seiten[0].forschung.tunnel = stufe;
  s.anwenden({ t: 'dig', p: 0, x0: 20, y0: 5, x1: 21 + zwischen, y1: 5, dir: 0 });
  return !!s.bei(20, 5);
}

describe('Höchstlänge des Untergrunds', () => {
  it('jeder Ausbauschritt erlaubt längere Strecken, darüber hinaus wird nicht gebaut', () => {
    expect(UNTERGRUND_LAENGE).toHaveLength(FORSCHUNG.tunnel.length + 1);
    UNTERGRUND_LAENGE.forEach((max, stufe) => {
      expect(grabe(stufe, max), `Schritt ${stufe}`).toBe(max > 0); // ohne Ausbau gar keine Brücke
      expect(grabe(stufe, max + 1), `Schritt ${stufe}`).toBe(false);
    });
  });

  it('wird mit Forschungspunkten freigeschaltet', () => {
    const s = new Sim(1, { ohneVorkommen: true });
    s.seiten[0].punkte = FORSCHUNG.tunnel[0];
    s.anwenden({ t: 'research', p: 0, was: 'tunnel' });
    expect([s.seiten[0].forschung.tunnel, s.seiten[0].punkte]).toEqual([1, 0]);
  });
});
