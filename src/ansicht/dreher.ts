// Unregelmäßiges Drehen der Vortex-Kreise. Nur Anzeige, darum ist Zufall hier erlaubt.

/** `v` und `ziel` in Bogenmaß je Sekunde, `rest`: Sekunden bis zum nächsten neuen Ziel */
export interface Drehung { winkel: number; v: number; ziel: number; rest: number }

/** so schnell nähert sich die Drehung ihrem neuen Ziel (je Sekunde): weich, ohne Ruck */
const TRAEGHEIT = 2.5;

export const neueDrehung = (basis: number, zufall = Math.random): Drehung =>
  ({ winkel: zufall() * 2 * Math.PI, v: basis, ziel: basis, rest: 1 + zufall() * 4 });

/** Ein Schritt von `dt` Sekunden. `basis` ist Grundtempo und -richtung des Kreises. */
export function drehe(d: Drehung, basis: number, dt: number, zufall = Math.random) {
  d.rest -= dt;
  if (d.rest <= 0) {
    // neues Tempo (halb bis doppelt), jedes zweite Mal andersherum
    const richtung = (zufall() < 0.5 ? -1 : 1) * Math.sign(d.ziel);
    d.ziel = richtung * Math.abs(basis) * (0.5 + zufall() * 1.5);
    d.rest = 1.5 + zufall() * 4.5;
  }
  d.v += (d.ziel - d.v) * Math.min(1, dt * TRAEGHEIT);
  d.winkel += d.v * dt;
}
