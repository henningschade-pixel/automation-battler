import { describe, expect, it } from 'vitest';
import { STUFEN } from '../src/config';
import { parse } from '../src/sim/formen';
import { warenBild } from '../src/ansicht/formbild';

const teile = (svg: string) => svg.match(/data-viertel="[^"]+"/g) ?? [];

describe('Zeichnen', () => {
  it('zeichnet je belegtes Viertel ein Teil und leere nicht', () => {
    expect(teile(warenBild(parse('CuCu----'), 16))).toEqual(['data-viertel="0:0"', 'data-viertel="0:1"']);
    expect(teile(warenBild(parse(STUFEN[4].form), 16))).toHaveLength(8);
  });
  it('zeichnet obere Ebenen kleiner', () => {
    const svg = warenBild(parse('CrCrRrRr:--CvCv--:SoSoSoSo'), 96);
    const groessen = [...svg.matchAll(/data-ebene="\d" transform="scale\(([\d.]+)\)"/g)].map((m) => +m[1]);
    expect(groessen).toHaveLength(3);
    expect(groessen[0]).toBeGreaterThan(groessen[1]);
    expect(groessen[1]).toBeGreaterThan(groessen[2]);
  });
  it('gibt jeder Stufe, Grundform und Farbe ein eigenes Bild', () => {
    const waren = [...STUFEN.map((s) => s.form), 'RuRuRuRu', 'SuSuSuSu'].map(parse);
    const bilder = [...waren, 1, 2, 3].map((w) => warenBild(w, 16));
    expect(new Set(bilder).size).toBe(bilder.length);
  });
});
