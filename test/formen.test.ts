import { describe, expect, it } from 'vitest';
import { FARBE } from '../src/config';
import { canon, code, cut, fromLayers, istFarbe, istForm, paint, parse, rotate, schneide, stack, toLayers } from '../src/sim/formen';

const codes = (ns: number[]) => ns.map(code);
const st = (a: string, b: string) => code(stack(parse(a), parse(b)));

describe('Zerschneiden', () => {
  it.each([
    ['CuCuCuCu', 'CuCu----', '----CuCu'],
    ['CuCu----', 'CuCu----', ''],
    ['----CuCu:RuRuRuRu', 'RuRu----', '----CuCu:----RuRu'],
  ])('%s', (form, ost, west) => expect(codes(cut(parse(form)))).toEqual([ost, west]));
});

// Henning, 29.12.2026: der Zerschneider schneidet entlang seiner Laufrichtung, jede Hälfte geht zu ihrem Ausgang
describe('Zerschneiden folgt dem Gebäude', () => {
  // [linker Anschluss in Laufrichtung, rechter]; Viertel: NO, SO, SW, NW
  it.each([
    [0, 'Cu----Su', '--RuRu--'], // nach Osten: oben, unten
    [1, 'CuRu----', '----RuSu'], // nach Süden: Osten, Westen
    [2, '--RuRu--', 'Cu----Su'], // nach Westen: unten, oben
    [3, '----RuSu', 'CuRu----'], // nach Norden: Westen, Osten
  ])('Richtung %i', (dir, links, rechts) => {
    const w = parse('CuRuRuSu');
    expect(codes(schneide(w, dir, false))).toEqual([links, rechts]);
    // gespiegelt liegt das erste Feld rechts
    expect(codes(schneide(w, dir, true))).toEqual([rechts, links]);
  });
});

describe('Drehen, Stapeln, Färben', () => {
  it('dreht im Uhrzeigersinn', () => expect(code(rotate(parse('CuCu----')))).toBe('--CuCu--'));

  it.each([
    ['CuCu----', '----RuRu', 'CuCuRuRu'],
    ['CuCu----', 'RuRu----', 'CuCu----:RuRu----'],
    ['Cu------', 'Ru--Ru--', 'Cu--Ru--:Ru------'],
    ['Cu------', 'RuRu----', 'Cu------:RuRu----'],
  ])('stapelt %s + %s', (unten, oben, ziel) => expect(st(unten, oben)).toBe(ziel));

  it('lässt die vierte Ebene verfallen', () =>
    expect(st('CrCrRrRr:--CvCv--:SoSoSoSo', 'CuCuCuCu')).toBe('CrCrRrRr:--CvCv--:SoSoSoSo'));

  it('färbt nur die oberste Ebene', () =>
    expect(code(paint(parse('CrCrRrRr:--CvCv--'), FARBE.orange))).toBe('CrCrRrRr:--CoCo--'));
});

describe('Vergleich und Zahlendarstellung', () => {
  it('ignoriert die Drehung der ganzen Form', () =>
    expect(canon(parse('CuCuRuRu'))).toBe(canon(parse('RuRuCuCu'))));
  it('unterscheidet die Lage der Ebenen zueinander', () =>
    expect(canon(parse('CrCrRrRr:--CvCv--'))).not.toBe(canon(parse('CrCrRrRr:Cv----Cv'))));
  it('hält drei Ebenen oberhalb von 32 Bit verlustfrei', () => {
    const n = parse('CrCrRrRr:--CvCv--:SoSoSoSo');
    expect(Math.abs(n)).toBeGreaterThan(2 ** 32);
    expect(Number.isSafeInteger(n)).toBe(true);
    expect(fromLayers(toLayers(n))).toBe(n);
    expect(parse(code(n))).toBe(n);
  });
  it('hält Formen und Farben als Waren auseinander (Formen ab 4)', () =>
    expect(parse('Cu------')).toBeGreaterThanOrEqual(4));
});

describe('Gelb als Anstrich', () => {
  it('färbt direkt und bleibt in drei Ebenen verlustfrei, auch als negative Ware', () => {
    const gelb = paint(parse('CuCuCuCu'), FARBE.gelb);
    expect(code(gelb)).toBe('CyCyCyCy');
    for (const s of ['SgSgSgSg:SgSgSgSg:SgSgSgSg', 'CuCuCuCu:RoRoRoRo:SySySySy', 'CrCrRrRr:--CvCv--:SoSoSoSo']) {
      const n = parse(s);
      expect([Number.isSafeInteger(n), istForm(n), istFarbe(n), code(n), fromLayers(toLayers(n))]).toEqual([true, true, false, s, n]);
    }
    expect(parse('CuCuCuCu:CuCuCuCu:SgSgSgSg')).toBeLessThan(0);
  });
});
