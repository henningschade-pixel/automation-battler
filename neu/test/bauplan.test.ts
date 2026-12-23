import { describe, expect, it } from 'vitest';
import { BAUPLAENE, gedreht, planAb } from '../src/sim/bauplan';
import { code, parse } from '../src/sim/formen';
import { DX, DY } from '../src/sim/raster';
import { farbStelle, FOLGEN, KLASSISCH, Schritt, stufenWaren, Typ } from '../src/sim/satz';
import { baue, lauf, leer, quelle } from './hilfen';

const FORMEN: [Typ, Typ, Typ] = ['C', 'R', 'S'];
const FARBEN: [number, number, number] = [1, 3, 2];

/** Baut den Grundriss eines Schritts mit Quellen vor jedem Eingang und gibt zurück, was hinten herauskommt */
function liefert(schritt: Schritt, vor: number, stufe: number, n: number) {
  const s = leer(), p = gedreht(BAUPLAENE[schritt.bau], n), ax = 30, ay = 20;
  for (const q of p.teile) s.anwenden({ t: 'place', p: 0, art: q.art, x: ax + q.x, y: ay + q.y, dir: q.dir, spiegel: q.spiegel });
  for (const e of p.eingaenge) {
    const ware = e.zutat === 'vorstufe' ? vor : e.zutat === 'form' ? parse(`${FORMEN[schritt.form!]}u`.repeat(4)) : FARBEN[farbStelle(stufe)];
    quelle(s, ware, ax + e.x - DX[n], ay + e.y - DY[n], n);
  }
  const x = ax + p.ausgang.x + DX[n], y = ay + p.ausgang.y + DY[n];
  baue(s, 'band', x, y, n);
  lauf(s, 600);
  return s.bei(x, y)!.ware;
}

// jeder Schritt, so wie er in irgendeiner Folge vorkommt, je einmal
const faelle = new Map<string, [schritt: Schritt, vor: number, stufe: number, ziel: number]>();
for (const schritte of FOLGEN) {
  const waren = stufenWaren({ formen: FORMEN, farben: FARBEN, schritte });
  schritte.forEach((q, i) => faelle.set(`${i + 1} ${q.bau} ${q.form ?? ''} auf ${i ? code(waren[i - 1]) : '-'}`, [q, i ? waren[i - 1] : 0, i + 1, waren[i]]));
}

describe('Baupläne', () => {
  it('liefern für jeden vorkommenden Schritt die berechnete Form', { timeout: 120000 }, () => {
    for (const [name, [q, vor, stufe, ziel]] of faelle) expect(code(liefert(q, vor, stufe, 0)), name).toBe(code(ziel));
  });

  it.each([0, 1, 2, 3])('liefern auch %i-mal gedreht', (n) => {
    const waren = stufenWaren(KLASSISCH);
    KLASSISCH.schritte.forEach((q, i) => expect(code(liefert(q, waren[i - 1] ?? 0, i + 1, n))).toBe(code(waren[i])));
    for (const [q, vor, stufe, ziel] of [...faelle.values()].filter(([q]) => ['viertel', 'ost', 'west', 'sued', 'westFarbig'].includes(q.bau)).filter((_, i) => i % 9 === 0))
      expect(code(liefert(q, vor, stufe, n))).toBe(code(ziel));
  });

  it('kommen ohne Maschinen aus, die erst später erforscht werden', () => {
    for (const [name, [q, , stufe]] of faelle) expect(planAb(BAUPLAENE[q.bau]), name).toBeLessThanOrEqual(stufe);
  });
});
