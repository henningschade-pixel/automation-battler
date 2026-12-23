// Richtungen und Gebäudefelder. 0 Ost, 1 Süd, 2 West, 3 Nord.
import { GEBAEUDE, GEBIET, KARTE } from '../config';

export type Art = keyof typeof GEBAEUDE;

export const DX = [1, 0, -1, 0];
export const DY = [0, 1, 0, -1];
export const rechts = (d: number) => (d + 1) % 4;
export const gegen = (d: number) => (d + 2) % 4;
export const richtung = (d: number) => ((d % 4) + 4) % 4;

/**
 * Maße der laufenden Partie in Feldern und in Gebietszonen. Eigene Karten haben andere: die Simulation stellt sie
 * beim Anlegen ein, die Anzeige, sobald ihr die Karte gemeldet wird. Je Thread läuft immer nur eine Karte.
 */
export let W: number = KARTE.breite;
export let H: number = KARTE.hoehe;
export let ZW = W / GEBIET.zone;
export let ZH = H / GEBIET.zone;
export function setzeMasse(breite: number = KARTE.breite, hoehe: number = KARTE.hoehe) {
  W = breite;
  H = hoehe;
  ZW = W / GEBIET.zone;
  ZH = H / GEBIET.zone;
}
export const feld = (x: number, y: number) => y * W + x;
export const inKarte = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;

/** Nachbarfeld in Richtung d, -1 außerhalb der Karte */
export function nachbar(f: number, d: number): number {
  const x = (f % W) + DX[d], y = Math.floor(f / W) + DY[d];
  return inKarte(x, y) ? feld(x, y) : -1;
}

/** Quadratische Gebäude ohne Blickrichtung */
export const istQuadrat = (art: Art) => art === 'vortex' || art === 'posten';

/**
 * Felder eines Gebäudes, null wenn eines außerhalb läge. (x, y) ist der Anker: bei zwei Feldern breiten
 * Maschinen das linke Feld in Blickrichtung, das zweite liegt rechts davon. Gespiegelt liegt
 * das zweite links vom Anker. Vortex und Frontposten sind Quadrate.
 */
export function felder(art: Art, x: number, y: number, dir: number, spiegel = false): number[] | null {
  const n = GEBAEUDE[art].breit;
  const lagen: [number, number][] = [];
  if (istQuadrat(art)) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) lagen.push([x + i, y + j]);
  else {
    const seite = spiegel ? richtung(dir + 3) : rechts(dir);
    for (let i = 0; i < n; i++) lagen.push([x + i * DX[seite], y + i * DY[seite]]);
  }
  return lagen.every(([a, b]) => inKarte(a, b)) ? lagen.map(([a, b]) => feld(a, b)) : null;
}
