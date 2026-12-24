// Kleine Prüfkarte (die frühere Standardkarte, 96×60 und 96×96). Die Tests mit festen Koordinaten bauen darauf,
// damit sie nicht an der Größe der Spielkarte hängen. Die Spielkarte selbst prüfen karte.test, loch.test und ki.test.
import { GEBIET, KARTE, KARTE4, UEBUNG } from '../src/config';
import { setzeMasse } from '../src/sim/raster';

Object.assign(GEBIET, { startRadius: 11 });
const v = (ware: string, x: number, y: number, r: number) => ({ ware, x, y, r });
Object.assign(KARTE, {
  breite: 96, hoehe: 60, vortex: { x: 9, y: 27 },
  vorkommen: [v('CuCuCuCu', 4, 22, 2.3), v('RuRuRuRu', 4, 34, 2.3), v('rot', 31, 14, 2.5), v('blau', 43, 10, 2.5), v('SuSuSuSu', 44, 26, 2.3), v('gruen', 44, 34, 2.3)],
  loecher: [{ x: 28, y: 20, b: 2, h: 20 }, { x: 36, y: 3, b: 2, h: 15 }],
  tuerme: [],
});
Object.assign(KARTE4, {
  breite: 96, hoehe: 96, vortex: { x: 15, y: 18, front: 0 },
  vorkommen: [v('CuCuCuCu', 8, 15, 2.3), v('RuRuRuRu', 14, 8, 2.3), v('rot', 34, 10, 2.5), v('blau', 44, 24, 2.5), v('SuSuSuSu', 40, 40, 2.3), v('gruen', 43, 35, 2.3)],
  loecher: [{ x: 27, y: 27, b: 2, h: 12 }, { x: 29, y: 27, b: 10, h: 2 }],
  tuerme: [],
});
const posten = [[[15, 27]], [[14, 18], [14, 36]], [], [[24, 27]], [[23, 15], [23, 39]], [[33, 27]], [[33, 15], [33, 39]]];
UEBUNG.forEach((e, i) => Object.assign(e, { neu: posten[i].map(([x, y]) => ({ x, y })) }));
setzeMasse();
