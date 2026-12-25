// Hightech: Raumstation im Weltall, Neonlicht.
import { C, Design, Lage, dreieck, kreis, lage, mische, rr, strahl, winkel, wuerfel } from './art';

const NEON = '#39ff88';
const TON = { extraktor: '#e0b020', verteiler: '#2f8fe0', filter: '#14c8a0', zerschneider: '#b25cff', rotor: '#19c8e0', stapler: '#ff8a30', faerber: '#ff4fa0', mischer: '#e8d21f', posten: '#3f7ce8' };

function leuchte(c: C, farbe: string, weite: number, male: () => void) {
  c.save();
  c.shadowColor = farbe;
  c.shadowBlur = weite;
  male();
  c.restore();
}

export const HIGHTECH: Design = {
  id: 'hightech', name: 'Hightech', wiederholt: 32, hintergrund: 0x03050c, toent: false,
  // die Fabriken des blauen Spielers leuchten neongrün, alle anderen in ihrer Farbe
  akzent: (f) => (f === '#3aa0ff' ? NEON : f),
  boden(c, G) {
    const z = wuerfel(23);
    c.fillStyle = '#03050c';
    c.fillRect(0, 0, G, G);
    // Nebel über die Ränder hinweg, damit die Wiederholung keine Kanten zeigt
    for (const [x, y, r, farbe] of [[0.2, 0.3, 0.34, '#4a1f8a55'], [0.72, 0.65, 0.3, '#0c5f7a50'], [0.85, 0.1, 0.22, '#7a1f6a40'], [0.4, 0.85, 0.24, '#14406a55']] as const)
      for (const dx of [-G, 0, G]) for (const dy of [-G, 0, G]) kreis(c, x * G + dx, y * G + dy, r * G, strahl(c, x * G + dx, y * G + dy, r * G, farbe, farbe.slice(0, 7) + '00'));
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = ['#ffffff', '#9fc4ff', '#ffe9c4', '#ffffff80', '#ffffff50'][(z() * 5) | 0];
      const r = z() < 0.95 ? 1.5 : 3;
      c.fillRect(z() * G, z() * G, r, r);
    }
    for (let i = 0; i < 36; i++) { const x = 20 + z() * (G - 40), y = 20 + z() * (G - 40); leuchte(c, '#cfe6ff', 12, () => kreis(c, x, y, 2.5, '#fff')); }
    c.strokeStyle = '#39ff8817';
    c.lineWidth = 2;
    for (let i = 0; i <= G; i += 64) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, G); c.moveTo(0, i); c.lineTo(G, i); c.stroke(); }
  },
  vorkommen(c, farbe) {
    leuchte(c, farbe, 14, () => rr(c, 6, 6, 52, 52, 8, mische(farbe, 'transparent', 75), farbe, 2));
  },
  band(c, kurve, akzent) {
    leuchte(c, akzent, 9, () => lage(c, kurve, 46, akzent));
    lage(c, kurve, 40, '#08121a');
    lage(c, kurve, 24, mische(akzent, '#08121a', 84), [3, 7]);
    leuchte(c, akzent, 8, () => winkel(c, akzent, 4));
  },
  stutzen: (c, x, y, was) => {
    const f = { ein: '#2de0ff', aus: '#ffd21f', ausschuss: '#ff4f70' }[was];
    leuchte(c, f, 10, () => dreieck(c, x, y, f, '#05070d', 3));
  },
  gehaeuse(c, x, y, b, h, art, akzent) {
    leuchte(c, akzent, 14, () => rr(c, x + 2, y + 2, b - 4, h - 4, 8, '#08101c', akzent, 3));
    rr(c, x + 8, y + 8, b - 16, h - 16, 5, mische(TON[art], 'transparent', 62), TON[art], 2);
    for (const a of [x + 6, x + b - 12]) rr(c, a, y + h - 7, 6, 3, 1, akzent);
  },
  zeichen: () => '#f2fff8',
  muell(c, akzent) {
    leuchte(c, akzent, 14, () => kreis(c, 32, 32, 23, '#000', akzent, 3));
    kreis(c, 32, 32, 14, undefined, mische(akzent, 'black', 55), 2);
  },
  vortex(B, farbe) {
    const x = B / 2;
    return [
      [0, (c) => kreis(c, x, x, x, strahl(c, x, x, x, '#ffffff', farbe, '#00000000'))],
      ...[0, 1, 2, 3, 4].map((i): Lage => [(i % 2 ? -1 : 1) * (0.5 + i * 0.25), (c) => leuchte(c, farbe, 16, () => {
        c.lineCap = 'round';
        c.beginPath(); c.arc(x, x, x - 8 - i * 15, i * 1.3, i * 1.3 + 4.6); c.strokeStyle = i % 2 ? mische(farbe, 'white', 55) : farbe; c.lineWidth = 4; c.stroke();
      })]),
    ];
  },
  karte: { gebiet: 0.13, loch: 0x000000, lochRand: 0xc43cff, belag: 0x0d1c28, gelaender: 0x2de0ff, turm: 0x0d1626 },
};
