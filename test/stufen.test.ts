import { describe, expect, it } from 'vitest';
import { FARBE, STUFEN } from '../src/config';
import { code, cut, paint, parse, rotate, stack } from '../src/sim/formen';
import { stufeVon } from '../src/sim/stufen';

describe('die fünf Stufen', () => {
  it('stehen wie im Plan in der Konfiguration', () => {
    expect(STUFEN.map((s) => [s.form, s.wert])).toEqual([
      ['CuCuCuCu', 1],
      ['CuCu----', 2],
      ['CuCuRuRu', 4],
      ['CrCrRrRr', 8],
      ['CrCrRrRr:SoSoSoSo', 16],
    ]);
  });

  it('erkennt jede Stufe genau in ihrer Lage: gedreht ist eine andere Form', () => {
    STUFEN.forEach((s, i) => {
      let n = parse(s.form);
      for (let d = 0; d < 4; d++, n = rotate(n)) expect(stufeVon(n)).toBe(n === parse(s.form) ? i + 1 : 0);
    });
  });

  it.each(['RuRuRuRu', 'RuRu----', 'CbCbRbRb', 'CrCrRrRr:Cv----Cv', 'CrCrRrRr:--CvCv--:SuSuSuSu'])(
    'nimmt %s nicht an', (form) => expect(stufeVon(parse(form))).toBe(0));

  it('nimmt weder leer noch Farbe an', () => {
    for (let ware = 0; ware < 4; ware++) expect(stufeVon(ware)).toBe(0);
  });

  it('jede Stufe entsteht aus der vorigen mit den Maschinen des Spiels', () => {
    const kreis = parse('CuCuCuCu'), quadrat = parse('RuRuRuRu'), stern = parse('SuSuSuSu');
    const s2 = cut(kreis)[0];
    const s3 = stack(s2, cut(quadrat)[1]);
    const s4 = paint(s3, FARBE.rot);
    const s5 = stack(s4, paint(stern, FARBE.orange));
    expect([kreis, s2, s3, s4, s5].map(code)).toEqual(STUFEN.map((s) => s.form));
  });
});
