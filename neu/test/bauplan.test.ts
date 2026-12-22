import { describe, expect, it } from 'vitest';
import { STUFEN } from '../src/config';
import { BAUPLAENE, gedreht, Zutat } from '../src/sim/bauplan';
import { code, parse } from '../src/sim/formen';
import { DX, DY } from '../src/sim/raster';
import { baue, lauf, leer, quelle } from './hilfen';

const ZUTATEN: Record<Exclude<Zutat, 'vorstufe'>, string | number> = { kreis: 'CuCuCuCu', quadrat: 'RuRuRuRu', stern: 'SuSuSuSu', rot: 1, gruen: 2, blau: 3 };

describe.each(BAUPLAENE.map((p, i) => [i + 1, p] as const))('Bauplan Stufe %i', (stufe, plan) => {
  it.each([0, 1, 2, 3])('liefert die Zielform, %i-mal gedreht', (n) => {
    const s = leer(), p = gedreht(plan, n), ax = 30, ay = 20;
    for (const q of p.teile) s.anwenden({ t: 'place', p: 0, art: q.art, x: ax + q.x, y: ay + q.y, dir: q.dir, spiegel: q.spiegel });
    // vor jeden Eingang eine Quelle; die Vorstufe kommt direkt als fertige Form
    for (const e of p.eingaenge) quelle(s, e.zutat === 'vorstufe' ? STUFEN[stufe - 2].form : ZUTATEN[e.zutat], ax + e.x - DX[n], ay + e.y - DY[n], n);
    const x = ax + p.ausgang.x + DX[n], y = ay + p.ausgang.y + DY[n];
    baue(s, 'band', x, y, n);
    lauf(s, 600);
    expect(code(s.bei(x, y)!.ware)).toBe(code(parse(STUFEN[stufe - 1].form)));
  });
});
