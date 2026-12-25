import { describe, expect, it } from 'vitest';
import { planeBaender, strecke, zulauf } from '../src/ansicht/bauen';
import { FORSCHUNGEN, lageText } from '../src/ansicht/texte';
import { abStufe } from '../src/sim/bauplan';
import { KLASSISCH } from '../src/sim/satz';
import type { InfoBild } from '../src/protokoll';
import { parse } from '../src/sim/formen';

const frei = () => undefined;

describe('Bänder ziehen', () => {
  it('knickt einmal und richtet jedes Band auf das nächste aus', () => {
    const p = planeBaender(strecke(1, 1, 3, 3, true), 0, frei);
    expect(p.map((s) => [s.x, s.y, s.dir])).toEqual([[1, 1, 0], [2, 1, 0], [3, 1, 1], [3, 2, 1], [3, 3, 1]]);
  });
  it('ein einzelnes Band bekommt die gewählte Richtung', () => {
    expect(planeBaender(strecke(5, 5, 5, 5, true), 3, frei)).toEqual([{ x: 5, y: 5, dir: 3, ok: true }]);
  });
  it('überspringt Maschinen und lenkt fremde Bänder nicht um', () => {
    const bei = (x: number) => (x === 2 ? { art: 'rotor', dir: 0 } : x === 3 ? { art: 'band', dir: 1 } : x === 5 ? { art: 'band', dir: 3 } : undefined);
    const p = planeBaender(strecke(1, 1, 5, 1, true), 0, bei);
    expect(p.map((s) => [s.x, s.ok])).toEqual([[1, true], [3, false], [4, true]]);
  });
  it('darf das Band am Anfang umlenken, um es zu verlängern', () => {
    const p = planeBaender(strecke(1, 1, 1, 3, false), 0, (_, y) => (y === 1 ? { art: 'band', dir: 0 } : undefined));
    expect(p[0]).toEqual({ x: 1, y: 1, dir: 1, ok: true });
  });
  it('erkennt Kurven am einzigen seitlichen Zulauf', () => {
    expect(zulauf(0, (d) => d === 1)).toBe(1);
    expect(zulauf(0, (d) => d === 1 || d === 0)).toBe(0);
    expect(zulauf(0, (d) => d === 1 || d === 3)).toBe(0);
  });
});

describe('Infokarte erklärt, warum eine Maschine steht', () => {
  const info = (teil: Partial<InfoBild>): InfoBild => ({
    id: 1, art: 'stapler', spiegel: false, ware: 0, wartet: false, ein: [0, 0], gesammelt: 0, aus: [0, 0], arbeit: [], laeuft: false, anteil: 0, auslastung: 0, unterwegs: 0, vorkommen: 0, vorrat: [], kraft: 0, aufbau: 0, ...teil,
  });
  it.each([
    [{ ein: [parse('CuCu----'), 0] }, 'Es fehlt: Form am rechten Eingang.'],
    [{ art: 'faerber' as const, ein: [parse('CuCu----'), 0] }, 'Es fehlt: Farbe am rechten Eingang.'],
    [{ aus: [parse('CuCuRuRu'), 0] }, 'Ausgang voll: CuCuRuRu wartet. Davor muss ein Band oder eine passende Maschine sein.'],
    [{ laeuft: true }, 'arbeitet'],
    [{ art: 'band' as const, ware: parse('CuCuCuCu'), wartet: true }, 'Stau: CuCuCuCu kommt nicht weiter (Vortex und Frontposten nehmen diese Form nicht an).'],
  ])('%o', (teil, text) => expect(lageText(info(teil)).text).toBe(text));
});

describe('Forschung: nächste Stufe', () => {
  const stufe = FORSCHUNGEN.find((f) => f.was === 'stufe')!;
  it('nennt die Geräte, die in dieser Partie mit der Stufe frei werden', () => {
    const ab = abStufe(KLASSISCH);
    expect([0, 1, 2, 3, 4].map((n) => stufe.wirkung(n, ab))).toEqual(['Stapler und Form 2', 'Färber und Form 3', 'Mischer und Form 4', 'Form 5', 'alle Stufen frei']);
  });
  it('lässt weg, was es von Anfang an gibt, und kann zwei auf einmal nennen', () => {
    expect(stufe.wirkung(0, { faerber: 1, stapler: 2, mischer: 4 })).toBe('Stapler und Form 2');
    expect(stufe.wirkung(1, { faerber: 3, stapler: 3, mischer: 4 })).toBe('Stapler, Färber und Form 3');
  });
});
