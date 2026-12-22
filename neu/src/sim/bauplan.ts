// Die Baupläne der KI: ein fester Grundriss je Stufe. Eingänge sind Bandstummel am Westrand, der Ausgang ist
// ein Verteiler am Ostrand, von dem die KI zu beliebig vielen Abnehmern weiterbaut.
import type { Art } from './raster';

export interface Teil { art: Art; x: number; y: number; dir: number; spiegel?: boolean }
export type Zutat = 'vorstufe' | 'kreis' | 'quadrat' | 'stern' | 'rot' | 'gruen' | 'blau';
export interface Bauplan {
  breit: number;
  hoch: number;
  teile: Teil[];
  eingaenge: { x: number; y: number; zutat: Zutat }[]; // Feld des Stummels, Ware läuft nach Osten hinein
  ausgang: { x: number; y: number }; // der Verteiler
}

const t = (art: Art, x: number, y: number, dir = 0, spiegel = false): Teil => ({ art, x, y, dir, ...(spiegel ? { spiegel } : {}) });
const band = (x: number, y: number, dir = 0) => t('band', x, y, dir);

export const BAUPLAENE: Bauplan[] = [
  { // Stufe 1: halber Kreis
    breit: 3, hoch: 2,
    teile: [band(0, 0), t('zerschneider', 1, 0), t('muell', 2, 1), t('verteiler', 2, 0)],
    eingaenge: [{ x: 0, y: 0, zutat: 'kreis' }],
    ausgang: { x: 2, y: 0 },
  },
  { // Stufe 2: dazu das halbe Quadrat
    breit: 5, hoch: 3,
    teile: [band(0, 0), t('zerschneider', 1, 0), t('muell', 2, 0), band(2, 1), band(0, 2), band(1, 2), band(2, 2), t('stapler', 3, 1), t('verteiler', 4, 1)],
    eingaenge: [{ x: 0, y: 2, zutat: 'vorstufe' }, { x: 0, y: 0, zutat: 'quadrat' }],
    ausgang: { x: 4, y: 1 },
  },
  { // Stufe 3: rot färben
    breit: 3, hoch: 2,
    teile: [band(0, 0), band(0, 1), t('faerber', 1, 0), t('verteiler', 2, 0)],
    eingaenge: [{ x: 0, y: 0, zutat: 'vorstufe' }, { x: 0, y: 1, zutat: 'rot' }],
    ausgang: { x: 2, y: 0 },
  },
  { // Stufe 4: blauer Halbkreis, gedreht, obendrauf
    breit: 6, hoch: 4,
    teile: [
      band(0, 0), band(1, 0), band(2, 0), band(3, 0, 1), band(3, 1),
      band(0, 1), band(1, 1), band(0, 2), t('zerschneider', 1, 2), t('muell', 2, 3),
      t('faerber', 2, 2, 0, true), t('rotor', 3, 2), t('stapler', 4, 1), t('verteiler', 5, 1),
    ],
    eingaenge: [{ x: 0, y: 0, zutat: 'vorstufe' }, { x: 0, y: 2, zutat: 'kreis' }, { x: 0, y: 1, zutat: 'blau' }],
    ausgang: { x: 5, y: 1 },
  },
  { // Stufe 5: grüner Stern obendrauf
    breit: 4, hoch: 3,
    teile: [band(0, 0), band(1, 0), band(0, 1), band(0, 2), t('faerber', 1, 1), t('stapler', 2, 0), t('verteiler', 3, 0)],
    eingaenge: [{ x: 0, y: 0, zutat: 'vorstufe' }, { x: 0, y: 1, zutat: 'stern' }, { x: 0, y: 2, zutat: 'gruen' }],
    ausgang: { x: 3, y: 0 },
  },
];

/** n Vierteldrehungen im Uhrzeigersinn, danach wieder an (0, 0) geschoben */
export function gedreht(p: Bauplan, n: number): Bauplan {
  for (let i = 0; i < n; i++) {
    const punkt = <Q extends { x: number; y: number }>(q: Q): Q => ({ ...q, x: p.hoch - 1 - q.y, y: q.x });
    p = {
      breit: p.hoch, hoch: p.breit,
      teile: p.teile.map((q) => ({ ...punkt(q), dir: (q.dir + 1) % 4 })),
      eingaenge: p.eingaenge.map(punkt),
      ausgang: punkt(p.ausgang),
    };
  }
  return p;
}
