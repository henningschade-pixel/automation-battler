// Raten-Übersicht vor Spielbeginn: Fertigungskette je Stufe, Anzahl Maschinen und Auslastung.
import { describe, expect, it } from 'vitest';
import { kette, kleinsterAusstoss, rechne } from '../src/ansicht/kette';
import { FOLGEN, KLASSISCH, stufenWaren, zieheSatz } from '../src/sim/satz';
import { STANDARD, werteFuer, zieheWerte } from '../src/sim/werte';

const eigene = { extraktor: 30, zerschneider: 15, rotor: 20, stapler: 10, faerber: 15, mischer: 20, farbe: 3 };
const nach = (k: ReturnType<typeof rechne>, art: string) => k.filter((s) => s.art === art);

describe('Fertigungskette', () => {
  it('endet für jede mögliche Schrittfolge in der Zielform der Stufe', () => {
    for (const schritte of FOLGEN) {
      const satz = { ...KLASSISCH, schritte };
      stufenWaren(satz).forEach((ware, i) => expect(kette(satz, i + 1).at(-1)!.ware).toBe(ware));
    }
  });
  it('Stufe 2 mit 30er Extraktor und 15er Zerschneider: 1 Extraktor versorgt 2 Zerschneider', () => {
    const k = rechne(kette(KLASSISCH, 2), 30, werteFuer(eigene, 1));
    expect(nach(k, 'extraktor')[0]).toMatchObject({ bedarf: 30, anzahl: 1, auslastung: 100 });
    expect(nach(k, 'zerschneider')[0]).toMatchObject({ bedarf: 30, anzahl: 2, auslastung: 100 });
  });
  it('eine halbe Maschine wird zur ganzen mit 50 % Auslastung', () => {
    const k = rechne(kette(KLASSISCH, 2), 15, werteFuer(eigene, 1));
    expect(nach(k, 'extraktor')[0]).toMatchObject({ anzahl: 1, auslastung: 50 });
  });
  it('der Färber braucht so viel Farbe je Form, wie die Partie vorgibt', () => {
    const k = rechne(kette(KLASSISCH, 4), 30, werteFuer(eigene, 1));
    const faerber = nach(k, 'faerber')[0];
    expect(k[faerber.von[1]]).toMatchObject({ art: 'extraktor', bedarf: 90, anzahl: 3 });
  });
  it('Stufe 5 mischt aus zwei Grundfarben', () => {
    const k = kette(KLASSISCH, 5);
    expect(nach(rechne(k, 30, STANDARD), 'mischer')[0].von).toHaveLength(2);
  });
  it('beim kleinsten Aufbau ohne Leerlauf sind alle Maschinen voll ausgelastet, und kleiner geht es nicht', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const w = zieheWerte(seed), satz = zieheSatz(seed);
      for (let stufe = 1; stufe <= 5; stufe++) {
        const k = kette(satz, stufe), t = kleinsterAusstoss(k, w);
        expect(t).toBeLessThanOrEqual(60);
        expect(rechne(k, t, w).every((s) => s.auslastung === 100), `${seed}/${stufe}`).toBe(true);
        for (let kleiner = 5; kleiner < t; kleiner += 5) expect(rechne(k, kleiner, w).every((s) => s.auslastung === 100)).toBe(false);
      }
    }
  });
});
