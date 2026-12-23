// Wo Vortex und Frontposten Ware annehmen. Dieselbe Regel für Simulation, KI und Anzeige.
import { VORTEX_PLAETZE } from '../config';
import { feld, gegen, richtung } from './raster';

/** Feld des Gebäudes und die Laufrichtung, mit der die Ware dort hineinkommen muss */
export interface Eingang { f: number; d: number }

/** Randfeld i (0..2, im Uhrzeigersinn) an der Seite `seite` eines 3×3-Gebäudes bei (x, y) */
function rand(x: number, y: number, seite: number, i: number): Eingang {
  const [a, b] = [[2, i], [2 - i, 2], [0, 2 - i], [i, 0]][seite];
  return { f: feld(x + a, y + b), d: gegen(seite) };
}

/** Die ersten `anzahl` Eingänge des Vortex, gedreht zur Front: der erste zeigt in Richtung `front` */
export const vortexEingaenge = (x: number, y: number, front: number, anzahl: number): Eingang[] =>
  VORTEX_PLAETZE.slice(0, anzahl).map(([seite, i]) => rand(x, y, richtung(seite + front), i));

/** Der eine Eingang des Frontpostens: in der Mitte der Rückseite, wie bei den Maschinen */
export const postenEingang = (x: number, y: number, dir: number): Eingang => rand(x, y, gegen(dir), 1);
