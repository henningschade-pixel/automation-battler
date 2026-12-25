// Wo Vortex und Frontposten Ware annehmen. Dieselbe Regel für Simulation, KI und Anzeige.
import { VORTEX_PLAETZE } from '../config';
import { feld, gegen, richtung } from './raster';

/** Feld des Gebäudes und die Laufrichtung, mit der die Ware dort hineinkommen muss */
export interface Eingang { f: number; d: number }

/** Stelle 0..11 = Seite * 3 + Randfeld */
const stelle = (x: number, y: number, platz: number): Eingang => rand(x, y, Math.floor(platz / 3), platz % 3);
/** die n-te Stelle der Reihenfolge, zur Front gedreht */
const ueblich = (front: number, n: number) => richtung(VORTEX_PLAETZE[n][0] + front) * 3 + VORTEX_PLAETZE[n][1];

/** Randfeld i (0..2, im Uhrzeigersinn) an der Seite `seite` eines 3×3-Gebäudes bei (x, y) */
function rand(x: number, y: number, seite: number, i: number): Eingang {
  const [a, b] = [[2, i], [2 - i, 2], [0, 2 - i], [i, 0]][seite];
  return { f: feld(x + a, y + b), d: gegen(seite) };
}

/** die Eingänge des Vortex */
export const vortexEingaenge = (x: number, y: number, front: number): Eingang[] =>
  VORTEX_PLAETZE.map((_, n) => stelle(x, y, ueblich(front, n)));

/** Die vier Eingänge des Frontpostens, je Seite einer in der Mitte (Henning); zuerst der auf der Rückseite */
export const postenEingaenge = (x: number, y: number, dir: number): Eingang[] =>
  [0, 1, 2, 3].map((n) => rand(x, y, richtung(gegen(dir) + n), 1));
