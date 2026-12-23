// Wo Vortex und Frontposten Ware annehmen. Dieselbe Regel für Simulation, KI und Anzeige.
import { VORTEX_PLAETZE } from '../config';
import { feld, gegen, richtung } from './raster';

/** Feld des Gebäudes und die Laufrichtung, mit der die Ware dort hineinkommen muss */
export interface Eingang { f: number; d: number }

/** so viele Stellen hat der Rand eines 3×3-Gebäudes: an jeder der vier Seiten drei */
export const RAND_STELLEN = 12;
/** Stelle 0..11 = Seite * 3 + Randfeld */
export const stelle = (x: number, y: number, platz: number): Eingang => rand(x, y, Math.floor(platz / 3), platz % 3);
/** welche Stelle ein Klick bei (px, py) in Feldern meint; der Rand darf etwas verfehlt werden. null = keine */
export function stelleBei(x: number, y: number, px: number, py: number): number | null {
  const u = px - x - 1.5, v = py - y - 1.5, weit = Math.max(Math.abs(u), Math.abs(v));
  if (weit < 0.5 || weit > 1.9) return null;
  const seite = Math.abs(u) >= Math.abs(v) ? (u > 0 ? 0 : 2) : v > 0 ? 1 : 3;
  const i = Math.max(0, Math.min(2, Math.floor([py - y, x + 3 - px, y + 3 - py, px - x][seite])));
  return seite * 3 + i;
}
/** die n-te Stelle der üblichen Reihenfolge, zur Front gedreht (Startplatz und KI) */
export const ueblich = (front: number, n: number) => richtung(VORTEX_PLAETZE[n][0] + front) * 3 + VORTEX_PLAETZE[n][1];

/** Randfeld i (0..2, im Uhrzeigersinn) an der Seite `seite` eines 3×3-Gebäudes bei (x, y) */
function rand(x: number, y: number, seite: number, i: number): Eingang {
  const [a, b] = [[2, i], [2 - i, 2], [0, 2 - i], [i, 0]][seite];
  return { f: feld(x + a, y + b), d: gegen(seite) };
}

/** Die ersten `anzahl` Eingänge in der üblichen Reihenfolge */
export const vortexEingaenge = (x: number, y: number, front: number, anzahl: number): Eingang[] =>
  Array.from({ length: Math.min(anzahl, VORTEX_PLAETZE.length) }, (_, n) => stelle(x, y, ueblich(front, n)));

/** Der eine Eingang des Frontpostens: in der Mitte der Rückseite, wie bei den Maschinen */
export const postenEingang = (x: number, y: number, dir: number): Eingang => rand(x, y, gegen(dir), 1);
