import { expect } from 'vitest';
import { FARBE } from '../src/config';
import { parse } from '../src/sim/formen';
import { Art, DX, DY, feld } from '../src/sim/raster';
import { Bau, Sim } from '../src/sim/sim';

export const leer = () => new Sim(1, { ohneVorkommen: true, frei: true });
export const lauf = (s: Sim, ticks: number) => { for (let i = 0; i < ticks; i++) s.schritt(); };

/** Ware in den ersten Eingang von Vortex oder Frontposten geben */
export const liefere = (s: Sim, b: Bau, ware: number, p = 0) => { const e = s.eingaenge(b)[0]; return s.annehmen(p, e.f, e.d, ware); };

/** Gebäude per Befehl setzen und prüfen, dass es steht */
export function baue(s: Sim, art: Art, x: number, y: number, dir = 0) {
  s.anwenden({ t: 'place', p: 0, art, x, y, dir });
  const b = s.bei(x, y)!;
  expect([b?.art, b?.x, b?.y], `${art} bei ${x},${y}`).toEqual([art, x, y]);
  return b;
}

export function quelle(s: Sim, ware: string | number, x: number, y: number, dir = 0) {
  s.vorkommen[feld(x, y)] = typeof ware === 'string' ? parse(ware) : ware;
  return baue(s, 'extraktor', x, y, dir);
}

/**
 * Bänder entlang gerader Strecken. Der letzte Punkt ist das Ziel und bekommt selbst kein Band.
 * rueckwaerts: in umgekehrter Reihenfolge gebaut.
 */
export function weg(s: Sim, punkte: [number, number][], rueckwaerts = false) {
  const teile: [number, number, number][] = [];
  for (let i = 0; i + 1 < punkte.length; i++) {
    let [x, y] = punkte[i];
    const [zx, zy] = punkte[i + 1];
    const d = zx > x ? 0 : zy > y ? 1 : zx < x ? 2 : 3;
    for (; x !== zx || y !== zy; x += DX[d], y += DY[d]) teile.push([x, y, d]);
  }
  if (rueckwaerts) teile.reverse();
  for (const [x, y, d] of teile) baue(s, 'band', x, y, d);
}

/** Vollständige Fabrik für Stufe 5, Lieferung in den Vortex von Seite 0 */
export function fabrikStufe5(s: Sim) {
  // halber Kreis (Osthälfte), die andere Hälfte in den Müll
  quelle(s, 'CuCuCuCu', 20, 4); baue(s, 'zerschneider', 21, 4); baue(s, 'muell', 22, 5);
  // halbes Quadrat (Westhälfte)
  quelle(s, 'RuRuRuRu', 20, 7); baue(s, 'zerschneider', 21, 7); baue(s, 'muell', 22, 7);
  baue(s, 'stapler', 25, 4);
  weg(s, [[22, 4], [25, 4]]);
  weg(s, [[22, 8], [24, 8], [24, 5], [25, 5]]);
  // rot färben
  baue(s, 'faerber', 28, 4); weg(s, [[26, 4], [28, 4]]); quelle(s, FARBE.rot, 27, 5);
  // blauer Halbkreis, gedreht
  quelle(s, 'CuCuCuCu', 20, 12); baue(s, 'zerschneider', 21, 12); baue(s, 'muell', 22, 13);
  // violett aus Rot und Blau
  weg(s, [[22, 12], [26, 12]]); baue(s, 'faerber', 26, 12); baue(s, 'rotor', 27, 12);
  baue(s, 'mischer', 24, 13); quelle(s, FARBE.rot, 23, 13); quelle(s, FARBE.blau, 23, 14); baue(s, 'band', 25, 13);
  baue(s, 'stapler', 31, 4);
  weg(s, [[29, 4], [31, 4]]);
  weg(s, [[28, 12], [30, 12], [30, 5], [31, 5]]);
  // gelber Stern aus Rot und Grün
  quelle(s, 'SuSuSuSu', 20, 16); weg(s, [[21, 16], [24, 16]]); baue(s, 'faerber', 24, 16);
  baue(s, 'mischer', 22, 17); quelle(s, FARBE.rot, 21, 17); quelle(s, FARBE.gruen, 21, 18); baue(s, 'band', 23, 17);
  baue(s, 'stapler', 35, 4);
  weg(s, [[32, 4], [35, 4]]);
  weg(s, [[25, 16], [34, 16], [34, 5], [35, 5]]);
  weg(s, [[36, 4], [38, 4], [38, 28], [11, 28]]);
}
