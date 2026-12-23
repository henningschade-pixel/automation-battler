// Gebäude als Canvas-Bilder. Alle zeigen nach Osten; zwei Felder breite Maschinen haben "links" oben.
import { GEBAEUDE } from '../config';
import type { Art } from '../sim/raster';

export const KACHEL = 64; // Bildpunkte je Feld in den Vorlagen
const EIN = '#59d98e', AUS = '#ffb020';
const TOENE: Partial<Record<Art, string>> = {
  extraktor: '#7a6a4f', verteiler: '#4d6b8a', filter: '#3f6b63', muell: '#6e4a4a', zerschneider: '#7a5a8a', rotor: '#46787a', stapler: '#8a6b45', faerber: '#8a4d68',
};

function leinwand(b: number, h: number, male: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = b;
  cv.height = h;
  male(cv.getContext('2d')!);
  return cv;
}

/** Dreieck an der Stelle (x, y), Spitze nach Osten */
function pfeil(c: CanvasRenderingContext2D, x: number, y: number, farbe: string, g = 9) {
  c.fillStyle = farbe;
  c.strokeStyle = '#0b0e12';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x - g / 2, y - g);
  c.lineTo(x + g, y);
  c.lineTo(x - g / 2, y + g);
  c.closePath();
  c.fill();
  c.stroke();
}

/** Band: 0 gerade, 1 Zulauf von Norden, -1 Zulauf von Süden; Ausgang immer Osten */
export const bandBild = (kurve: -1 | 0 | 1) =>
  leinwand(KACHEL, KACHEL, (c) => {
    const K = KACHEL, r = 0.36 * K;
    const pfad = () => {
      c.beginPath();
      if (!kurve) { c.moveTo(0, K / 2); c.lineTo(K, K / 2); }
      else { c.moveTo(K / 2, kurve > 0 ? 0 : K); c.quadraticCurveTo(K / 2, K / 2, K, K / 2); }
    };
    c.strokeStyle = '#59636f'; c.lineWidth = r * 2; pfad(); c.stroke();
    c.strokeStyle = '#2a3038'; c.lineWidth = r * 2 - 8; pfad(); c.stroke();
    c.strokeStyle = '#737f8d'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(K * 0.56, K * 0.34); c.lineTo(K * 0.74, K * 0.5); c.lineTo(K * 0.56, K * 0.66); c.stroke();
  });

export function bauBild(art: Art, einstieg = true): HTMLCanvasElement {
  const K = KACHEL, n = GEBAEUDE[art].breit;
  if (art === 'band') return bandBild(0);
  const breit = art === 'vortex' || art === 'posten' ? n * K : K, hoch = n * K;
  return leinwand(breit, hoch, (c) => {
    if (art === 'vortex') {
      for (let i = 0; i < 6; i++) {
        c.strokeStyle = `hsl(${265 + i * 8} 80% ${30 + i * 8}%)`;
        c.lineWidth = 10;
        c.beginPath();
        c.arc(breit / 2, hoch / 2, breit / 2 - 8 - i * 13, i, i + 5);
        c.stroke();
      }
      return;
    }
    if (art === 'posten') {
      c.fillStyle = '#31506e';
      c.strokeStyle = '#d7dde4';
      c.lineWidth = 5;
      c.beginPath(); c.roundRect(8, 8, breit - 16, hoch - 16, 24); c.fill(); c.stroke();
      for (const r of [62, 40]) { c.beginPath(); c.arc(breit / 2, hoch / 2, r, 0, 7); c.stroke(); }
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(breit / 2, hoch / 2, 18, 0, 7); c.fill();
      return;
    }
    if (art === 'untergrund') {
      c.fillStyle = '#4d5663';
      c.beginPath(); c.roundRect(4, 8, K - 8, K - 16, 10); c.fill();
      c.fillStyle = '#0b0e12';
      c.beginPath(); c.ellipse(einstieg ? K * 0.66 : K * 0.34, K / 2, 9, 18, 0, 0, 7); c.fill();
      pfeil(c, einstieg ? K * 0.24 : K * 0.76, K / 2, einstieg ? EIN : AUS);
      return;
    }
    c.fillStyle = TOENE[art]!;
    c.strokeStyle = '#d7dde4';
    c.lineWidth = 2;
    c.beginPath(); c.roundRect(5, 5, breit - 10, hoch - 10, 10); c.fill(); c.stroke();
    // Zeichen in der Mitte
    c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineWidth = 5; c.lineCap = 'round';
    const mx = breit / 2, my = hoch / 2;
    c.beginPath();
    if (art === 'extraktor') { c.arc(mx, my, 14, 0, 7); c.stroke(); c.beginPath(); c.arc(mx, my, 4, 0, 7); c.fill(); }
    else if (art === 'verteiler') { for (const [x, y] of [[1, 0], [0, 1], [0, -1], [-1, 0]]) { c.moveTo(mx, my); c.lineTo(mx + x * 18, my + y * 18); } c.stroke(); }
    else if (art === 'filter') { c.moveTo(mx - 15, my - 13); c.lineTo(mx + 15, my - 13); c.lineTo(mx + 4, my + 1); c.lineTo(mx + 4, my + 13); c.lineTo(mx - 4, my + 13); c.lineTo(mx - 4, my + 1); c.closePath(); c.stroke(); }
    else if (art === 'muell') { c.moveTo(mx - 13, my - 13); c.lineTo(mx + 13, my + 13); c.moveTo(mx + 13, my - 13); c.lineTo(mx - 13, my + 13); c.stroke(); }
    else if (art === 'zerschneider') { c.setLineDash([10, 9]); c.moveTo(mx, 16); c.lineTo(mx, hoch - 16); c.stroke(); }
    else if (art === 'rotor') { c.arc(mx, my, 15, -0.4, 4.6); c.stroke(); pfeil(c, mx + 2, my - 15, '#fff', 7); }
    else if (art === 'stapler') { for (const y of [-12, 2, 16]) { c.moveTo(mx - 15, my + y); c.lineTo(mx, my + y - 9); c.lineTo(mx + 15, my + y); } c.stroke(); }
    else { c.moveTo(mx, my - 20); c.bezierCurveTo(mx + 9, my - 6, mx + 15, my + 2, mx + 15, my + 7); c.arc(mx, my + 7, 15, 0, Math.PI); c.bezierCurveTo(mx - 15, my + 2, mx - 9, my - 6, mx, my - 20); c.fill(); }
    // Ein- und Ausgänge
    const zelle = (i: number) => K / 2 + i * K;
    if (art === 'filter') {
      pfeil(c, 9, K / 2, EIN);
      pfeil(c, K - 11, K / 2, AUS);
      // Ausschuss: nach rechts in Blickrichtung
      c.save(); c.translate(K / 2, K - 11); c.rotate(Math.PI / 2); pfeil(c, 0, 0, '#ff6b6b'); c.restore();
      return;
    }
    if (art === 'verteiler' || art === 'muell') return;
    const eingaenge = { extraktor: 0, rotor: 1, zerschneider: 1, stapler: 2, faerber: 2 }[art];
    const ausgaenge = art === 'zerschneider' ? 2 : 1;
    for (let i = 0; i < eingaenge; i++) pfeil(c, 9, zelle(i), EIN);
    for (let i = 0; i < ausgaenge; i++) pfeil(c, K - 11, zelle(i), AUS);
  });
}
