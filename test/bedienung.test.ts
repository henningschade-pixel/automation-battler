import { describe, expect, it } from 'vitest';
import { drehe, kopiere, spiegle, kombiniere, strecke, waehleAus } from '../src/ansicht/auswahl';
import { muendungen, planeBaender, planeZug, wegUeber, kurveVon } from '../src/ansicht/bauen';
import { lageText } from '../src/ansicht/texte';
import type { BauBild } from '../src/protokoll';
import { code, parse } from '../src/sim/formen';
import { felder, feld } from '../src/sim/raster';
import type { Sim } from '../src/sim/sim';
import { baue, lauf, leer, quelle, weg } from './hilfen';

const bilder = (s: Sim): BauBild[] => [...s.bauten.values()].map((b) => ({ ...b }));

describe('Spiegeln', () => {
  it('legt das zweite Feld auf die andere Seite', () => {
    expect(felder('stapler', 5, 5, 0)).toEqual([feld(5, 5), feld(5, 6)]);
    expect(felder('stapler', 5, 5, 0, true)).toEqual([feld(5, 5), feld(5, 4)]);
  });

  it('der gespiegelte Zerschneider gibt jede Hälfte zu ihrer Seite hinaus', () => {
    const s = leer();
    quelle(s, 'CuCuRuRu', 3, 5);
    s.anwenden({ t: 'place', p: 0, art: 'zerschneider', x: 4, y: 5, dir: 0, spiegel: true });
    baue(s, 'band', 5, 5);
    baue(s, 'band', 5, 4);
    lauf(s, 200);
    expect(code(s.bei(5, 5)!.ware)).toBe('CuCu----');
    expect(code(s.bei(5, 4)!.ware)).toBe('----RuRu');
  });

  it('der gespiegelte Stapler nimmt die obere Form links an', () => {
    const s = leer();
    s.anwenden({ t: 'place', p: 0, art: 'stapler', x: 10, y: 10, dir: 0, spiegel: true });
    expect(s.annehmen(0, feld(10, 9), 0, parse('----RuRu'))).toBe(true);
    expect(s.bei(10, 9)!.ein[1]).toBe(parse('----RuRu'));
  });
});

describe('Gespiegelte Maschinen in der Infokarte', () => {
  it('nennt die Seite, auf der der Eingang wirklich liegt', () => {
    const info = { id: 1, art: 'stapler' as const, spiegel: true, ware: 0, wartet: false, ein: [parse('CuCu----'), 0], gesammelt: 0, aus: [0, 0], arbeit: [], laeuft: false, anteil: 0, auslastung: 0, unterwegs: 0, vorkommen: 0, vorrat: [], kraft: 0, aufbau: 0, stueck: 0, wert: 0 };
    expect(lageText(info).text).toBe('Es fehlt: Form am linken Eingang.');
  });
});

describe('Bandanker und Ecken', () => {
  it('führt den Weg über die Anker', () => {
    const w = wegUeber([{ x: 1, y: 1, xZuerst: true }, { x: 3, y: 3, xZuerst: false }], [6, 1], false);
    expect(w).toEqual([[1, 1], [2, 1], [3, 1], [3, 2], [3, 3], [3, 2], [3, 1], [4, 1], [5, 1], [6, 1]]);
  });
  it('sperrt Stücke, auf denen der Zug sich selbst kreuzt', () => {
    const p = planeBaender(wegUeber([{ x: 1, y: 1, xZuerst: true }, { x: 3, y: 1, xZuerst: true }], [2, 1], true), 0, () => undefined);
    expect(p.filter((s) => !s.ok).map((s) => [s.x, s.y])).toEqual([[2, 1]]);
  });
  it('wählt das Bild der Ecke nach der Zulaufrichtung', () => {
    expect([kurveVon(0, 0), kurveVon(0, 1), kurveVon(0, 3)]).toEqual([0, 1, -1]);
  });
});

describe('Mehrfachauswahl', () => {
  const fabrik = () => {
    const s = leer();
    quelle(s, 'CuCuCuCu', 3, 5);
    weg(s, [[4, 5], [5, 5]]);
    baue(s, 'zerschneider', 5, 5);
    baue(s, 'muell', 6, 6);
    s.anwenden({ t: 'dig', p: 0, x0: 6, y0: 5, x1: 9, y1: 5, dir: 0 });
    return s;
  };

  it('wählt alles im Rechteck, aber weder Vortex noch Fremdes', () => {
    const s = fabrik();
    expect(waehleAus(bilder(s), [3, 5], [9, 6]).map((b) => b.art).sort()).toEqual(['band', 'extraktor', 'muell', 'untergrund', 'untergrund', 'zerschneider']);
    expect(waehleAus(bilder(s), [0, 0], [99, 99]).some((b) => b.art === 'vortex' || b.p !== 0)).toBe(false);
  });

  const setze = (s: Sim, v: ReturnType<typeof kopiere>, x: number, y: number) => {
    for (const t of v.teile) if (t.art === 'extraktor') s.vorkommen[feld(x + t.x, y + t.y)] = parse('CuCuCuCu');
    for (const t of v.teile) s.anwenden({ t: 'place', p: 0, ...t, x: x + t.x, y: y + t.y });
    for (const t of v.tunnel) s.anwenden({ t: 'dig', p: 0, x0: x + t.x0, y0: y + t.y0, x1: x + t.x1, y1: y + t.y1, dir: t.dir, einDir: t.einDir });
  };
  const lage = (s: Sim, ab: number) => [...s.bauten.values()].slice(ab).map((b) => `${b.art} ${b.felder.join()} ${b.dir}`).sort();

  it('setzt eine Kopie gleich wieder zusammen, auch gedreht und gespiegelt', () => {
    for (const forme of [(v: ReturnType<typeof kopiere>) => v, drehe, spiegle]) {
      const s = fabrik(), n = s.bauten.size;
      const auswahl = waehleAus(bilder(s), [3, 5], [9, 6]);
      const v = forme(kopiere(auswahl));
      setze(s, v, 20, 20);
      expect([...s.bauten.values()].slice(n).map((b) => b.art).sort(), JSON.stringify(v)).toEqual(auswahl.map((b) => b.art).sort());
    }
  });

  it('viermal drehen und zweimal spiegeln ergeben wieder das Original', () => {
    const s = fabrik(), v = kopiere(waehleAus(bilder(s), [3, 5], [9, 6]));
    expect(drehe(drehe(drehe(drehe(v))))).toEqual(v);
    expect(spiegle(spiegle(v))).toEqual(v);
  });

  it('die gespiegelte Kopie arbeitet wie das Original', () => {
    const s = leer();
    quelle(s, 'CuCuCuCu', 3, 5);
    baue(s, 'zerschneider', 4, 5);
    baue(s, 'band', 5, 5);
    const v = spiegle(kopiere(waehleAus(bilder(s), [3, 5], [5, 6])));
    const n = s.bauten.size;
    setze(s, v, 20, 20);
    lauf(s, 200);
    const band = [...s.bauten.values()].slice(n).find((b) => b.art === 'band')!;
    expect(code(band.ware)).toBe('CuCu----'); // gespiegelt: das erste Feld liegt rechts
    expect(lage(s, n)).toHaveLength(3);
  });
});

describe('Kreuzung auf ein bestehendes Band setzen', () => {
  it('der Verteiler ersetzt das eigene Band, übernimmt Richtung und Ware, und es läuft weiter', () => {
    const s = leer();
    quelle(s, 'CuCuCuCu', 3, 5);
    weg(s, [[4, 5], [9, 5]]);
    lauf(s, 400);
    const ware = s.bei(6, 5)!.ware;
    expect(ware).not.toBe(0);
    s.anwenden({ t: 'place', p: 0, art: 'verteiler', x: 6, y: 5, dir: 1 });
    expect(s.bei(6, 5)).toMatchObject({ art: 'verteiler', dir: 0, ware });
    baue(s, 'band', 6, 4, 3); // Abzweig
    lauf(s, 400);
    expect(s.bei(6, 4)!.ware).not.toBe(0);
    expect(s.bei(8, 5)!.ware).not.toBe(0);
  });

  it('Ein- und Ausstieg ersetzen eigene Bänder und führen unter dem querenden Band hindurch', () => {
    const s = leer();
    weg(s, [[6, 2], [6, 9]]); // querendes Band
    quelle(s, 'CuCuCuCu', 3, 5);
    weg(s, [[4, 5], [6, 5]]); // endet vor dem querenden Band
    weg(s, [[7, 5], [10, 5]]);
    s.anwenden({ t: 'dig', p: 0, x0: 5, y0: 5, x1: 7, y1: 5, dir: 1 });
    expect(s.bei(5, 5)).toMatchObject({ art: 'untergrund', einstieg: true, dir: 0 });
    expect(s.bei(7, 5)).toMatchObject({ art: 'untergrund', einstieg: false, dir: 0 });
    lauf(s, 400);
    expect(s.bei(9, 5)!.ware).not.toBe(0);
  });

  it('lässt fremde Bänder und andere Gebäude stehen', () => {
    const s = leer();
    s.setze('band', 1, 6, 5, 0);
    baue(s, 'muell', 8, 5);
    for (const x of [6, 8]) s.anwenden({ t: 'place', p: 0, art: 'verteiler', x, y: 5, dir: 0 });
    s.anwenden({ t: 'dig', p: 0, x0: 3, y0: 5, x1: 6, y1: 5, dir: 0 });
    expect([s.bei(6, 5)!.art, s.bei(8, 5)!.art, s.bei(3, 5)]).toEqual(['band', 'muell', undefined]);
  });
});

describe('Strecke der Maus', () => {
  it('nennt jedes Feld bis zum Ziel, ohne den Start', () => {
    expect(strecke([2, 2], [5, 2])).toEqual([[3, 2], [4, 2], [5, 2]]);
    expect(strecke([3, 3], [1, 1])).toEqual([[2, 2], [1, 1]]);
    expect(strecke([4, 4], [4, 4])).toEqual([]);
  });
});

describe('Einmündung', () => {
  it('nennt jede Seite, die neben dem gezeichneten Zulauf liefert', () => {
    expect(muendungen(0, 0, (d) => d === 0 || d === 3)).toEqual([3]); // von hinten und von unten
    expect(muendungen(0, 3, (d) => d === 3)).toEqual([]); // nur seitlich: das ist die Kurve
    expect(muendungen(0, 0, (d) => d === 1 || d === 3)).toEqual([1, 3]);
  });
});

describe('Auswahl mit Umschalt', () => {
  it('nimmt dazu, nimmt heraus oder ersetzt', () => {
    const bisher = new Set([1, 2]);
    expect([...kombiniere(bisher, [2, 3], 'dazu')]).toEqual([1, 2, 3]);
    expect([...kombiniere(bisher, [2, 3], 'weg')]).toEqual([1]);
    expect([...kombiniere(bisher, [3], 'neu')]).toEqual([3]);
  });
});

describe('Band anheben und absenken (E und Q)', () => {
  const weg: [number, number][] = [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1]];
  const nichts = () => undefined;

  it('legt am Boden Bänder und dazwischen eine Brücke', () => {
    const p = planeZug(weg, [{ an: [2, 1], ab: [4, 1] }], 0, nichts);
    expect(p.stuecke.map((s) => s.x)).toEqual([1, 5, 6]);
    expect(p.bruecken).toEqual([{ x0: 2, y0: 1, x1: 4, y1: 1, dir: 0, einDir: 0 }]);
  });

  it('senkt am Ende des Zugs von selbst ab', () => {
    const p = planeZug(weg, [{ an: [4, 1], ab: null }], 0, nichts);
    expect(p.stuecke.map((s) => s.x)).toEqual([1, 2, 3]);
    expect(p.bruecken[0]).toMatchObject({ x0: 4, x1: 6, dir: 0 });
  });

  it('kann mehrmals anheben, auch direkt am Anfang, und über ein Band hinweg', () => {
    const quer = (x: number) => (x === 3 ? { art: 'band', dir: 1 } : undefined);
    const p = planeZug(weg, [{ an: [1, 1], ab: [2, 1] }, { an: [2, 1], ab: [4, 1] }], 0, quer);
    expect(p.bruecken.map((b) => [b.x0, b.x1])).toEqual([[1, 2]]); // ein Schacht kann nicht beides sein
    const q = planeZug(weg, [{ an: [2, 1], ab: [4, 1] }], 0, quer);
    expect(q.stuecke.every((s) => s.ok)).toBe(true);
  });

  it('übergeht ein Anheben, das nicht mehr auf dem Weg liegt', () => {
    expect(planeZug(weg, [{ an: [9, 9], ab: null }], 0, nichts).bruecken).toEqual([]);
  });
});
