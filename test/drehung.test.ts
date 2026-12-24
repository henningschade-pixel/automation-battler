// Henning: was an einen Ausgang angeschlossen wird, dreht sich so, dass es passt.
import { describe, expect, it } from 'vitest';
import { passendeRichtung } from '../src/ansicht/bauen';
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
  it('nimmt beim Frontposten den Eingang in der Mitte der Rückseite', () => {
    expect(passendeRichtung('posten', 10, 10, 2, false, liefern([10, 11, 0]))).toBe(0);
  });
  it('dreht ein Band nur, wenn es sonst in den Ausgang zeigen würde', () => {
    expect(passendeRichtung('band', 10, 10, 1, false, liefern([10, 10, 0]))).toBe(1);
    expect(passendeRichtung('band', 10, 10, 2, false, liefern([10, 10, 0]))).toBe(0);
  });
  it('dreht nicht in eine Lage, in der nicht gebaut werden darf', () => {
    expect(passendeRichtung('rotor', 10, 10, 0, false, liefern([10, 10, 1]), () => false)).toBe(0);
  });
});
