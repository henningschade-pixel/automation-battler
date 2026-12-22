// Zwischenstand: Schauseite der Formen. Das Spielfeld kommt mit den nächsten Etappen.
import { FARBE, STUFEN } from './config';
import { warenBild } from './ansicht/formbild';
import { parse } from './sim/formen';

const GROESSEN = [96, 32, 16];
const karte = (name: string, ware: number, code = '') =>
  `<figure><div class="bilder">${GROESSEN.map((g) => warenBild(ware, g)).join('')}</div><figcaption><b>${name}</b>${code ? `<code>${code}</code>` : ''}</figcaption></figure>`;
const gruppe = (titel: string, karten: string[]) => `<h2>${titel}</h2><div class="reihe">${karten.join('')}</div>`;

document.getElementById('formen')!.innerHTML =
  gruppe('Die fünf Stufen', STUFEN.map((s, i) => karte(`Stufe ${i + 1}`, parse(s.form), s.form))) +
  gruppe('Grundformen', [['Kreis', 'CuCuCuCu'], ['Quadrat', 'RuRuRuRu'], ['Stern', 'SuSuSuSu']].map(([n, c]) => karte(n, parse(c), c))) +
  gruppe('Farben', [karte('Rot', FARBE.rot), karte('Grün', FARBE.gruen), karte('Blau', FARBE.blau)]);
