// Simpel: das nüchterne Aussehen von vor den Designs.
import { Design, Lage, kreis, rr } from './art';

const TOENE = { extraktor: '#7a6a4f', verteiler: '#4d6b8a', filter: '#3f6b63', zerschneider: '#7a5a8a', rotor: '#46787a', stapler: '#8a6b45', faerber: '#8a4d68', mischer: '#8a7d3f', posten: '#31506e' };
const RAND = '#d7dde4', TINTE = '#0b0e12';

export const SIMPEL: Design = {
  id: 'simpel', name: 'Simpel', wiederholt: 4, hintergrund: 0x10142a, toent: true, akzent: (f) => f,
  boden(c, G) {
    c.fillStyle = '#191f38';
    c.fillRect(0, 0, G, G);
    c.fillStyle = '#262e4d';
    for (let i = 0; i <= G; i += 64) { c.fillRect(i - 1, 0, 2, G); c.fillRect(0, i - 1, G, 2); }
  },
  vorkommen(c, farbe) {
    c.globalAlpha = farbe === '#c3cad3' ? 0.14 : 0.3;
    c.fillStyle = farbe;
    c.fillRect(2, 2, 60, 60);
    c.globalAlpha = 1;
  },
  band(c, kurve) {
    const K = 64, r = 0.36 * K;
    const pfad = () => {
      c.beginPath();
      if (!kurve) { c.moveTo(0, K / 2); c.lineTo(K, K / 2); }
      else { c.moveTo(K / 2, kurve > 0 ? 0 : K); c.quadraticCurveTo(K / 2, K / 2, K, K / 2); }
    };
    c.strokeStyle = '#59636f'; c.lineWidth = r * 2; pfad(); c.stroke();
    c.strokeStyle = '#2a3038'; c.lineWidth = r * 2 - 8; pfad(); c.stroke();
    c.strokeStyle = '#737f8d'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(K * 0.56, K * 0.34); c.lineTo(K * 0.74, K * 0.5); c.lineTo(K * 0.56, K * 0.66); c.stroke();
  },
  stutzen(c, x, y, was) {
    c.fillStyle = { ein: '#59d98e', aus: '#ffb020', ausschuss: '#ff6b6b' }[was];
    c.strokeStyle = TINTE;
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(x - 6.5, y - 13); c.lineTo(x + 13, y); c.lineTo(x - 6.5, y + 13); c.closePath();
    c.fill();
    c.stroke();
  },
  gehaeuse(c, x, y, b, h, art) {
    if (art === 'posten') rr(c, x + 4, y + 4, b - 8, h - 8, 24, TOENE.posten, RAND, 5);
    else rr(c, x + 1, y + 1, b - 2, h - 2, 10, TOENE[art], RAND, 2);
  },
  zeichen: (art) => (art === 'posten' ? RAND : '#ffffff'),
  muell(c) { // ein schwarzes Loch
    const g = c.createRadialGradient(32, 32, 8, 32, 32, 28);
    g.addColorStop(0, '#000'); g.addColorStop(0.65, '#000'); g.addColorStop(0.85, '#4a3470'); g.addColorStop(1, 'rgba(120, 90, 170, 0)');
    kreis(c, 32, 32, 28, g);
  },
  vortex(B, farbe) {
    // satte Scheibe und Ringe in der Spielerfarbe, abwechselnd aufgehellt
    const x = B / 2;
    return [
      [0, (c) => { c.globalAlpha = 0.4; kreis(c, x, x, x - 3, farbe); c.globalAlpha = 1; }],
      ...[0, 1, 2, 3, 4, 5].map((i): Lage => [(i % 2 ? -1 : 1) * (0.4 + i * 0.2), (c) => {
        c.lineWidth = 10;
        c.strokeStyle = i % 2 ? `color-mix(in srgb, ${farbe}, white 45%)` : farbe;
        c.beginPath();
        c.arc(x, x, x - 8 - i * 13, i, i + 5);
        c.stroke();
      }]),
    ];
  },
  karte: { gebiet: 0.13, loch: 0x030405, lochRand: 0x4a5663, belag: 0x39424d, gelaender: 0x9fb3c8, turm: 0x2b3353 },
};
