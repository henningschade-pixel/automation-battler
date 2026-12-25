// Waren als SVG: taugt für Bauleiste und Infokarte und lässt sich als Textur laden.
import { istForm, quarter, toLayers } from '../sim/formen';
import { FARBTOENE } from './texte';

/** Ton des ungefärbten Viertels; die Farben stehen in texte.ts in der Reihenfolge des Warencodes */
const UNGEFAERBT = '#c3cad3';
const RAND = '#0b0e12';
const EBENEN = [1, 0.68, 0.42];
// Viertel oben rechts (Radius 1); die anderen entstehen durch Drehen um je 90°
const PFADE = [
  '', // leer
  'M0 0V-1A1 1 0 0 1 1 0Z', // Kreis
  'M0 0V-.9H.9V0Z', // Quadrat
  'M0 0V-.5L1-1L.5 0Z', // Stern
];

export function warenBild(ware: number, groesse: number): string {
  // Randstärke in Bildpunkten etwa gleich halten, damit kleine Bilder nicht zulaufen
  const rand = Math.max(0.07, 1.6 / groesse);
  let inhalt: string;
  if (!istForm(ware)) {
    inhalt = ware ? `<path d="M0-.95C.35-.45.68-.1.68.27A.68.68 0 0 1-.68.27C-.68-.1-.35-.45 0-.95Z" fill="${FARBTOENE[ware]}" stroke="${RAND}" stroke-width="${rand}"/>` : '';
  } else {
    inhalt = `<circle r="1.04" fill="#ffffff" fill-opacity=".1"/>` + toLayers(ware).map((ebene, e) => {
      const viertel = [0, 1, 2, 3].map((i) => {
        const v = quarter(ebene, i);
        return v ? `<path data-viertel="${e}:${i}" d="${PFADE[v >> 3]}" transform="rotate(${90 * i})" fill="${FARBTOENE[v & 7] || UNGEFAERBT}"/>` : '';
      }).join('');
      // die Randstärke wird mit der Ebene verkleinert, deshalb herausrechnen
      return `<g data-ebene="${e}" transform="scale(${EBENEN[e]})" stroke="${RAND}" stroke-width="${rand / EBENEN[e]}" stroke-linejoin="round">${viertel}</g>`;
    }).join('');
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${groesse}" height="${groesse}" viewBox="-1.1 -1.1 2.2 2.2">${inhalt}</svg>`;
}
