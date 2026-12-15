// Sechseck-Raster ("spitze Oberseite", Zeilen versetzt: ungerade Zeilen sind um eine halbe Kachel nach rechts gerückt).
// Gespeichert wird weiter in einem Rechteck (x = Spalte, y = Zeile), gerechnet wird in axialen Koordinaten (q, r).
// Alles hier ist ganzzahlig oder IEEE-exakt (sqrt), damit die Simulation auf allen Rechnern bitgleich läuft.

/** Richtungen im Uhrzeigersinn ab Osten: 0 O, 1 SO, 2 SW, 3 W, 4 NW, 5 NO. Gegenrichtung = (d + 3) % 6 */
export const NDIR = 6;
export const DIR_NAME = ['Ost', 'Südost', 'Südwest', 'West', 'Nordwest', 'Nordost'];
/** axiale Schritte je Richtung */
export const AQ = [1, 0, -1, -1, 0, 1];
export const AR = [0, 1, 1, 0, -1, -1];
export const opp = (d: number) => (d + 3) % 6;

export const toQ = (x: number, y: number) => x - ((y - (y & 1)) >> 1);
export const fromQ = (q: number, r: number) => q + ((r - (r & 1)) >> 1);

/** Nachbarkachel in Richtung d (Rechteck-Koordinaten) */
export function step(x: number, y: number, d: number, k = 1): [number, number] {
  const r = y + AR[d] * k;
  return [fromQ(toQ(x, y) + AQ[d] * k, r), r];
}

/** Schrittzahl zwischen zwei Kacheln */
export function hexDist(x1: number, y1: number, x2: number, y2: number) {
  const dq = toQ(x2, y2) - toQ(x1, y1),
    dr = y2 - y1;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** Richtung von a nach b, wenn benachbart, sonst -1 */
export function dirTo(x1: number, y1: number, x2: number, y2: number) {
  const dq = toQ(x2, y2) - toQ(x1, y1),
    dr = y2 - y1;
  for (let d = 0; d < 6; d++) if (AQ[d] === dq && AR[d] === dr) return d;
  return -1;
}

/** Mittelpunkt einer Kachel in "Kachelbreiten" (Abstand zweier Nachbarn = 1): ux waagrecht, uy senkrecht */
export const ux = (x: number, y: number) => x + 0.5 * (y & 1);
export const uy = (y: number) => y * 0.8660254037844386;

/** 4 x (euklidischer Abstand)^2 in Kachelbreiten, ganzzahlig. Für Punkte in "doppelten" Koordinaten X2 = 2q + r, Y = r */
export const d2x4 = (dX2: number, dY: number) => dX2 * dX2 + 3 * dY * dY;

/** Euklidischer Abstand in Kachelbreiten (für Bewertungen der KI; Math.sqrt ist überall bitgleich) */
export function edist(x1: number, y1: number, x2: number, y2: number) {
  const dX2 = 2 * (toQ(x2, y2) - toQ(x1, y1)) + (y2 - y1),
    dY = y2 - y1;
  return Math.sqrt(d2x4(dX2, dY)) / 2;
}

// ---------- Gebäudeformen ----------
// Größe = Zahl der Kacheln. Ankerkachel ist (0,0); die Siebener-Blume ist um den Anker zentriert.
export const SHAPES: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[0, 0], [1, 0]], // zwei nebeneinander
  3: [[0, 0], [1, 0], [0, 1]], // Dreieck
  4: [[0, 0], [1, 0], [0, 1], [1, 1]], // Raute
  7: [[0, 0], [1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]], // Blume
};

/** Kacheln eines Gebäudes der Größe n mit Anker (x, y), in Rechteck-Koordinaten */
export function cells(n: number, x: number, y: number): [number, number][] {
  const q0 = toQ(x, y);
  return SHAPES[n].map(([dq, dr]) => [fromQ(q0 + dq, y + dr), y + dr]);
}

/** Schwerpunkt in doppelten Koordinaten, mal n (ganzzahlig): [n*X2, n*Y] */
export function centroidN(n: number, x: number, y: number): [number, number] {
  const q0 = toQ(x, y);
  let sx = 0,
    sy = 0;
  for (const [dq, dr] of SHAPES[n]) {
    sx += 2 * (q0 + dq) + (y + dr);
    sy += y + dr;
  }
  return [sx, sy];
}

/** Schwerpunkt in Kachelkoordinaten (ux, uy), als Kommazahl (nur für Anzeige und KI-Bewertung) */
export function centroidU(n: number, x: number, y: number): [number, number] {
  const [sx, sy] = centroidN(n, x, y);
  return [sx / n / 2, (sy / n) * 0.8660254037844386];
}

/** Zerlegt einen axialen Abstand in zwei benachbarte Richtungen: a Schritte in d1, dann b Schritte in d2 (a, b >= 0) */
export function splitDirs(dq: number, dr: number): [number, number, number, number] {
  for (let d = 0; d < 6; d++) {
    const e = (d + 1) % 6;
    // dq = a*AQ[d] + b*AQ[e], dr = a*AR[d] + b*AR[e]
    const det = AQ[d] * AR[e] - AQ[e] * AR[d];
    const a = (dq * AR[e] - AQ[e] * dr) / det,
      b = (AQ[d] * dr - dq * AR[d]) / det;
    if (a >= 0 && b >= 0) return [d, a, e, b];
  }
  return [0, 0, 1, 0];
}
