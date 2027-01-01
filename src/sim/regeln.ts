// Darf hier gebaut werden? Dieselbe Regel für Simulation und Bauvorschau.
import { AB_STUFE } from '../config';
import type { Art } from './raster';

export interface Lageplan {
  loch?: (f: number) => boolean;
  belegt: (f: number) => boolean;
  eigen: (f: number) => boolean;
  vorkommen: (f: number) => number;
  stufe: number; // höchste erforschte Stufe
  ab?: Partial<Record<Art, number>>; // ab welcher Stufe es ein Gebäude gibt, je Partie (config AB_STUFE)
  posten: number; // eigene Frontposten
  postenMax: number;
}

/** null = erlaubt, sonst der Grund */
export function bauverbot(art: Art, felder: number[] | null, l: Lageplan): string | null {
  if (art === 'vortex' || art === 'untergrund') return 'Kann nicht gesetzt werden.';
  const ab = (l.ab ?? AB_STUFE)[art] ?? 1;
  if (ab > l.stufe) return `Erst ab Stufe ${ab}: im Vortex erforschen.`;
  if (!felder) return 'Außerhalb der Karte.';
  if (l.loch && felder.some(l.loch)) return 'Ein Loch: nur eine ausgebaute Brücke kommt darüber.';
  if (felder.some(l.belegt)) return 'Hier steht schon etwas.';
  if (!felder.every(l.eigen)) return 'Nur auf eigenem Gebiet.';
  if (art === 'posten' && l.posten >= l.postenMax) return l.postenMax ? `Höchstens ${l.postenMax} Frontposten: mehr im Vortex erforschen.` : 'Noch kein Frontposten frei: den ersten im Vortex erforschen.';
  if (art === 'extraktor' && !l.vorkommen(felder[0])) return 'Der Extraktor braucht ein Vorkommen.';
  return null;
}
