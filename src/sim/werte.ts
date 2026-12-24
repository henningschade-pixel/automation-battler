// Die Takte und Eingangsmengen einer Partie: die festen aus config.ts oder, als Spieloption, aus dem Startwert gezogen.
// Sie gelten für alle Seiten gleich.
import { EINGANG_MENGE, GEBAEUDE, TICKS_PRO_SEKUNDE, ZUFALLSRATEN } from '../config';
import type { Art } from './raster';
import { rng } from './rng';

export interface Werte {
  takt: Record<Art, number>; // Ticks je Stück bei Grundtempo
  menge: Partial<Record<Art, readonly number[]>>; // Stücke je Takt und Eingang, wenn nicht 1
}

export const STANDARD: Werte = {
  takt: Object.fromEntries(Object.entries(GEBAEUDE).map(([art, g]) => [art, g.takt])) as Record<Art, number>,
  menge: EINGANG_MENGE,
};

export function zieheWerte(seed: number): Werte {
  const zufall = rng(seed ^ 0x7a7e);
  const zieh = (a: readonly number[]) => a[Math.floor(zufall() * a.length)];
  const takt = { ...STANDARD.takt };
  for (const art of ['extraktor', 'zerschneider', 'rotor', 'stapler', 'faerber'] as const)
    takt[art] = (60 * TICKS_PRO_SEKUNDE) / zieh(ZUFALLSRATEN[art]);
  return { takt, menge: { faerber: [1, zieh(ZUFALLSRATEN.farbe)] } };
}
