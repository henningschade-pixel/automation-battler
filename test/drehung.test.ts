// Henning: was an einen Ausgang angeschlossen wird, dreht sich so, dass es passt.
import { describe, expect, it } from 'vitest';
import { passendeLage, passendeRichtung, richteWeg } from '../src/ansicht/bauen';
import { feld } from '../src/sim/raster';

/** Ausgänge, die in ein Feld liefern: [x, y, Laufrichtung] */
const liefern = (...aus: [number, number, number][]) => (f: number, d: number) => aus.some(([x, y, r]) => f === feld(x, y) && r === d);

describe('automatisch drehen', () => {
  it('dreht eine Maschine so, dass ihr Eingang am Ausgang liegt', () => {
    expect(passendeRichtung('rotor', 10, 10, 0, false, liefern([10, 10, 1]))).toBe(1);
  });
  it('lässt eine passende Richtung stehen und ohne Ausgang alles, wie es ist', () => {
    expect(passendeRichtung('rotor', 10, 10, 1, false, liefern([10, 10, 0], [10, 10, 1]))).toBe(1);
    expect(passendeRichtung('rotor', 10, 10, 3, false, liefern())).toBe(3);
  });
  it('findet den Ausgang auch am zweiten Feld zweibreiter Maschinen', () => {
    // nach Norden gedreht liegt das zweite Feld östlich vom Anker
    expect(passendeRichtung('stapler', 10, 10, 0, false, liefern([11, 10, 3]))).toBe(3);
  });
  it('lässt den Frontposten stehen: er nimmt von allen Seiten an', () => {
    expect(passendeRichtung('posten', 10, 10, 2, false, liefern([10, 11, 0]))).toBe(2);
  });
  it('lässt ein Band am Ausgang immer von ihm weg laufen', () => {
    expect(passendeRichtung('band', 10, 10, 1, false, liefern([10, 10, 0]))).toBe(0);
    expect(passendeRichtung('band', 10, 10, 2, false, liefern([10, 10, 0]))).toBe(0);
  });
  it('dreht nicht in eine Lage, in der nicht gebaut werden darf', () => {
    expect(passendeRichtung('rotor', 10, 10, 0, false, liefern([10, 10, 1]), () => false)).toBe(0);
  });
});

describe('Bandzug am Ausgang', () => {
  const weg: [number, number][] = [[14, 10], [13, 10], [12, 10]];
  const frei = () => undefined;
  const bei = (x: number, y: number, was: 'ausgang' | 'verteiler' = 'ausgang') => (a: number, b: number) => (a === x && b === y ? was : null);
  it('dreht einen Zug um, der vom Ziel zum Ausgang gezogen wurde', () => {
    expect(richteWeg(weg, frei, bei(12, 10))).toEqual([[12, 10], [13, 10], [14, 10]]);
  });
  it('auch wenn der Zug bis auf das Gebäude selbst reicht', () => {
    const gebaeude = (x: number) => (x === 11 ? { art: 'extraktor', dir: 0 } : undefined);
    expect(richteWeg([...weg, [11, 10]], gebaeude, bei(12, 10))[0]).toEqual([11, 10]);
  });
  it('lässt einen Zubringer, der in ein bestehendes Band gezogen wird', () => {
    expect(richteWeg(weg, (x) => (x === 12 ? { art: 'band', dir: 0 } : undefined), bei(12, 10))).toEqual(weg);
  });
  it('lässt ihn, wenn er an einer Quelle oder auf einem Band beginnt oder an einem Verteiler endet', () => {
    expect(richteWeg(weg, frei, () => 'ausgang')).toEqual(weg);
    expect(richteWeg(weg, (x) => (x === 14 ? { art: 'band', dir: 2 } : undefined), bei(12, 10))).toEqual(weg);
    expect(richteWeg(weg, frei, bei(12, 10, 'verteiler'))).toEqual(weg);
  });
});

describe('automatisch spiegeln', () => {
  it('spiegelt eine zweibreite Maschine, wenn sie in keiner Drehung anschließen kann', () => {
    // geliefert wird westlich vom Anker nach Norden: dort liegt nur gespiegelt das zweite Feld
    expect(passendeLage('stapler', 10, 10, 3, false, liefern([9, 10, 3]))).toEqual({ dir: 3, spiegel: true });
  });
  it('spiegelt nicht, solange eine Drehung reicht', () => {
    expect(passendeLage('stapler', 10, 10, 0, false, liefern([11, 10, 3]))).toEqual({ dir: 3, spiegel: false });
  });
  it('spiegelt, wenn ungespiegelt nicht gebaut werden darf', () => {
    expect(passendeLage('stapler', 10, 10, 3, false, liefern([10, 10, 3]), (_, sp) => sp)).toEqual({ dir: 3, spiegel: true });
  });
  it('lässt ohne Ausgang alles, wie es ist', () => {
    expect(passendeLage('stapler', 10, 10, 2, true, liefern())).toEqual({ dir: 2, spiegel: true });
  });
});
