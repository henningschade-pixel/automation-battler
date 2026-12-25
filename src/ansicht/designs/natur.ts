// Natur: gedeckte Farben, Moos und Stein, alles Gebaute aus Holz.
import { C, Design, Lage, dreieck, kreis, lage, mische, rr, verlauf, winkel, wuerfel } from './art';

const DUNKEL = '#3a2a1c';
const TON = { extraktor: '#a98548', verteiler: '#5d7f93', filter: '#5d8a72', zerschneider: '#85668c', rotor: '#548b87', stapler: '#a86f45', faerber: '#9a5a6a', mischer: '#8f8a45', posten: '#56708f' };

/** Maserung: ein paar leicht gewellte Linien quer über ein Brett */
function maserung(c: C, x: number, y: number, b: number, h: number) {
  c.strokeStyle = '#3a2a1c38';
  c.lineWidth = 1.5;
  for (let i = y + 7; i < y + h - 3; i += 9) {
    c.beginPath(); c.moveTo(x + 4, i); c.bezierCurveTo(x + b * 0.35, i - 4, x + b * 0.65, i + 4, x + b - 4, i - 1); c.stroke();
  }
}

export const NATUR: Design = {
  id: 'natur', name: 'Natur', wiederholt: 16, hintergrund: 0x7f8b63, toent: true, akzent: (f) => f,
  boden(c, G) {
    const z = wuerfel(11);
    c.fillStyle = '#7f8b63';
    c.fillRect(0, 0, G, G);
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = ['#88946b', '#75825a', '#8f976d', '#6f7a55'][(z() * 4) | 0];
      c.fillRect(z() * G, z() * G, 2 + z() * 4, 2 + z() * 3);
    }
    for (let i = 0; i < 90; i++) { // Laub
      const x = 14 + z() * (G - 28), y = 14 + z() * (G - 28);
      c.save(); c.translate(x, y); c.rotate(z() * 6.3);
      c.fillStyle = ['#a68a4f', '#8c6f43', '#5f7046'][(z() * 3) | 0];
      c.beginPath(); c.moveTo(-8, 0); c.quadraticCurveTo(0, -6, 8, 0); c.quadraticCurveTo(0, 6, -8, 0); c.fill();
      c.restore();
    }
    for (let i = 0; i < 45; i++) { // Kiesel
      const x = 10 + z() * (G - 20), y = 10 + z() * (G - 20), r = 3 + z() * 6;
      kreis(c, x + 2, y + 3, r, '#00000035'); kreis(c, x, y, r, '#9c9b8c'); kreis(c, x - 1.5, y - 1.5, r * 0.5, '#b6b4a2');
    }
  },
  vorkommen(c, farbe) {
    kreis(c, 32, 34, 29, '#00000030');
    kreis(c, 32, 32, 29, '#6b5b45');
    const ton = mische(farbe, '#8d8a78', 30);
    for (const [x, y, r] of [[15, 17, 9], [49, 15, 7], [51, 47, 10], [14, 49, 8]]) { kreis(c, x, y, r, ton, DUNKEL); kreis(c, x - 2, y - 2, r * 0.4, '#ffffff55'); }
  },
  band(c, kurve) {
    lage(c, kurve, 52, DUNKEL);
    lage(c, kurve, 46, '#8a6238');
    lage(c, kurve, 36, DUNKEL);
    lage(c, kurve, 33, '#c29a66');
    lage(c, kurve, 33, '#7a5733', [2, 9]); // Fugen zwischen den Brettchen
    winkel(c, '#6d4a29', 5);
  },
  stutzen: (c, x, y, was) => dreieck(c, x, y, { ein: '#9dc27a', aus: '#e0a453', ausschuss: '#c96a58' }[was], DUNKEL, 4),
  gehaeuse(c, x, y, b, h, art) {
    rr(c, x + 3, y + 7, b, h, 9, '#00000055');
    rr(c, x, y, b, h, 9, verlauf(c, y, y + h, '#c89c66', '#8d6139'), DUNKEL, 3);
    maserung(c, x, y, b, h);
    rr(c, x + 9, y + 9, b - 18, h - 18, 7, TON[art], DUNKEL, 2);
    for (const a of [x + 6, x + b - 6]) for (const e of [y + 6, y + h - 6]) kreis(c, a, e, 2.5, DUNKEL);
  },
  zeichen: () => '#f6ecd6',
  muell(c) {
    kreis(c, 32, 35, 28, '#00000045');
    kreis(c, 32, 32, 28, '#8f8d7f', DUNKEL, 3);
    for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(32 + Math.cos(i * 0.785) * 28, 32 + Math.sin(i * 0.785) * 28); c.lineTo(32 + Math.cos(i * 0.785) * 18, 32 + Math.sin(i * 0.785) * 18); c.strokeStyle = DUNKEL; c.lineWidth = 2; c.stroke(); }
    kreis(c, 32, 32, 18, '#15100b', DUNKEL, 2);
  },
  vortex(B, farbe) {
    const x = B / 2;
    // ein Mühlrad aus Holz um einen Strudel in Spielerfarbe
    return [
      [0, (c) => { kreis(c, x, x + 7, x - 2, '#00000045'); kreis(c, x, x, x - 2, '#a8784a', DUNKEL, 4); }],
      [0.25, (c) => {
        for (let i = 0; i < 12; i++) {
          c.save(); c.translate(x, x); c.rotate(i * 0.5236);
          rr(c, x - 24, -7, 22, 14, 3, '#8a5f38', DUNKEL, 2);
          c.restore();
        }
      }],
      [0, (c) => kreis(c, x, x, x - 24, mische(farbe, '#1d2a22', 25), DUNKEL, 4)],
      ...[0, 1, 2, 3].map((i): Lage => [(i % 2 ? -1 : 1) * (0.6 + i * 0.25), (c) => {
        c.lineCap = 'round';
        c.beginPath(); c.arc(x, x, x - 33 - i * 11, i * 1.7, i * 1.7 + 3.4); c.strokeStyle = mische(farbe, 'white', 55); c.lineWidth = 5; c.stroke();
      }]),
    ];
  },
  karte: { gebiet: 0.13, loch: 0x2a2118, lochRand: 0x5c4a35, belag: 0xc29a66, gelaender: 0x5a3f26, turm: 0xb08a5c },
};
