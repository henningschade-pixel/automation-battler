// Technik: genietete Stahlplatten, Zahnräder, Messing.
import { C, Design, dreieck, kreis, lage, mische, rr, strahl, verlauf, winkel, wuerfel, zahnrad } from './art';

const RUSS = '#14171a';
const TON = { extraktor: '#8a6d2f', verteiler: '#3d6484', filter: '#39705f', zerschneider: '#66487a', rotor: '#34727a', stapler: '#8f5a2c', faerber: '#873f5c', mischer: '#7d7428', posten: '#3f5f88' };
const stahl = (c: C, y0: number, y1: number) => verlauf(c, y0, y1, '#e3e8ec', '#8d979f', '#aab3ba', '#5f686f');
const niete = (c: C, x: number, y: number, r = 3) => { kreis(c, x, y + 1, r, '#00000070'); kreis(c, x, y, r, '#c9d0d6'); kreis(c, x - r / 3, y - r / 3, r / 3, '#ffffff'); };

export const TECHNIK: Design = {
  id: 'technik', name: 'Technik', wiederholt: 16, hintergrund: 0x363c42, toent: true, akzent: (f) => f,
  boden(c, G) {
    const z = wuerfel(31);
    c.fillStyle = '#363c42';
    c.fillRect(0, 0, G, G);
    for (let x = 0; x < G; x += 128) for (let y = 0; y < G; y += 128) {
      rr(c, x + 2, y + 2, 124, 124, 4, ['#3a4147', '#353b41', '#3e454b'][(z() * 3) | 0], '#22262a', 3);
      c.strokeStyle = '#ffffff12'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x + 6, y + 122); c.lineTo(x + 6, y + 6); c.lineTo(x + 122, y + 6); c.stroke();
      for (const a of [x + 14, x + 114]) for (const b of [y + 14, y + 114]) { kreis(c, a, b, 4, '#1d2023'); kreis(c, a - 1, b - 1, 2.5, '#77828b'); }
    }
    for (let i = 0; i < 1600; i++) { c.fillStyle = z() < 0.5 ? '#ffffff0c' : '#00000024'; c.fillRect(z() * G, z() * G, 1 + z() * 14, 1); }
  },
  vorkommen(c, farbe) {
    kreis(c, 32, 32, 30, '#181b1e', '#a9853f', 4);
    zahnrad(c, 32, 32, 24, 10, mische(farbe, '#181b1e', 65));
    kreis(c, 32, 32, 17, '#181b1e');
  },
  band(c, kurve) {
    lage(c, kurve, 54, RUSS);
    lage(c, kurve, 48, '#aab3ba');
    lage(c, kurve, 44, '#4a5157', [2, 14]); // Nieten in den Schienen
    lage(c, kurve, 36, RUSS);
    lage(c, kurve, 32, '#3b3f43');
    lage(c, kurve, 32, '#23262a', [5, 5]); // Gliederkette
    winkel(c, '#d9a441', 5);
  },
  stutzen: (c, x, y, was) => dreieck(c, x, y, { ein: '#86d6a4', aus: '#f2ac3c', ausschuss: '#e8695c' }[was], RUSS, 4),
  gehaeuse(c, x, y, b, h, art) {
    rr(c, x + 3, y + 7, b, h, 8, '#00000070');
    rr(c, x, y, b, h, 8, stahl(c, y, y + h), RUSS, 3);
    rr(c, x + 8, y + 8, b - 16, h - 16, 4, TON[art], RUSS, 2);
    zahnrad(c, x + b / 2, y + h / 2, 21, 9, '#0000004a');
    for (const a of [x + 4.5, x + b - 4.5]) for (const e of [y + 4.5, y + h - 4.5]) niete(c, a, e);
  },
  zeichen: () => '#ffe9b8',
  muell(c) {
    zahnrad(c, 32, 32, 31, 11, stahl(c, 0, 64), RUSS);
    kreis(c, 32, 32, 19, '#060708', '#d9a441', 3);
  },
  vortex(B, farbe) {
    const x = B / 2;
    return [
      [0.3, (c) => zahnrad(c, x, x, x + 5, 16, stahl(c, 0, B), RUSS)],
      [0, (c) => { kreis(c, x, x, x - 19, '#24282c', RUSS, 4); kreis(c, x, x, x - 26, undefined, farbe, 9); }],
      // gegenläufig zum Zahnrad: die Speichen
      [-0.6, (c) => {
        for (let i = 0; i < 6; i++) {
          c.save(); c.translate(x, x); c.rotate(i * 1.047);
          rr(c, -5, 0, 10, x - 30, 3, '#b8913f', RUSS);
          niete(c, 0, x - 38);
          c.restore();
        }
      }],
      [0, (c) => kreis(c, x, x, 26, strahl(c, x, x, 30, '#ffffff', mische(farbe, 'white', 30), farbe), RUSS, 4)],
    ];
  },
  karte: { gebiet: 0.17, loch: 0x0b0d0f, lochRand: 0xd9a441, belag: 0x3b3f43, gelaender: 0xaab3ba, turm: 0x8d979f },
};
