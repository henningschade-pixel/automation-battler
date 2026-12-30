import { describe, expect, it } from 'vitest';
import { Anfang, naechsterSchritt } from '../src/ansicht/einfuehrung';

const start: Anfang = { extraktor: false, band: false, geliefert: false, postenForschung: 0, punkte: 0, posten: 0, beliefert: false, stufe: 1 };
const nach = (teil: Partial<Anfang>) => naechsterSchritt({ ...start, extraktor: true, band: true, ...teil });

describe('Einführung', () => {
  it('führt vom Extraktor bis zum belieferten Frontposten', () => {
    expect(naechsterSchritt(start)).toMatch(/Extraktor/);
    expect(naechsterSchritt({ ...start, extraktor: true })).toMatch(/Band/);
    expect(nach({})).toMatch(/grünen Eingang des Vortex/);
    expect(nach({ geliefert: true, punkte: 4 })).toMatch(/Ab 10 Punkten/);
    expect(nach({ geliefert: true, punkte: 12 })).toMatch(/Forschung \(Taste T\)/);
    expect(nach({ geliefert: true, postenForschung: 1 })).toMatch(/Taste 0/);
    expect(nach({ geliefert: true, postenForschung: 1, posten: 1 })).toMatch(/Eingang des Frontpostens/);
    expect(nach({ geliefert: true, postenForschung: 1, posten: 1, beliefert: true })).toMatch(/Nächstes Ziel/);
  });

  it('schweigt, wenn der Weg einmal gegangen ist', () => {
    expect(nach({ geliefert: true, postenForschung: 1, posten: 1, beliefert: true, stufe: 2 })).toBeNull();
  });
});
