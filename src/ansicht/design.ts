// Die wählbaren Designs. Nur Anzeige: Regeln und Formen der Waren bleiben in jedem gleich.
import type { Design, DesignId } from './designs/art';
import { HIGHTECH } from './designs/hightech';
import { NATUR } from './designs/natur';
import { SIMPEL } from './designs/simpel';
import { SPIEL } from './designs/spiel';
import { TECHNIK } from './designs/technik';

export type { Design, DesignId };
export const DESIGNS: readonly Design[] = [SPIEL, NATUR, HIGHTECH, TECHNIK, SIMPEL];

/** gemerkte Wahl aus dem Browser; Unbekanntes wird zum ersten Design */
export const leseDesign = (text: string | null): DesignId => (DESIGNS.find((d) => d.id === text) ?? DESIGNS[0]).id;

let jetzt = DESIGNS[0];
export const aktiv = () => jetzt;
export function setzeDesign(id: DesignId) {
  jetzt = DESIGNS.find((d) => d.id === id) ?? DESIGNS[0];
}
