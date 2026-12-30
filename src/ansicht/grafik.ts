// Gebäude als Canvas-Bilder. Alle zeigen nach Osten; zwei Felder breite Maschinen haben "links" oben.
// Wie etwas aussieht, bestimmt das gewählte Design; wo Ein- und Ausgänge sitzen, steht hier.
import { GEBAEUDE } from '../config';
import type { Art } from '../sim/raster';
import { aktiv } from './design';
import { C, KACHEL, Kasten } from './designs/art';

export { KACHEL };
/** so weit dürfen Ein- und Ausgänge über das Feld hinausragen; rundum gleich, damit das Bild mittig bleibt */
const RAND = 14;
const BLAU = '#3aa0ff';

function leinwand(b: number, h: number, male: (c: C) => void): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = b;
  cv.height = h;
  male(cv.getContext('2d')!);
  return cv;
}

export const bodenBild = () => {
  const G = aktiv().wiederholt * KACHEL;
  return leinwand(G, G, (c) => aktiv().boden(c, G));
};
export const vorkommenBild = (farbe: string) => leinwand(KACHEL, KACHEL, (c) => aktiv().vorkommen(c, farbe));

/** Markierung eines Vortex-Eingangs: ein Feld, die Ware läuft nach Osten hinein */
export const eingangBild = () => leinwand(KACHEL + 2 * RAND, KACHEL + 2 * RAND, (c) => aktiv().stutzen(c, RAND - 2, RAND + KACHEL / 2, 'ein'));

/** Band: 0 gerade, 1 Zulauf von Norden, -1 Zulauf von Süden; Ausgang immer Osten. `farbe` ist die des Besitzers */
export const bandBild = (kurve: -1 | 0 | 1, farbe = BLAU) => leinwand(KACHEL, KACHEL, (c) => aktiv().band(c, kurve, aktiv().akzent(farbe)));

/** Stück vom Feldrand bis in ein querlaufendes Band, deckt dessen Rand ab: so sieht man die Einmündung */
export const muendungBild = (farbe = BLAU) => {
  const voll = bandBild(0, farbe), breit = KACHEL * 0.14 + 8;
  return leinwand(KACHEL, KACHEL, (c) => c.drawImage(voll, 0, 0, breit, KACHEL, 0, 0, breit, KACHEL));
};

/** Zeichen in der Mitte eines Gehäuses */
function zeichen(c: C, art: Kasten, mx: number, my: number, farbe: string, quer: boolean) {
  c.strokeStyle = c.fillStyle = farbe;
  c.lineWidth = 6;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  if (art === 'extraktor') { c.arc(mx, my, 13, 0, 7); c.stroke(); c.beginPath(); c.arc(mx, my, 4, 0, 7); c.fill(); }
  else if (art === 'verteiler') { for (const [x, y] of [[1, 0], [0, 1], [0, -1], [-1, 0]]) { c.moveTo(mx, my); c.lineTo(mx + x * 16, my + y * 16); } c.stroke(); }
  else if (art === 'filter') { c.moveTo(mx - 14, my - 12); c.lineTo(mx + 14, my - 12); c.lineTo(mx + 4, my + 1); c.lineTo(mx + 4, my + 12); c.lineTo(mx - 4, my + 12); c.lineTo(mx - 4, my + 1); c.closePath(); c.stroke(); }
  else if (art === 'zerschneider') { // Kreis mit Schnitt. Die Karte dreht das Bild: `quer` hält den Strich auf dem Bildschirm senkrecht
    c.arc(mx, my, 15, 0, 7); c.stroke(); c.beginPath();
    const [x, y] = quer ? [1, 0] : [0, 1];
    c.moveTo(mx - 23 * x, my - 23 * y); c.lineTo(mx + 23 * x, my + 23 * y); c.stroke();
  }
  else if (art === 'rotor') { c.arc(mx, my, 14, -0.4, 4.6); c.stroke(); c.beginPath(); c.moveTo(mx - 2, my - 23); c.lineTo(mx + 12, my - 14); c.lineTo(mx - 2, my - 5); c.closePath(); c.fill(); }
  else if (art === 'stapler') { for (const y of [-11, 2, 15]) { c.moveTo(mx - 14, my + y); c.lineTo(mx, my + y - 9); c.lineTo(mx + 14, my + y); } c.stroke(); }
  else if (art === 'faerber') { c.moveTo(mx, my - 19); c.bezierCurveTo(mx + 9, my - 5, mx + 14, my + 2, mx + 14, my + 7); c.arc(mx, my + 7, 14, 0, Math.PI); c.bezierCurveTo(mx - 14, my + 2, mx - 9, my - 5, mx, my - 19); c.fill(); }
  else if (art === 'mischer') { for (const [x, y] of [[-8, 6], [8, 6], [0, -8]]) { c.moveTo(mx + x + 10, my + y); c.arc(mx + x, my + y, 10, 0, 7); } c.stroke(); }
  else { c.beginPath(); c.arc(mx, my, 18, 0, 7); c.fill(); }
}

/** Schild an einem Eingang: was dort hineingehört, eine Form oder Farbe (Tropfen). Die Karte hält es aufrecht */
export function einlassBild(was: 'form' | 'farbe'): HTMLCanvasElement {
  return leinwand(KACHEL, KACHEL, (c) => {
    const m = KACHEL / 2;
    c.fillStyle = '#10151c';
    c.strokeStyle = '#ffffff';
    c.lineWidth = 4;
    c.beginPath(); c.arc(m, m, m - 3, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#ffffff';
    c.beginPath();
    if (was === 'farbe') { c.moveTo(m, m - 21); c.bezierCurveTo(m + 9, m - 7, m + 13, m, m + 13, m + 6); c.arc(m, m + 6, 13, 0, Math.PI); c.bezierCurveTo(m - 13, m, m - 9, m - 7, m, m - 21); c.fill(); return; }
    // Form: eine Scheibe aus vier Vierteln, wie die ungefärbte Ware
    c.arc(m, m, 17, 0, 7); c.fill();
    c.strokeStyle = '#10151c';
    c.beginPath(); c.moveTo(m - 18, m); c.lineTo(m + 18, m); c.moveTo(m, m - 18); c.lineTo(m, m + 18); c.stroke();
  });
}

/** Radien der Kreise um den Frontposten, von innen nach außen */
export const POSTEN_RINGE = [40, 62];

/** ein Kreis des Frontpostens, mittig auf dessen Bild zu legen */
export function ringBild(r: number, farbe = BLAU): HTMLCanvasElement {
  const d = aktiv(), G = 3 * KACHEL;
  return leinwand(G, G, (c) => {
    c.strokeStyle = d.zeichen('posten', d.akzent(farbe));
    c.lineWidth = 6;
    c.beginPath(); c.arc(G / 2, G / 2 - (d.id === 'spiel' ? 3 : 0), r, 0, 7); c.stroke();
  });
}

/** Lagen des Vortex einzeln, samt Rand wie bei den anderen Gebäuden */
export function vortexLagen(farbe: string): { dreh: number; bild: HTMLCanvasElement }[] {
  const breit = GEBAEUDE.vortex.breit * KACHEL;
  return aktiv().vortex(breit, farbe).map(([dreh, male]) => ({ dreh, bild: leinwand(breit + 2 * RAND, breit + 2 * RAND, (c) => { c.translate(RAND, RAND); male(c); }) }));
}

/**
 * `farbe` ist die des Besitzers: am Vortex immer, sonst nur in Designs, die nicht tönen.
 * `bewegt`: ohne die Teile, die die Karte selbst bewegt (Kreise des Frontpostens).
 */
export function bauBild(art: Art, farbe = BLAU, bewegt = false, quer = false): HTMLCanvasElement {
  const K = KACHEL, n = GEBAEUDE[art].breit, d = aktiv(), akzent = d.akzent(farbe);
  if (art === 'band') return bandBild(0, farbe);
  const breit = art === 'vortex' || art === 'posten' ? n * K : K, hoch = n * K;
  return leinwand(breit + 2 * RAND, hoch + 2 * RAND, (c) => {
    c.translate(RAND, RAND);
    if (art === 'vortex') return d.vortex(breit, farbe).forEach(([, male]) => male(c));
    if (art === 'muell') return d.muell(c, akzent);
    if (art === 'untergrund') { // Zeichen für die Brücke: Band unten, Fahrbahn quer darüber
      const hex = (z: number) => `#${z.toString(16).padStart(6, '0')}`;
      c.save(); c.translate(K / 2, K / 2); c.rotate(Math.PI / 2); c.drawImage(bandBild(0, farbe), -K / 2, -K / 2); c.restore();
      c.fillStyle = hex(d.karte.gelaender); c.fillRect(0, K * 0.27, K, K * 0.46);
      c.fillStyle = hex(d.karte.belag); c.fillRect(0, K * 0.34, K, K * 0.32);
      return d.stutzen(c, K / 2, K / 2, 'aus');
    }
    const mx = breit / 2, my = hoch / 2;
    d.gehaeuse(c, 4, 4, breit - 8, hoch - 8, art, akzent);
    zeichen(c, art, mx, my - (d.id === 'spiel' ? 3 : 0), d.zeichen(art, akzent), quer);
    const zelle = (i: number) => K / 2 + i * K;
    if (art === 'posten') { // je Seite ein Eingang in der Mitte
      if (!bewegt) for (const r of POSTEN_RINGE) c.drawImage(ringBild(r, farbe), mx - (3 * K) / 2, my - (3 * K) / 2);
      for (let i = 0; i < 4; i++) {
        c.save(); c.translate(mx, my); c.rotate((i * Math.PI) / 2); d.stutzen(c, -mx - 2, 0, 'ein'); c.restore();
      }
      return;
    }
    if (art === 'filter') {
      d.stutzen(c, -2, K / 2, 'ein');
      d.stutzen(c, K - 2, K / 2, 'aus');
      // Ausschuss: nach rechts in Blickrichtung
      c.save(); c.translate(K / 2, K); c.rotate(Math.PI / 2); d.stutzen(c, -2, 0, 'ausschuss'); c.restore();
      return;
    }
    if (art === 'verteiler') return;
    const eingaenge = { extraktor: 0, rotor: 1, zerschneider: 1, stapler: 2, faerber: 2, mischer: 2 }[art];
    for (let i = 0; i < eingaenge; i++) d.stutzen(c, -2, zelle(i), 'ein');
    for (let i = 0; i < (art === 'zerschneider' ? 2 : 1); i++) d.stutzen(c, K - 2, zelle(i), 'aus');
  });
}
