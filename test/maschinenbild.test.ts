import { describe, expect, it } from 'vitest';
import { buehne, sturz, Teil } from '../src/ansicht/maschinenbild';
import { baue, leer } from './hilfen';
import { zielSeite } from '../src/sim/transport';
import { werkeBild } from '../src/sim/maschinen';
import { feld } from '../src/sim/raster';
import { cut, parse, paint, rotate, stack } from '../src/sim/formen';

const kreis = parse('CuCuCuCu'), eck = parse('RuRu----');
const szene = (art: string, p: number, rein: [number, number], raus: [number, number], mehr: Partial<Parameters<typeof buehne>[0]> = {}) =>
  buehne({ art, p, spiegel: false, ein: [0, 0], arbeit: rein, raus, ...mehr });
const von = (t: Teil[], ware: number) => t.find((x) => x.ware === ware)!;

describe('Maschinen zeigen, was passiert', () => {
  it('Stapler: beide kommen hinten herein, die rechte schiebt sich über die linke, das Neue geht vorne links raus', () => {
    const neu = stack(kreis, eck);
    const anfang = szene('stapler', 0, [kreis, eck], [neu, 0]);
    expect([von(anfang, kreis).q, von(anfang, eck).q]).toEqual([0, 1]);
    expect(von(anfang, eck).u).toBeLessThan(0);
    const mitte = szene('stapler', 0.55, [kreis, eck], [neu, 0]);
    expect(von(mitte, eck).q).toBeGreaterThan(0);
    expect(von(mitte, eck).q).toBeLessThan(1);
    expect(mitte.indexOf(von(mitte, eck))).toBeGreaterThan(mitte.indexOf(von(mitte, kreis))); // oben drüber
    const ende = szene('stapler', 1, [kreis, eck], [neu, 0]);
    expect(ende).toHaveLength(1);
    expect(ende[0]).toMatchObject({ ware: neu, q: 0, u: 0.5 });
  });

  it('Zerschneider: eine Form rein, auseinander, an beiden Ausgängen raus', () => {
    const [ost, west] = cut(kreis);
    expect(szene('zerschneider', 0.1, [kreis, 0], [ost, west]).map((t) => t.ware)).toEqual([kreis]);
    const ende = szene('zerschneider', 1, [kreis, 0], [ost, west]);
    expect([von(ende, ost).q, von(ende, west).q, von(ende, ost).u, von(ende, west).u]).toEqual([0, 1, 0.5, 0.5]);
  });

  it('Rotor: dreht sichtbar um 90 Grad, gespiegelt andersherum', () => {
    const neu = rotate(eck);
    const mitte = szene('rotor', 0.5, [eck, 0], [neu, 0]);
    expect(mitte[0].ware).toBe(eck);
    expect(mitte[0].dreh).toBeGreaterThan(0);
    expect(mitte[0].dreh).toBeLessThan(Math.PI / 2);
    expect(szene('rotor', 0.5, [eck, 0], [neu, 0], { spiegel: true })[0].dreh).toBeLessThan(0);
    expect(szene('rotor', 1, [eck, 0], [neu, 0])[0]).toMatchObject({ ware: neu, dreh: 0, u: 0.5 });
  });

  it('Färber: die neue Farbe wird übergeblendet', () => {
    const neu = paint(kreis, 1);
    const mitte = szene('faerber', 0.55, [kreis, 1], [neu, 0]);
    expect(von(mitte, neu).alpha).toBeGreaterThan(0);
    expect(von(mitte, neu).alpha).toBeLessThan(1);
    expect(von(mitte, kreis)).toBeDefined();
    expect(szene('faerber', 0.9, [kreis, 1], [neu, 0]).map((t) => t.ware)).toEqual([neu]);
  });

  it('Mischer: zwei Farben schieben sich übereinander und werden die neue', () => {
    const anfang = szene('mischer', 0.1, [1, 2], [4, 0]);
    expect(anfang.map((t) => t.ware)).toEqual([1, 2]);
    const mitte = szene('mischer', 0.45, [1, 2], [4, 0]);
    expect(von(mitte, 2).q).toBeLessThan(1);
    expect(szene('mischer', 0.85, [1, 2], [4, 0]).map((t) => t.ware)).toEqual([4]);
  });

  it('steht die Maschine, sieht man wartende Eingänge und das Ergebnis vor dem vollen Ausgang', () => {
    expect(buehne({ art: 'stapler', p: 0, spiegel: false, ein: [0, eck], arbeit: [0, 0], raus: [0, 0] })).toMatchObject([{ ware: eck, q: 1 }]);
    const voll = buehne({ art: 'rotor', p: 0, spiegel: false, ein: [0, 0], arbeit: [0, 0], raus: [eck, 0] });
    expect(voll).toMatchObject([{ ware: eck, q: 0 }]);
    expect(voll[0].u).toBeGreaterThan(0);
  });

  // Henning, 29.12.2026: anders herum als beim Müll, gerade aus der Mitte auf den Ausgang
  it('Extraktor: die Ware kommt aus der Mitte, wächst und geht gerade zum Ausgang', () => {
    const bei = (p: number) => szene('extraktor', p, [kreis, 0], [kreis, 0]);
    expect(bei(0.3)).toEqual([]);
    const [mitte] = bei(0.8), [ende] = bei(1);
    expect(mitte.u).toBeGreaterThan(0);
    expect(mitte.u).toBeLessThan(0.5);
    expect(mitte.groesse).toBeLessThan(ende.groesse);
    expect(ende).toMatchObject({ ware: kreis, q: 0, u: 0.5, alpha: 1, groesse: 0.62, dreh: 0 });
  });

  it('Extraktor: die Anzeige bekommt seinen Inhalt', () => {
    const s = leer();
    s.vorkommen[feld(30, 30)] = kreis;
    baue(s, 'extraktor', 30, 30);
    s.schritt();
    expect(werkeBild(s).slice(5)).toEqual([kreis, 0, kreis, 0]);
  });

  it('Müll und Vortex melden, was sie verschluckt haben', () => {
    const s = leer();
    baue(s, 'muell', 30, 30);
    expect(s.annehmen(0, feld(30, 30), 1, kreis)).toBe(true);
    expect(s.verschluckt).toEqual([feld(30, 30), 1, kreis]);
  });

  // Henning, 29.12.2026: gerade hineinfallen, ohne Wirbel (zu nah an Shapez)
  it('Verschluckte Ware fällt gerade von der Kante in die Mitte und verschwindet', () => {
    expect(sturz(0, -1, 0.5)).toMatchObject({ x: -1, y: 0.5, anteil: 1, alpha: 1 });
    const mitte = sturz(0.5, -1, 0.5), ende = sturz(1, -1, 0.5);
    expect(mitte.y / mitte.x).toBeCloseTo(-0.5); // auf der Geraden zur Mitte
    expect(mitte.anteil).toBeLessThan(1);
    expect([Math.abs(ende.x), ende.anteil, ende.alpha]).toEqual([0, 0, 0]);
  });

  // Henning, 29.12.2026: die Ware läuft über den Verteiler und biegt ab, statt in der Mitte zu stehen
  it('Verteiler: die Anzeige kennt die Seite, auf der die Ware hinausgeht', () => {
    const s = leer();
    const v = baue(s, 'verteiler', 30, 30, 0);
    const ost = baue(s, 'band', 31, 30, 0);
    baue(s, 'band', 30, 31, 1);
    baue(s, 'muell', 30, 29);
    v.her = 0;
    const ziel = () => zielSeite(s, v);
    v.rr = 0;
    expect(ziel()).toBe(0);
    v.rr = 1;
    expect(ziel()).toBe(1);
    v.rr = 2; // Westen ist der Rückweg, Norden der Müll: beide nie
    expect(ziel()).toBe(0);
    ost.ware = kreis; // steht: die andere Seite ist dran
    ost.alter = 0;
    v.ware = kreis;
    v.alter = 10;
    expect(ziel()).toBe(1);
    // und dorthin geht sie dann auch
    for (let i = 0; i < 25; i++) s.schritt();
    expect(s.bei(30, 31)!.ware).toBe(kreis);
  });
});
