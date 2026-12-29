// Die Takte und Eingangsmengen einer Partie: die festen aus config.ts oder, als Spieloption, aus dem Startwert gezogen
// oder selbst eingestellt.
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

const ARTEN = ['extraktor', 'zerschneider', 'rotor', 'stapler', 'faerber', 'mischer'] as const;
/** je Art Stück je Minute, farbe: Stücke Farbe je Form im Färber */
export type EigeneRaten = Record<keyof typeof ZUFALLSRATEN, number>;
/** Spieloption; ohne Angabe gelten die Standardraten */
export type RatenOption = 'zufall' | EigeneRaten;

export const STANDARD_RATEN: EigeneRaten = {
  ...(Object.fromEntries(ARTEN.map((art) => [art, (60 * TICKS_PRO_SEKUNDE) / GEBAEUDE[art].takt])) as Record<(typeof ARTEN)[number], number>),
  farbe: EINGANG_MENGE.faerber![1],
};

/** auch Werte aus Speicher und Netz: was nicht zur Auswahl steht, wird zum Standard */
export function liesRaten(roh: unknown): EigeneRaten {
  const r = { ...STANDARD_RATEN };
  for (const k of Object.keys(ZUFALLSRATEN) as (keyof EigeneRaten)[]) {
    const w = (roh as Partial<EigeneRaten> | null | undefined)?.[k];
    if ((ZUFALLSRATEN[k] as readonly unknown[]).includes(w)) r[k] = w!;
  }
  return r;
}

function ausRaten(r: EigeneRaten): Werte {
  const takt = { ...STANDARD.takt };
  for (const art of ARTEN) takt[art] = (60 * TICKS_PRO_SEKUNDE) / r[art];
  return { takt, menge: { faerber: [1, r.farbe] } };
}

export function zieheWerte(seed: number): Werte {
  const zufall = rng(seed ^ 0x7a7e);
  const zieh = (a: readonly number[]) => a[Math.floor(zufall() * a.length)];
  return ausRaten(Object.fromEntries(Object.entries(ZUFALLSRATEN).map(([k, a]) => [k, zieh(a)])) as EigeneRaten);
}

export const werteFuer = (option: RatenOption | undefined, seed: number): Werte =>
  option === 'zufall' ? zieheWerte(seed) : option ? ausRaten(liesRaten(option)) : STANDARD;
