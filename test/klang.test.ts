import { describe, expect, it } from 'vitest';
import { bauKlang, Horcher, KlangStand, leseTon, Sperrzeit } from '../src/ansicht/ereignisse';

const stand = (s: Partial<KlangStand> = {}): KlangStand => ({
  geliefert: [0, 0, 0, 0, 0], stufe: 1, forschung: 0, eigene: 10, vortex: { wert: 1000, meins: true }, warnungen: 0, sieger: null, ...s,
});
/** erst der Anfang, dann die Änderung: was klingt */
const nach = (neu: Partial<KlangStand>, alt: Partial<KlangStand> = {}) => {
  const h = new Horcher();
  h.stand(stand(alt));
  return h.stand(stand({ ...alt, ...neu })).map((k) => k.name);
};

describe('Spielstand wird zu Klängen', () => {
  it('schweigt beim ersten Stand und ohne Änderung', () => {
    expect(new Horcher().stand(stand({ geliefert: [5, 0, 0, 0, 0], eigene: 40 }))).toEqual([]);
    expect(nach({})).toEqual([]);
  });
  it('Lieferung an den Vortex, mit der höchsten gelieferten Stufe', () => {
    const h = new Horcher();
    h.stand(stand());
    expect(h.stand(stand({ geliefert: [2, 0, 1, 0, 0] }))).toEqual([{ name: 'lieferung', stufe: 3 }]);
  });
  it('Forschung und neue Stufe', () => {
    expect(nach({ forschung: 1 })).toEqual(['forschung']);
    expect(nach({ forschung: 1, stufe: 2 })).toEqual(['stufe']);
  });
  it('Gebiet gewonnen und verloren', () => {
    expect(nach({ eigene: 11 })).toEqual(['gewinn']);
    expect(nach({ eigene: 9 })).toEqual(['verlust']);
  });
  it('Alarm, wenn der eigene Vortex wankt', () => {
    expect(nach({ vortex: { wert: 900, meins: true } })).toEqual(['alarm']);
    expect(nach({ vortex: { wert: 1000, meins: true } }, { vortex: { wert: 900, meins: true } })).toEqual([]);
  });
  it('neue Warnzeichen', () => {
    expect(nach({ warnungen: 2 })).toEqual(['warnung']);
    expect(nach({ warnungen: 0 }, { warnungen: 2 })).toEqual([]);
  });
  it('Sieg oder Niederlage genau einmal, und sonst nichts', () => {
    const h = new Horcher();
    h.stand(stand());
    expect(h.stand(stand({ sieger: 'sieg', eigene: 50 }))).toEqual([{ name: 'sieg' }]);
    expect(h.stand(stand({ sieger: 'sieg', eigene: 50 }))).toEqual([]);
  });
  it('nach neuem Anfang wieder still', () => {
    const h = new Horcher();
    h.stand(stand());
    h.neu();
    expect(h.stand(stand({ eigene: 99 }))).toEqual([]);
  });
});

describe('Bauen und Abreißen', () => {
  const b = (id: number, art = 'band', meins = true) => ({ id, art, felder: [id], meins });
  const gehoert = () => true;
  it('neu, Frontposten eigens, weg, verloren', () => {
    expect(bauKlang([b(1)], [b(1), b(2)], gehoert)).toBe('bauen');
    expect(bauKlang([], [b(1, 'posten')], gehoert)).toBe('posten');
    expect(bauKlang([b(1), b(2)], [b(1)], gehoert)).toBe('abriss');
    expect(bauKlang([b(1), b(2)], [b(1)], () => false)).toBe('verlust');
  });
  it('Ersetzen zählt als Bauen, Fremdes bleibt still', () => {
    expect(bauKlang([b(1)], [b(2)], gehoert)).toBe('bauen');
    expect(bauKlang([], [b(3, 'band', false)], gehoert)).toBe(null);
  });
});

describe('Ton-Einstellungen und Abstände', () => {
  it('liest Gemerktes, Unbrauchbares wird zum Standard', () => {
    expect(leseTon(null)).toEqual({ an: true, effekte: 70, musik: 40 });
    expect(leseTon('{"an":false,"effekte":0,"musik":100}')).toEqual({ an: false, effekte: 0, musik: 100 });
    expect(leseTon('{"effekte":500,"musik":"laut"}')).toEqual({ an: true, effekte: 100, musik: 40 });
    expect(leseTon('kaputt')).toEqual({ an: true, effekte: 70, musik: 40 });
  });
  it('derselbe Klang nicht zu dicht hintereinander', () => {
    const s = new Sperrzeit();
    expect(s.frei('alarm', 0)).toBe(true);
    expect(s.frei('alarm', 3)).toBe(false);
    expect(s.frei('bauen', 3)).toBe(true);
    expect(s.frei('alarm', 20)).toBe(true);
  });
});
