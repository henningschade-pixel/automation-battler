import { describe, expect, it } from 'vitest';
import { drehe, neueDrehung } from '../src/ansicht/dreher';
import { aktiv, DESIGNS, leseDesign, setzeDesign } from '../src/ansicht/design';
// @ts-ignore Die Node-Typen sind nicht eingebunden, zur Laufzeit ist das Modul da
import { readFileSync } from 'node:fs';

describe('Designs', () => {
  it('es gibt vier Richtungen und das schlichte Aussehen von vorher mit eigenem Namen', () => {
    expect(DESIGNS.map((d) => d.name)).toEqual(['Spielerisch', 'Natur', 'Hightech', 'Technik', 'Simpel']);
    expect(new Set(DESIGNS.map((d) => d.id)).size).toBe(5);
  });
  it('die gemerkte Wahl gilt, Unbekanntes wird zu Spielerisch', () => {
    expect(leseDesign('natur')).toBe('natur');
    expect(leseDesign('simpel')).toBe('simpel');
    for (const t of [null, '', 'neon', 'toString']) expect(leseDesign(t)).toBe('simpel');
  });
  it('umschalten wechselt das aktive Design', () => {
    setzeDesign('technik');
    expect(aktiv().name).toBe('Technik');
    setzeDesign('spiel');
    expect(aktiv().name).toBe('Spielerisch');
  });
  it('jedes Design färbt auch Menü und Leisten', () => {
    const css = readFileSync('src/stil.css', 'utf8');
    for (const d of DESIGNS) expect(css).toContain(`[data-design='${d.id}']`);
  });
});

describe('Bewegung im Vortex', () => {
  it('in jedem Design drehen sich Teile in beide Richtungen', () => {
    for (const d of DESIGNS) {
      const dreh = d.vortex(192, '#3aa0ff').map(([w]) => w);
      expect(dreh.some((w) => w > 0), d.name).toBe(true);
      expect(dreh.some((w) => w < 0), d.name).toBe(true);
    }
  });
  it('die Kreise ändern Tempo und Richtung unregelmäßig und ohne Ruck', () => {
    let s = 7;
    const zufall = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const d = neueDrehung(0.7, zufall), tempi: number[] = [];
    for (let i = 0; i < 60 * 60; i++) { // eine Minute bei 60 Bildern je Sekunde
      const vorher = d.v;
      drehe(d, 0.7, 1 / 60, zufall);
      expect(Math.abs(d.v - vorher)).toBeLessThan(0.15);
      tempi.push(d.v);
    }
    expect(Math.max(...tempi)).toBeGreaterThan(0.7);
    expect(Math.min(...tempi)).toBeLessThan(-0.3);
    expect(new Set(tempi.map((v) => v.toFixed(1))).size).toBeGreaterThan(8);
  });
});
