import { afterEach, describe, expect, it } from 'vitest';
import { KARTE } from '../src/config';
import { Gast, Gastgeber } from '../src/net/gleichlauf';
import { KI } from '../src/sim/ki';
import { kopie, male, maengel, neueKarte, neueMasse, partner, pruefeKarte, setzeVortex, spiegleNeu, standardVorlage, Landkarte } from '../src/sim/landkarte';
import { feld, H, setzeMasse, W, ZH, ZW } from '../src/sim/raster';
import { Sim } from '../src/sim/sim';
import { parse } from '../src/sim/formen';
import { lauf } from './hilfen';

// die Kartenmaße sind global: nach jedem Test wieder die der Standardkarte
afterEach(() => setzeMasse());

const STELLEN: [string, number, number][] = [['K', 4, 15], ['Q', 4, 29], ['r', 14, 12], ['b', 30, 36], ['g', 24, 30], ['S', 30, 10]];

/** kleine vollständige Karte: alles, was zum Spielen nötig ist */
function beispiel(symmetrie: Landkarte['symmetrie'] = 'links'): Landkarte {
  const k = neueKarte('Test', 72, 48, symmetrie);
  setzeVortex(k, 0, 6, 21);
  STELLEN.forEach(([z, x, y]) => male(k, x, y, z, 3));
  male(k, 30, 24, '#', 3);
  return k;
}
const zeichen = (k: Landkarte, x: number, y: number) => k.felder[y * k.breite + x];

describe('Karte zeichnen', () => {
  it('spiegelt je nach Symmetrie', () => {
    expect(partner(beispiel('dreh'), 1, 2)).toEqual([70, 45]);
    expect(partner(beispiel('links'), 1, 2)).toEqual([70, 2]);
    expect(partner(beispiel('oben'), 1, 2)).toEqual([1, 45]);
    expect(partner(beispiel('keine'), 1, 2)).toBeNull();
  });
  it('malt beide Hälften und rührt den Vortex nicht an', () => {
    const k = beispiel('dreh');
    male(k, 40, 3, 'r', 3);
    expect(zeichen(k, 41, 4)).toBe('r');
    expect(zeichen(k, 72 - 1 - 41, 48 - 1 - 4)).toBe('r');
    male(k, 7, 22, '#', 5);
    expect(zeichen(k, 7, 22)).toBe('.');
    expect(zeichen(k, 9, 22)).toBe('#');
  });
  it('setzt den Vortex aufs Zonenraster, mit Rand, samt Gegenstück', () => {
    const k = beispiel('oben');
    setzeVortex(k, 0, 1, 8);
    expect(k.vortex).toEqual([[3, 6], [3, 48 - 6 - 3]]);
    setzeVortex(k, 1, 40, 40); // Rot gesetzt: Blau folgt
    expect(k.vortex).toEqual([[39, 6], [39, 39]]);
    const frei = beispiel('keine');
    setzeVortex(frei, 1, 60, 30);
    expect(frei.vortex).toEqual([[6, 21], [60, 30]]);
  });
  it('ändert die Größe in Zonenschritten innerhalb der Grenzen', () => {
    const k = beispiel('dreh');
    male(k, 20, 10, 'b', 1);
    const g = neueMasse(k, 300, 37);
    expect([g.breite, g.hoehe, g.felder.length]).toEqual([240, 36, 240 * 36]);
    expect(zeichen(g, 20, 10)).toBe('b');
    expect(zeichen(g, 240 - 1 - 20, 36 - 1 - 10)).toBe('b');
    // breiter ziehen verdoppelt nichts: nur die Hälfte von Blau zählt, die andere ist ihr Spiegelbild
    const breit = neueMasse(standardVorlage(), 240, 120), zahl = (t: string) => [...t].filter((z) => z === 'S').length;
    expect(zahl(breit.felder)).toBe(zahl(standardVorlage().felder));
    // steht Blau rechts, bleibt seine Hälfte am rechten Rand
    const rechts = beispiel('links');
    setzeVortex(rechts, 0, 63, 21);
    male(rechts, 70, 2, 'r', 1);
    const weit = neueMasse(rechts, 96, 48);
    expect([zeichen(weit, 94, 2), zeichen(weit, 1, 2), weit.vortex[0]]).toEqual(['r', 'r', [87, 21]]);
    // ein Wechsel der Symmetrie behält die Hälfte, in der Blau steht
    const s = beispiel('keine');
    setzeVortex(s, 0, 57, 21);
    male(s, 60, 5, 'r', 1);
    male(s, 3, 5, 'b', 1);
    s.symmetrie = 'links';
    spiegleNeu(s);
    expect([zeichen(s, 60, 5), zeichen(s, 11, 5), zeichen(s, 3, 5)]).toEqual(['r', 'r', '.']);
    expect(s.vortex).toEqual([[57, 21], [12, 21]]);
    expect(maengel(beispiel())).toEqual([]);
  });
});

describe('Karte prüfen', () => {
  it('meldet, was zum Spielen fehlt', () => {
    const k = neueKarte('leer', 72, 48, 'dreh');
    expect(maengel(k).join(' ')).toContain('Stern');
    const nah = beispiel();
    setzeVortex(nah, 0, 27, 21);
    expect(maengel(nah).join(' ')).toContain('nah');
    const fern = beispiel();
    male(fern, 4, 15, '.', 3);
    male(fern, 30, 4, 'K', 1);
    expect(maengel(fern).join(' ')).toContain('Startgebiet');
  });
  it('meldet eingemauerte Vorkommen', () => {
    const k = beispiel();
    for (let y = 0; y < 48; y++) male(k, 20, y, '#', 1);
    expect(maengel(k).join(' ')).toContain('Löcher');
  });
  it('nimmt aus Datei und Netz nur heile Karten', () => {
    const k = beispiel();
    expect(pruefeKarte(JSON.parse(JSON.stringify(k)))).toEqual(k);
    for (const kaputt of [null, 7, {}, { ...k, breite: 73 }, { ...k, felder: k.felder.slice(1) }, { ...k, felder: 'x'.repeat(k.felder.length) }, { ...k, vortex: [[0, 0], [99, 99]] }, { ...k, symmetrie: 'schief' }])
      expect(pruefeKarte(kaputt)).toBeNull();
  });
});

describe('Partie auf eigener Karte', () => {
  it('die Standardvorlage entspricht der Standardkarte', () => {
    const k = standardVorlage();
    const a = new Sim(1), b = new Sim(1, { karte: kopie(k) });
    expect(b.vorkommen).toEqual(a.vorkommen);
    expect([...b.loch]).toEqual([...a.loch]);
    expect([b.vortex(0).x, b.vortex(1).x]).toEqual([a.vortex(0).x, a.vortex(1).x]);
    expect(b.eingaenge(b.vortex(1))).toEqual(a.eingaenge(a.vortex(1)));
  });
  it('übernimmt Größe, Vortex, Löcher und Vorkommen', () => {
    const s = new Sim(1, { karte: beispiel() });
    expect([W, H, ZW, ZH, s.belegt.length, s.gebiet.wert.length]).toEqual([72, 48, 24, 16, 72 * 48, 24 * 16]);
    expect(s.vortex(1).x).toBe(72 - 6 - 3);
    expect(s.loch[feld(30, 24)]).toBe(1);
    expect(s.vorkommen[feld(4, 15)]).toBe(parse('CuCuCuCu'));
    expect(s.vorkommen[feld(72 - 1 - 14, 12)]).toBe(1);
    // beide Vortexe schauen mit dem ersten Eingang zum Gegner
    expect(s.eingaenge(s.vortex(0))[0].d).toBe(2);
    expect(s.eingaenge(s.vortex(1))[0].d).toBe(0);
    new Sim(1);
    expect([W, H]).toEqual([KARTE.breite, KARTE.hoehe]);
  });
  it('übereinander liegende Basen schauen sich an', () => {
    const k = beispiel('oben');
    setzeVortex(k, 0, 33, 6);
    const s = new Sim(1, { karte: k });
    expect(s.eingaenge(s.vortex(0))[0].d).toBe(3);
    expect(s.eingaenge(s.vortex(1))[0].d).toBe(1);
  });
  it('ohne Auslosen bleibt Gemaltes, was es ist', () => {
    const k = { ...beispiel(), auslosen: false };
    for (const seed of [1, 2, 3, 4]) {
      const s = new Sim(seed, { wechselnd: true, karte: k });
      expect(s.satz.formen).toEqual(['C', 'R', 'S']);
      expect(s.vorkommen[feld(4, 15)]).toBe(parse('CuCuCuCu'));
      expect(s.vorkommen[feld(14, 12)]).toBe(1);
    }
    const los = new Set([1, 2, 3, 4, 5, 6].map((seed) => new Sim(seed, { wechselnd: true, karte: beispiel() }).vorkommen[feld(4, 15)]));
    expect(los.size).toBeGreaterThan(1);
  });
  it('die KI baut darauf, und Gastgeber und Gast rechnen gleich', () => {
    const karte = beispiel();
    const s = new Sim(3, { wechselnd: true, karte }), ki = [new KI(0), new KI(1)];
    for (let i = 0; i < 20 * 240; i++) { for (const k of ki) k.schritt(s); s.schritt(); }
    expect(s.seiten[0].geliefert[0]).toBeGreaterThan(0);
    expect(s.seiten[1].geliefert[0]).toBeGreaterThan(0);
    const host = new Gastgeber(5, [], 0, undefined, undefined, karte), gast = new Gast(5, [], 0, undefined, karte);
    host.befehl({ t: 'place', art: 'band', x: 12, y: 22, dir: 0 }, 0);
    expect(maengel(karte)).toEqual([]);
    for (let i = 0; i < 200; i++) host.schritt();
    gast.nimm(host.rahmen(1));
    while (gast.kann()) gast.schritt();
    expect(gast.sim.pruefsumme()).toBe(host.sim.pruefsumme());
  });
  it('der Übungsgegner steht auch auf eigenen Karten', () => {
    const k = beispiel('oben');
    setzeVortex(k, 0, 33, 6);
    const s = new Sim(1, { karte: k, uebung: true });
    lauf(s, 20 * 60 * 3);
    expect(s.posten(1)).toBe(1);
  });
});
