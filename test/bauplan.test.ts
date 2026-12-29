import { describe, expect, it } from 'vitest';
import { BAUPLAENE, Bauplan, bedarf, gedreht, groessterBedarf, jeMinute, mitMischer, parallel, passtGedreht, planRate, Zutat } from '../src/sim/bauplan';
import { code, parse } from '../src/sim/formen';
import { DX, DY, gegen } from '../src/sim/raster';
import { FOLGEN, grundfarben, KLASSISCH, Schritt, stufenWaren, Typ } from '../src/sim/satz';
import { AB_STUFE, FARBE } from '../src/config';
import { baue, lauf, leer, quelle } from './hilfen';

const FORMEN: [Typ, Typ, Typ] = ['C', 'R', 'S'];
const SATZ = { formen: FORMEN, farben: [FARBE.rot, FARBE.blau, FARBE.gelb] as [number, number, number], mix: FARBE.orange };
/** der Grundriss, wie ihn die KI auf dieser Stufe baut: ab 5 mit Mischer */
const planVon = (q: Schritt, stufe: number) => (stufe > 4 ? mitMischer(BAUPLAENE[q.bau]) : BAUPLAENE[q.bau]);
const zutat = (z: Zutat, q: Schritt, vor: number, stufe: number) =>
  z === 'vorstufe' ? vor : z === 'form' ? parse(`${FORMEN[q.form!]}u`.repeat(4)) : grundfarben(SATZ, stufe)[z === 'farbe' ? 0 : 1];

/** die Drehung, in der die KI diesen Grundriss baut: mit Zerschneider nur eine, sonst jede */
const kiDrehung = (p: Bauplan) => [0, 1, 2, 3].find((n) => passtGedreht(p, n))!;

/** Baut den Grundriss eines Schritts mit Quellen vor jedem Eingang und gibt zurück, was hinten herauskommt */
function liefert(schritt: Schritt, vor: number, stufe: number, n = kiDrehung(planVon(schritt, stufe))) {
  const s = leer(), p = gedreht(planVon(schritt, stufe), n), ax = 30, ay = 20;
  for (const q of p.teile) s.anwenden({ t: 'place', p: 0, art: q.art, x: ax + q.x, y: ay + q.y, dir: q.dir, spiegel: q.spiegel });
  for (const e of p.eingaenge) {
    const ware = zutat(e.zutat, schritt, vor, stufe);
    quelle(s, ware, ax + e.x - DX[n], ay + e.y - DY[n], n);
  }
  const x = ax + p.ausgang.x + DX[n], y = ay + p.ausgang.y + DY[n];
  baue(s, 'band', x, y, n);
  lauf(s, 1200); // Dreiviertel brauchen zwei Zerschneider, zwei Stapler und bis zu drei Rotoren
  return s.bei(x, y)!.ware;
}

// jeder Schritt, so wie er in irgendeiner Folge vorkommt, je einmal
const faelle = new Map<string, [schritt: Schritt, vor: number, stufe: number, ziel: number]>();
const vorstufen = new Map<string, number>();
for (const schritte of FOLGEN) {
  const waren = stufenWaren({ ...SATZ, schritte });
  schritte.forEach((q, i) => {
    const was = `${i + 1} ${q.bau} ${q.form ?? ''}`, name = `${was} auf ${i ? code(waren[i - 1]) : '-'}`;
    // je Schritt bis zu vier verschiedene Vorstufen: alle Folgen wären zehntausende
    if (faelle.has(name) || (vorstufen.get(was) ?? 0) >= 4) return;
    vorstufen.set(was, (vorstufen.get(was) ?? 0) + 1);
    faelle.set(name, [q, i ? waren[i - 1] : 0, i + 1, waren[i]]);
  });
}

/** k Maschinen nebeneinander mit genug Quellen je Zuband (höchstens ein volles Band): Stück je Minute und Ware am Ausgang */
function block(schritt: Schritt, vor: number, stufe: number, k: number, n = kiDrehung(planVon(schritt, stufe))) {
  const s = leer(), p = gedreht(parallel(planVon(schritt, stufe), k), n), ax = 30, ay = 20;
  for (const q of p.teile) s.anwenden({ t: 'place', p: 0, art: q.art, x: ax + q.x, y: ay + q.y, dir: q.dir, spiegel: q.spiegel });
  for (const q of p.bruecken) s.anwenden({ t: 'dig', p: 0, x0: ax + q.x0, y0: ay + q.y0, x1: ax + q.x1, y1: ay + q.y1, dir: q.dir });
  const plan = planVon(schritt, stufe);
  for (const e of p.eingaenge) {
    const quellen = Math.min(60 / jeMinute('extraktor'), Math.ceil((k * planRate(plan) * bedarf(plan, e.zutat)) / jeMinute('extraktor')));
    const ware = zutat(e.zutat, schritt, vor, stufe);
    const seite = (e.dir + 1) % 4; // die Quellen stehen quer an einem Zulauf hinter dem Stummel
    for (let i = 1; i <= quellen; i++) {
      const x = ax + e.x - i * DX[e.dir], y = ay + e.y - i * DY[e.dir];
      baue(s, 'band', x, y, e.dir);
      quelle(s, ware, x + DX[seite], y + DY[seite], gegen(seite));
    }
  }
  const d = (1 + n) % 4, x = ax + p.ausgang.x + DX[d], y = ay + p.ausgang.y + DY[d];
  const ende = baue(s, 'band', x, y, d);
  let stueck = 0, ware = 0;
  // die ersten zwei Minuten laufen ein: erst danach zählen
  for (let i = 0; i < 12000; i++) {
    s.schritt();
    if (!ende.ware) continue;
    if (i >= 9600) stueck++, (ware = ende.ware);
    ende.ware = 0;
  }
  return { jeMinute: stueck / 2, ware };
}

/** was ein Block je Minute höchstens liefert: die Maschinen, begrenzt durch das Band am größten Bedarf */
const hoechstens = (q: Schritt, k: number, stufe: number) => Math.min(60 / groessterBedarf(planVon(q, stufe)), k * planRate(planVon(q, stufe)));

describe('Baupläne', () => {
  it.each([1, 2, 4])('%i Maschinen nebeneinander liefern so viel Mal so viel', { timeout: 120000 }, (k) => {
    const waren = stufenWaren(KLASSISCH);
    KLASSISCH.schritte.forEach((q, i) => {
      const r = block(q, waren[i - 1] ?? 0, i + 1, k);
      expect(code(r.ware), `Stufe ${i + 1}`).toBe(code(waren[i]));
      expect(Math.abs(r.jeMinute - hoechstens(q, k, i + 1)), `Stufe ${i + 1}: ${r.jeMinute}`).toBeLessThanOrEqual(1);
    });
  });

  it.each([1, 3])('die Viertel und Dreiviertel liefern auch %i-fach nebeneinander voll', { timeout: 120000 }, (k) => {
    for (const bau of ['eck0', 'eck3', 'drei0', 'drei3'] as const) {
      const [q, vor, stufe, ziel] = [...faelle.values()].find(([q]) => q.bau === bau)!;
      const r = block(q, vor, stufe, k);
      expect(code(r.ware), bau).toBe(code(ziel));
      expect(Math.abs(r.jeMinute - hoechstens(q, k, stufe)), `${bau}: ${r.jeMinute}`).toBeLessThanOrEqual(1);
    }
  });

  it.each([1, 2, 3])('stehen auch %i-mal gedreht nebeneinander', { timeout: 120000 }, (n) => {
    const waren = stufenWaren(KLASSISCH);
    KLASSISCH.schritte.forEach((q, i) => {
      if (!passtGedreht(planVon(q, i + 1), n)) return;
      expect(Math.abs(block(q, waren[i - 1] ?? 0, i + 1, 4, n).jeMinute - hoechstens(q, 4, i + 1))).toBeLessThanOrEqual(2);
    });
  });

  it('liefern für jeden vorkommenden Schritt die berechnete Form', { timeout: 120000 }, () => {
    for (const [name, [q, vor, stufe, ziel]] of faelle) expect(code(liefert(q, vor, stufe)), name).toBe(code(ziel));
  });

  it.each([0, 1, 2, 3])('liefern auch %i-mal gedreht', (n) => {
    const waren = stufenWaren(KLASSISCH);
    KLASSISCH.schritte.forEach((q, i) => passtGedreht(planVon(q, i + 1), n) && expect(code(liefert(q, waren[i - 1] ?? 0, i + 1, n))).toBe(code(waren[i])));
    for (const [q, vor, stufe, ziel] of [...faelle.values()].filter(([q]) => ['viertel', 'roh', 'ost', 'west', 'sued', 'westFarbig'].includes(q.bau)).filter((_, i) => i % 9 === 0))
      if (passtGedreht(planVon(q, stufe), n)) expect(code(liefert(q, vor, stufe, n))).toBe(code(ziel));
  });

  it('mit Zerschneider baut die KI sie nur in der Drehung, in der die Teile stimmen', () => {
    expect([0, 1, 2, 3].filter((n) => passtGedreht(BAUPLAENE.halb, n))).toEqual([1]);
    expect([0, 1, 2, 3].filter((n) => passtGedreht(BAUPLAENE.west, n))).toEqual([3]);
    expect([0, 1, 2, 3].filter((n) => passtGedreht(BAUPLAENE.ganz, n))).toEqual([0, 1, 2, 3]);
  });

  it('kommen ohne Maschinen aus, die erst später erforscht werden', () => {
    for (const schritte of FOLGEN) {
      schritte.forEach((q, i) => (i > 3 ? mitMischer(BAUPLAENE[q.bau]) : BAUPLAENE[q.bau]).teile
        .forEach((t) => (AB_STUFE[t.art] ?? 1) > i + 1 && expect.fail(`${t.art} erst ab ${AB_STUFE[t.art]}, gebraucht auf ${i + 1}`)));
    }
  });
});
