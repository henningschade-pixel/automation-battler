// Die Baupläne der KI: ein fester Grundriss je Bauart. Eingänge sind Bandstummel am Westrand, der Ausgang ist
// ein Verteiler am Ostrand, von dem die KI zu beliebig vielen Abnehmern weiterbaut.
import { AB_STUFE } from '../config';
import type { Art } from './raster';
import type { Bauart } from './satz';

export interface Teil { art: Art; x: number; y: number; dir: number; spiegel?: boolean }
/** vorstufe: die Ware der vorigen Stufe; form und farbe: was der Schritt der Partie verlangt */
export type Zutat = 'vorstufe' | 'form' | 'farbe';
export interface Bauplan {
  breit: number;
  hoch: number;
  teile: Teil[];
  eingaenge: { x: number; y: number; zutat: Zutat }[]; // Feld des Stummels, Ware läuft nach Osten hinein
  ausgang: { x: number; y: number }; // der Verteiler
}

const t = (art: Art, x: number, y: number, dir = 0, spiegel = false): Teil => ({ art, x, y, dir, ...(spiegel ? { spiegel } : {}) });
const band = (x: number, y: number, dir = 0) => t('band', x, y, dir);
const ein = (y: number, zutat: Zutat) => ({ x: 0, y, zutat });

/**
 * Ein Stück (Hälfte) auf die Vorstufe: Die Vorstufe läuft oben in den linken Eingang des Staplers (unten im Stapel),
 * darunter wird die Form bei Bedarf gefärbt, zerschnitten und bei Bedarf gedreht. Für die Westhälfte ist der
 * Zerschneider gespiegelt, dann kommt sie auf derselben Zeile heraus wie sonst die Osthälfte.
 */
function haelfte(seite: 'ost' | 'west' | 'sued', farbig: boolean): Bauplan {
  const w = seite === 'west', zeile = w ? 2 : 1; // Zeile, auf der die Form ankommt
  const x = farbig ? 2 : 1; // Spalte des Zerschneiders
  const ende = x + (seite === 'sued' ? 3 : 2); // Spalte des Staplers
  const teile = [t('zerschneider', x, zeile, 0, w), t('muell', x + 1, 2), band(x + 1, 1), t('stapler', ende, 0), t('verteiler', ende + 1, 0), band(0, zeile)];
  for (let i = 0; i < ende; i++) teile.push(band(i, 0));
  if (seite === 'sued') teile.push(t('rotor', x + 2, 1));
  const eingaenge = [ein(0, 'vorstufe'), ein(zeile, 'form')];
  if (farbig) {
    teile.push(t('faerber', 1, zeile, 0, w), band(0, w ? 1 : 2));
    eingaenge.push(ein(w ? 1 : 2, 'farbe'));
  }
  return { breit: ende + 2, hoch: 3, teile, eingaenge, ausgang: { x: ende + 1, y: 0 } };
}

export const BAUPLAENE: Record<Bauart, Bauplan> = {
  halb: {
    breit: 3, hoch: 2,
    teile: [band(0, 0), t('zerschneider', 1, 0), t('muell', 2, 1), t('verteiler', 2, 0)],
    eingaenge: [ein(0, 'form')],
    ausgang: { x: 2, y: 0 },
  },
  viertel: {
    breit: 5, hoch: 2,
    teile: [band(0, 0), t('zerschneider', 1, 0), t('muell', 2, 1), t('rotor', 2, 0), t('zerschneider', 3, 0), t('muell', 4, 1), t('verteiler', 4, 0)],
    eingaenge: [ein(0, 'form')],
    ausgang: { x: 4, y: 0 },
  },
  faerben: {
    breit: 3, hoch: 2,
    teile: [band(0, 0), band(0, 1), t('faerber', 1, 0), t('verteiler', 2, 0)],
    eingaenge: [ein(0, 'vorstufe'), ein(1, 'farbe')],
    ausgang: { x: 2, y: 0 },
  },
  ost: haelfte('ost', false),
  ostFarbig: haelfte('ost', true),
  west: haelfte('west', false),
  westFarbig: haelfte('west', true),
  sued: haelfte('sued', false),
  suedFarbig: haelfte('sued', true),
  ganz: {
    breit: 3, hoch: 2,
    teile: [band(0, 0), band(0, 1), t('stapler', 1, 0), t('verteiler', 2, 0)],
    eingaenge: [ein(0, 'vorstufe'), ein(1, 'form')],
    ausgang: { x: 2, y: 0 },
  },
  ganzFarbig: {
    breit: 4, hoch: 3,
    teile: [band(0, 0), band(1, 0), band(0, 1), band(0, 2), t('faerber', 1, 1), t('stapler', 2, 0), t('verteiler', 3, 0)],
    eingaenge: [ein(0, 'vorstufe'), ein(1, 'form'), ein(2, 'farbe')],
    ausgang: { x: 3, y: 0 },
  },
};

/** Stufe, ab der alle Teile des Plans erforscht sind */
export const planAb = (p: Bauplan) => Math.max(1, ...p.teile.map((q) => AB_STUFE[q.art] ?? 1));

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
