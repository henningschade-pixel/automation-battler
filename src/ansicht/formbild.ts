// Waren als SVG: taugt für Bauleiste und Infokarte und lässt sich als Textur laden.
import { istForm, quarter, toLayers } from '../sim/formen';
import { FARBNAMEN, FARBTOENE } from './texte';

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

const TYPNAMEN = ['', 'Kreis', 'Quadrat', 'Stern'];

/** ein Viertel der Ebene e, Teil Nummer i; `lage` verschiebt es vor dem Drehen */
const teil = (v: number, e: number, i: number, lage = '') =>
  `<path data-viertel="${e}:${i}" d="${PFADE[v >> 3]}" transform="${lage}rotate(${90 * i})" fill="${FARBTOENE[v & 7] || UNGEFAERBT}"/>`;

/** eine Ebene zum Antippen: vier Felder (oben rechts, dann im Uhrzeigersinn) mit dem, was darin liegt */
export function ebenenFeld(ebene: number, e: number, groesse: number): string {
  const felder = [0, 1, 2, 3].map((i) => {
    const v = quarter(ebene, i);
    return `<g data-feld="${e}:${i}" role="button" tabindex="0" aria-label="Viertel ${i + 1}"><rect x="0" y="-1" width="1" height="1" transform="rotate(${90 * i})"/>${v ? teil(v, e, i) : ''}</g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${groesse}" height="${groesse}" viewBox="-1.05 -1.05 2.1 2.1" stroke="${RAND}" stroke-width=".035" stroke-linejoin="round">${felder}</svg>`;
}

/** die Teile je Schicht in Worten, die oberste zuerst wie in der Explosionszeichnung */
export const teileListe = (ware: number): string[] =>
  toLayers(ware).map((ebene) => {
    const zahl = new Map<string, number>();
    for (let i = 0; i < 4; i++) {
      const v = quarter(ebene, i);
      if (!v) continue;
      const name = `${TYPNAMEN[v >> 3]} ${FARBNAMEN[v & 7].toLowerCase() || 'ohne Farbe'}`;
      zahl.set(name, (zahl.get(name) ?? 0) + 1);
    }
    return [...zahl].map(([name, n]) => `${n}× ${name}`).join(', ');
  }).reverse();

/** Explosionszeichnung: die Schichten schräg von oben, übereinander abgehoben, die Viertel nach außen gerückt */
export function explosionsBild(ware: number, breite: number): string {
  const ebenen = toLayers(ware);
  const KIPPEN = 0.6, DICKE = 0.14, ABSTAND = 1.2, LUECKE = 0.07;
  const oben = -(ebenen.length - 1) * ABSTAND;
  const inhalt = ebenen.map((ebene, e) => {
    // Diagonale zur Mitte des Viertels: oben rechts, unten rechts, unten links, oben links
    const stuecke = [3, 0, 2, 1].map((i) => {
      const v = quarter(ebene, i);
      if (!v) return '';
      const dx = (i < 2 ? 1 : -1) * LUECKE, dy = (i === 1 || i === 2 ? 1 : -1) * LUECKE;
      const form = `d="${PFADE[v >> 3]}"`, ab = `translate(${dx} ${dy}) rotate(${90 * i})`;
      // die Seitenfläche: dieselbe Form nach unten versetzt und abgedunkelt
      const seite = [3, 2, 1].map((k) => `<g transform="translate(0 ${(DICKE * k) / 3}) scale(1 ${KIPPEN})"><path ${form} transform="${ab}" fill="${FARBTOENE[v & 7] || UNGEFAERBT}" stroke="none" style="filter:brightness(.55)"/></g>`).join('');
      return `${seite}<g transform="scale(1 ${KIPPEN})">${teil(v, e, i, `translate(${dx} ${dy}) `)}</g>`;
    }).join('');
    return `<g data-ebene="${e}" transform="translate(0 ${-e * ABSTAND}) scale(${EBENEN[e]})">${stuecke}</g>`;
  }).join('');
  const achse = `<line x1="0" x2="0" y1="${oben - 0.75}" y2="0.75" stroke="currentColor" stroke-opacity=".45" stroke-width=".025" stroke-dasharray=".09 .07"/>`;
  const hoehe = 1.6 - oben;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${breite}" height="${Math.round((breite * hoehe) / 2.6)}" viewBox="-1.3 ${oben - 0.75} 2.6 ${hoehe}" stroke="${RAND}" stroke-width=".03" stroke-linejoin="round">${achse}${inhalt}</svg>`;
}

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
        return v ? teil(v, e, i) : '';
      }).join('');
      // die Randstärke wird mit der Ebene verkleinert, deshalb herausrechnen
      return `<g data-ebene="${e}" transform="scale(${EBENEN[e]})" stroke="${RAND}" stroke-width="${rand / EBENEN[e]}" stroke-linejoin="round">${viertel}</g>`;
    }).join('');
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${groesse}" height="${groesse}" viewBox="-1.1 -1.1 2.2 2.2">${inhalt}</svg>`;
}
