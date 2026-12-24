import { describe, expect, it } from 'vitest';
import { FARBE, STUFEN } from '../src/config';
import { code, cut, paint, parse, rotate, stack } from '../src/sim/formen';
import { stufeVon } from '../src/sim/stufen';

describe('die fünf Stufen', () => {
  it('stehen wie im Plan in der Konfiguration', () => {
    expect(STUFEN.map((s) => [s.form, s.druck, s.punkte])).toEqual([
      ['CuCu----', 1, 1],
      ['CuCuRuRu', 2, 5],
      ['CrCrRrRr', 3, 10],
      ['CrCrRrRr:--CbCb--', 4, 22],
      ['CrCrRrRr:--CbCb--:SgSgSgSg', 5, 45],
    ]);
  });

  it('erkennt jede Stufe in allen vier Drehungen', () => {
    STUFEN.forEach((s, i) => {
      let n = parse(s.form);
      for (let d = 0; d < 4; d++, n = rotate(n)) expect(stufeVon(n)).toBe(i + 1);
    });
  });

  it.each(['CuCuCuCu', 'RuRu----', 'CgCgRgRg', 'CrCrRrRr:Cb----Cb', 'CrCrRrRr:--CbCb--:SuSuSuSu'])(
    'nimmt %s nicht an', (form) => expect(stufeVon(parse(form))).toBe(0));

  it('nimmt weder leer noch Farbe an', () => {
    for (let ware = 0; ware < 4; ware++) expect(stufeVon(ware)).toBe(0);
  });

  it('jede Stufe entsteht aus der vorigen mit den Maschinen des Spiels', () => {
    const kreis = parse('CuCuCuCu'), quadrat = parse('RuRuRuRu'), stern = parse('SuSuSuSu');
    const s1 = cut(kreis)[0];
    const s2 = stack(s1, cut(quadrat)[1]);
    const s3 = paint(s2, FARBE.rot);
    const s4 = stack(s3, rotate(paint(cut(kreis)[0], FARBE.blau)));
    const s5 = stack(s4, paint(stern, FARBE.gruen));
    expect([s1, s2, s3, s4, s5].map(code)).toEqual(STUFEN.map((s) => s.form));
  });
});
