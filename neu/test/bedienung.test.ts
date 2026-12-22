import { describe, expect, it } from 'vitest';
import { drehe, kopiere, spiegle, waehleAus } from '../src/ansicht/auswahl';
import { planeBaender, wegUeber, kurveVon } from '../src/ansicht/bauen';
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

  it('der gespiegelte Zerschneider gibt geradeaus dieselbe Hälfte und die andere zur anderen Seite', () => {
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
    const info = { id: 1, art: 'stapler' as const, spiegel: true, ware: 0, wartet: false, ein: [parse('CuCu----'), 0], aus: [0, 0], arbeit: [], laeuft: false, anteil: 0, auslastung: 0, unterwegs: 0, vorkommen: 0, vorrat: [], kraft: 0, aufbau: 0 };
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
    expect(code(band.ware)).toBe('CuCu----');
    expect(lage(s, n)).toHaveLength(3);
  });
});
