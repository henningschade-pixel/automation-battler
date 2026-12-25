// Was ein Design zeichnet, und Werkzeug, das alle Designs teilen.
import type { Art } from '../../sim/raster';

export const KACHEL = 64; // Bildpunkte je Feld in den Vorlagen
export type DesignId = 'spiel' | 'natur' | 'hightech' | 'technik' | 'simpel';
export type C = CanvasRenderingContext2D;
/** Gebäude mit Gehäuse; Band, Müll, Vortex und Brücke zeichnet jedes Design für sich */
export type Kasten = Exclude<Art, 'band' | 'untergrund' | 'muell' | 'vortex'>;

/** eine Lage des Vortex: Drehung in Bogenmaß je Sekunde (negativ = gegenläufig, 0 = steht) und wie sie gemalt wird */
export type Lage = [dreh: number, male: (c: C) => void];

export interface Design {
  id: DesignId;
  name: string;
  hintergrund: number;
  /** true: Band und Gebäude werden in der Spielerfarbe getönt; false: sie bekommen sie als Akzent */
  toent: boolean;
  /** Akzentfarbe zur Spielerfarbe (nur wenn nicht getönt wird) */
  akzent(spieler: string): string;
  /** nach so vielen Feldern je Kante wiederholt sich der Untergrund */
  wiederholt: number;
  /** Untergrund: ein Quadrat der Kantenlänge G, das sich nahtlos wiederholt */
  boden(c: C, G: number): void;
  /** ein Feld mit Vorkommen; `farbe` ist die der Ware */
  vorkommen(c: C, farbe: string): void;
  /** Band nach Osten: 0 gerade, 1 Zulauf von Norden, -1 von Süden */
  band(c: C, kurve: -1 | 0 | 1, akzent: string): void;
  /** Ein- oder Ausgang: Dreieck mit Spitze nach Osten um (x, y) */
  stutzen(c: C, x: number, y: number, farbe: 'ein' | 'aus' | 'ausschuss'): void;
  /** Gehäuse eines Gebäudes in der Fläche (x, y, b, h) */
  gehaeuse(c: C, x: number, y: number, b: number, h: number, art: Kasten, akzent: string): void;
  /** Zeichen auf dem Gehäuse */
  zeichen(art: Kasten, akzent: string): string;
  muell(c: C, akzent: string): void;
  /** Lagen von unten nach oben; die sich drehenden bewegt die Karte einzeln */
  vortex(breit: number, farbe: string): Lage[];
  karte: {
    gebiet: number; // Deckkraft der Gebietsfläche
    loch: number; lochRand: number;
    belag: number; gelaender: number; // Brücken
    turm: number;
  };
}

export const kreis = (c: C, x: number, y: number, r: number, fill?: string | CanvasGradient, strich?: string, lw = 2) => {
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (strich) { c.strokeStyle = strich; c.lineWidth = lw; c.stroke(); }
};
export const rr = (c: C, x: number, y: number, b: number, h: number, r: number, fill?: string | CanvasGradient, strich?: string, lw = 2) => {
  c.beginPath();
  c.roundRect(x, y, b, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (strich) { c.strokeStyle = strich; c.lineWidth = lw; c.stroke(); }
};
/** Verlauf von oben nach unten */
export const verlauf = (c: C, y0: number, y1: number, ...farben: string[]) => {
  const g = c.createLinearGradient(0, y0, 0, y1);
  farben.forEach((f, i) => g.addColorStop(i / (farben.length - 1), f));
  return g;
};
export const strahl = (c: C, x: number, y: number, r: number, ...farben: string[]) => {
  const g = c.createRadialGradient(x, y, 1, x, y, r);
  farben.forEach((f, i) => g.addColorStop(i / (farben.length - 1), f));
  return g;
};
export const mische = (farbe: string, mit: string, prozent: number) => `color-mix(in srgb, ${farbe}, ${mit} ${prozent}%)`;

export function zahnrad(c: C, x: number, y: number, r: number, zaehne: number, fill: string | CanvasGradient, strich?: string) {
  c.beginPath();
  for (let i = 0; i < zaehne * 4; i++) {
    const a = (i / (zaehne * 4)) * 2 * Math.PI, q = i % 4 < 2 ? r : r * 0.8;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (strich) { c.strokeStyle = strich; c.lineWidth = 2; c.stroke(); }
}

/** Mittellinie eines Bandstücks */
export function bandPfad(c: C, kurve: -1 | 0 | 1) {
  const K = KACHEL;
  c.beginPath();
  if (!kurve) { c.moveTo(-1, K / 2); c.lineTo(K + 1, K / 2); }
  else { c.moveTo(K / 2, kurve > 0 ? -1 : K + 1); c.quadraticCurveTo(K / 2, K / 2, K + 1, K / 2); }
}
/** eine Lage des Bandes entlang der Mittellinie */
export function lage(c: C, kurve: -1 | 0 | 1, breite: number, farbe: string, strichel: number[] = []) {
  c.setLineDash(strichel);
  c.lineWidth = breite;
  c.strokeStyle = farbe;
  c.lineCap = 'butt';
  bandPfad(c, kurve);
  c.stroke();
  c.setLineDash([]);
}
/** Laufrichtung auf dem Band */
export function winkel(c: C, farbe: string, breite: number) {
  const K = KACHEL;
  c.strokeStyle = farbe;
  c.lineWidth = breite;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(K * 0.56, K * 0.34);
  c.lineTo(K * 0.74, K * 0.5);
  c.lineTo(K * 0.56, K * 0.66);
  c.stroke();
}
export function dreieck(c: C, x: number, y: number, fill: string, strich: string, breite: number) {
  c.beginPath();
  c.moveTo(x - 9, y - 12);
  c.lineTo(x + 10, y);
  c.lineTo(x - 9, y + 12);
  c.closePath();
  c.lineJoin = 'round';
  c.strokeStyle = strich;
  c.lineWidth = breite;
  c.stroke();
  c.fillStyle = fill;
  c.fill();
}

/** Zufallszahlen mit festem Start, damit ein Boden immer gleich aussieht */
export function wuerfel(start = 7) {
  let s = start;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
