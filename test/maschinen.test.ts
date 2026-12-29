import './klein';
import { describe, expect, it } from 'vitest';
import { EINGANG_MENGE, BAND_TICKS, GEBAEUDE, TICKS_PRO_SEKUNDE } from '../src/config';
import { code, istFarbe, parse, schneide } from '../src/sim/formen';
import { Art, DX, DY, rechts } from '../src/sim/raster';
import { Bau, Sim } from '../src/sim/sim';
import { baue, lauf, leer, quelle } from './hilfen';

const FAELLE: { art: Art; ein: (string | number)[]; aus: string[] }[] = [
  { art: 'zerschneider', ein: ['CuCuCuCu'], aus: ['links', 'rechts'] }, // Hälften hängen von der Richtung ab
  { art: 'rotor', ein: ['CuCu----'], aus: ['--CuCu--'] },
  { art: 'stapler', ein: ['CuCu----', '----RuRu'], aus: ['CuCuRuRu'] },
  { art: 'faerber', ein: ['CuCuRuRu', 1], aus: ['CrCrRrRr'] },
  { art: 'mischer', ein: [1, 2], aus: ['4'] },
];

/** Maschine mit Blickrichtung d; hinter jedem Eingang ein Band, vor jedem Ausgang zwei Bänder ins Leere */
function aufbau(s: Sim, art: Art, d: number, anzahlEin: number, anzahlAus: number) {
  const x = 40, y = 30;
  const m = baue(s, art, x, y, d);
  const platz = (i: number, k: number): [number, number] => [x + i * DX[rechts(d)] + k * DX[d], y + i * DY[rechts(d)] + k * DY[d]];
  const ein = Array.from({ length: anzahlEin }, (_, i) => baue(s, 'band', ...platz(i, -1), d));
  const aus = Array.from({ length: anzahlAus }, (_, i) => [1, 2].map((k) => baue(s, 'band', ...platz(i, k), d)));
  return { m, ein, aus };
}

const waren = (b: Bau) => [b.ware, ...b.ein, ...b.aus, ...b.arbeit].filter(Boolean).length;

describe.each([0, 1, 2, 3])('Richtung %i', (d) => {
  it.each(FAELLE)('$art arbeitet, staut bei vollem Ausgang und verliert nichts', ({ art, ein, aus }) => {
    const s = leer();
    const a = aufbau(s, art, d, ein.length, aus.length);
    const rein = ein.map(() => 0);
    for (let t = 0; t < 1200; t++) {
      a.ein.forEach((b, i) => {
        if (!b.ware) b.ware = typeof ein[i] === 'string' ? parse(ein[i] as string) : (ein[i] as number), (b.alter = 0), rein[i]++;
      });
      s.schritt();
    }
    if (art === 'zerschneider') aus = schneide(parse('CuCuCuCu'), d, false).map(code);
    // Ausgang: zwei Bänder und der Ausgangsplatz sind voll, mehr wird nicht produziert
    a.aus.forEach((strecke, i) => expect([...strecke.map((b) => b.ware), a.m.aus[i]].map((w) => (istFarbe(w) ? String(w) : code(w)))).toEqual([aus[i], aus[i], aus[i]]));
    expect(a.m.laeuft).toBe(false);
    // Erhaltung: drei Durchläufe sind fertig, alles andere steckt noch in Eingängen
    expect(rein).toEqual(ein.map((_, i) => 4 * (EINGANG_MENGE[art]?.[i] ?? 1) + 1));
    ein.forEach((_, i) => expect([a.ein[i].ware > 0, a.m.ein[i] > 0]).toEqual([true, true]));
    const vorher = s.pruefsumme();
    const stand = [...s.bauten.values()].reduce((n, b) => n + waren(b), 0);
    lauf(s, 200);
    expect([...s.bauten.values()].reduce((n, b) => n + waren(b), 0)).toBe(stand);
    expect(s.pruefsumme()).not.toBe(vorher); // nur die Uhr läuft weiter
  });

  it('Extraktor fördert nach vorn und bleibt voll stehen', () => {
    const s = leer();
    const e = quelle(s, 'CuCuCuCu', 40, 30, d);
    const band = baue(s, 'band', 40 + DX[d], 30 + DY[d], d);
    lauf(s, 81);
    expect(code(band.ware)).toBe('CuCuCuCu');
    lauf(s, 500);
    expect([code(e.aus[0]), e.laeuft]).toEqual(['CuCuCuCu', false]);
  });
});

describe('Maschinen', () => {
  it('unten 2:1, oben 3:2, und ein volles Band geht auf ganze Gebäude auf', () => {
    const jeMinute = (art: keyof typeof GEBAEUDE) => (60 * TICKS_PRO_SEKUNDE) / GEBAEUDE[art].takt;
    expect(jeMinute('extraktor')).toBe(2 * jeMinute('zerschneider'));
    expect(GEBAEUDE.rotor.takt).toBe(Math.min(...BAND_TICKS)); // Henning 29.12.: der Rotor bremst nie
    expect(2 * jeMinute('zerschneider')).toBe(3 * jeMinute('stapler'));
    expect(2 * jeMinute('extraktor')).toBe(3 * jeMinute('faerber') * 2); // Farbe: 2 je Form
    const band = (60 * TICKS_PRO_SEKUNDE) / BAND_TICKS[0];
    const braucht = (['extraktor', 'zerschneider', 'stapler', 'faerber'] as const).map((art) => band / jeMinute(art));
    expect(braucht).toEqual([2, 4, 6, 6]);
  });

  it('der Rotor hält das schnellste Band aus, ohne eigenes Upgrade', () => {
    const s = leer();
    s.seiten[0].forschung.band = BAND_TICKS.length - 1;
    const m = baue(s, 'rotor', 40, 30, 0);
    baue(s, 'band', 41, 30, 0);
    baue(s, 'muell', 42, 30, 0);
    let angenommen = 0;
    for (let i = 0; i < 800; i++) {
      if (s.annehmen(0, m.felder[0], 0, parse('CuCu----'))) angenommen++;
      lauf(s, 1);
    }
    expect(angenommen).toBeGreaterThanOrEqual(800 / BAND_TICKS[BAND_TICKS.length - 1]);
  });

  it('der Färber braucht je Form 2 Farbe derselben Sorte', () => {
    const s = leer();
    const m = baue(s, 'faerber', 40, 30, 0);
    const geben = (k: number, ware: number) => s.annehmen(0, m.felder[k], 0, ware);
    expect(geben(0, parse('CuCuCuCu'))).toBe(true);
    expect(geben(1, 1)).toBe(true);
    lauf(s, 5);
    expect(m.laeuft, 'eine Farbe reicht nicht').toBe(false);
    expect(geben(1, 3), 'keine zweite Sorte dazu').toBe(false);
    expect(geben(1, 1)).toBe(true);
    expect(geben(1, 1), 'mehr als 2 nimmt er nicht').toBe(false);
    lauf(s, 1);
    expect(m.laeuft).toBe(true);
    expect(geben(1, 3), 'für die nächste Form wieder jede Farbe').toBe(true);
  });

  it('nimmt nur von hinten und nur passende Ware an', () => {
    const s = leer();
    const m = baue(s, 'faerber', 40, 30, 0);
    const kreis = parse('CuCuCuCu');
    expect(s.annehmen(0, m.felder[0], 1, kreis)).toBe(false); // von der Seite
    expect(s.annehmen(0, m.felder[0], 0, 1)).toBe(false); // Farbe in den Formeingang
    expect(s.annehmen(0, m.felder[1], 0, kreis)).toBe(false); // Form in den Farbeingang
    expect(s.annehmen(1, m.felder[0], 0, kreis)).toBe(false); // fremde Seite
    expect(s.annehmen(0, m.felder[0], 0, kreis)).toBe(true);
  });

  it('der Zerschneider erzeugt aus einer leeren Hälfte nichts', () => {
    const s = leer();
    const m = baue(s, 'zerschneider', 40, 30, 0);
    m.ein[0] = parse('Cu----Cu'); // nach Osten gebaut: alles liegt links
    lauf(s, 82);
    expect(m.aus.map(code)).toEqual(['Cu----Cu', '']);
  });

  it.each([[0, 30], [1, 37.5], [2, 45], [3, 52.5], [4, 60]])('Tempostufe %i: Extraktor liefert %f je Minute', (stufe, jeMinute) => {
    const s = leer();
    s.seiten[0].forschung.foerderung = stufe;
    quelle(s, 'CuCuCuCu', 8, 28, 0); // direkt am Vortex, der jede Ware zählt
    lauf(s, 24000); // 20 Minuten
    expect(Math.abs(s.seiten[0].geliefert[0] - jeMinute * 20)).toBeLessThanOrEqual(1);
  });
});

describe('negative Waren (drei Ebenen)', () => {
  it('fahren auf dem Band weiter und lassen sich filtern', () => {
    const s = leer(), ware = parse('CuCuCuCu:CuCuCuCu:SgSgSgSg');
    const a = baue(s, 'band', 40, 30), b = baue(s, 'band', 41, 30);
    a.ware = ware;
    lauf(s, 100);
    expect([a.ware, b.ware]).toEqual([0, ware]);
    s.anwenden({ t: 'place', p: 0, art: 'filter', x: 44, y: 30, dir: 0, filter: ware });
    expect(s.bei(44, 30)!.weiche![0]).toEqual([ware]);
  });
});
