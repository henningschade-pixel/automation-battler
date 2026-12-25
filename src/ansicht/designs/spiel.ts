// Spielerisch: helle Wiese, bunte Plastikklötze, dicke Umrisse.
import { bandPfad, Design, dreieck, kreis, lage, mische, rr, winkel, wuerfel } from './art';

const TINTE = '#2b2140';
const TON = { extraktor: '#ffb020', verteiler: '#2f8fe0', filter: '#14b88f', zerschneider: '#a94fe0', rotor: '#12b5c9', stapler: '#ee7126', faerber: '#ef3f8b', mischer: '#d9c21f', posten: '#3f6ee8' };

export const SPIEL: Design = {
  id: 'spiel', name: 'Spielerisch', wiederholt: 16, hintergrund: 0xa9d98a, toent: true, akzent: (f) => f,
  boden(c, G) {
    const z = wuerfel();
    c.fillStyle = '#a9d98a';
    c.fillRect(0, 0, G, G);
    c.fillStyle = '#9fd381';
    for (let x = 0; x < G; x += 64) for (let y = 0; y < G; y += 64) if (((x + y) / 64) % 2) c.fillRect(x, y, 64, 64);
    c.strokeStyle = '#7fbd63';
    c.lineWidth = 3;
    c.lineCap = 'round';
    for (let i = 0; i < 260; i++) {
      const x = 10 + z() * (G - 20), y = 10 + z() * (G - 20);
      c.beginPath(); c.moveTo(x - 6, y - 7); c.lineTo(x, y); c.lineTo(x + 6, y - 8); c.stroke();
    }
    for (let i = 0; i < 60; i++) {
      const x = 10 + z() * (G - 20), y = 10 + z() * (G - 20), bluete = ['#fff', '#ffd1e6', '#fff3a3', '#d6e4ff'][(z() * 4) | 0];
      for (let j = 0; j < 5; j++) kreis(c, x + Math.cos(j * 1.26) * 4, y + Math.sin(j * 1.26) * 4, 3.5, bluete);
      kreis(c, x, y, 3, '#ff9d2e');
    }
  },
  vorkommen(c, farbe) {
    rr(c, 2, 5, 60, 58, 16, '#6c9c58');
    rr(c, 2, 2, 60, 56, 16, mische('#e7d3a0', farbe, 25), TINTE, 3);
  },
  band(c, kurve) {
    const r = 0.36 * 64;
    lage(c, kurve, r * 2 + 8, TINTE);
    lage(c, kurve, r * 2 + 2, '#ffb648');
    lage(c, kurve, r * 2 - 12, TINTE);
    bandPfad(c, kurve); c.lineWidth = r * 2 - 18; c.strokeStyle = '#fff1d2'; c.stroke();
    winkel(c, '#e8a85a', 6);
  },
  stutzen: (c, x, y, was) => dreieck(c, x, y, { ein: '#35c46a', aus: '#ff8a1f', ausschuss: '#ff5468' }[was], TINTE, 6),
  gehaeuse(c, x, y, b, h, art) {
    const ton = TON[art];
    rr(c, x, y + 5, b, h, 14, '#00000040');
    rr(c, x, y, b, h, 14, mische(ton, 'black', 35), TINTE, 4);
    rr(c, x + 3, y + 3, b - 6, h - 14, 11, ton);
    rr(c, x + 8, y + 7, b - 16, 7, 4, '#ffffff66');
  },
  zeichen: () => '#ffffff',
  muell(c) {
    kreis(c, 32, 35, 27, '#00000040');
    kreis(c, 32, 31, 27, '#9b86d0', TINTE, 4);
    kreis(c, 32, 31, 17, TINTE);
  },
  vortex(B, farbe) {
    const x = B / 2;
    return [
      [0, (c) => { kreis(c, x, x + 6, x - 2, '#00000040'); kreis(c, x, x, x - 3, farbe, TINTE, 6); }],
      [0.7, (c) => {
        for (let j = 0; j < 4; j++) {
          c.beginPath();
          for (let t = 0; t <= 1; t += 0.03) {
            const a = j * 1.571 + t * 3.6, r = t * (x - 18);
            c.lineTo(x + Math.cos(a) * r, x + Math.sin(a) * r);
          }
          c.strokeStyle = '#fff'; c.lineWidth = 11; c.lineCap = 'round'; c.stroke();
        }
      }],
      // gegenläufig: kurze Ausschnitte am Rand
      [-0.5, (c) => {
        c.strokeStyle = '#ffffffcc'; c.lineWidth = 6; c.lineCap = 'round';
        for (let j = 0; j < 3; j++) { c.beginPath(); c.arc(x, x, x - 10, j * 2.094, j * 2.094 + 1.1); c.stroke(); }
      }],
      [0, (c) => kreis(c, x, x, 16, '#ffd43b', TINTE, 5)],
    ];
  },
  karte: { gebiet: 0.18, loch: 0x3b2f63, lochRand: 0x2b2140, belag: 0xfff1d2, gelaender: 0x2b2140, turm: 0xfff8e8 },
};
