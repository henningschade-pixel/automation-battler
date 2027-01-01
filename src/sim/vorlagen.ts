// Die mitgelieferten Karten, im Format des Map-Designers. Beschrieben ist je der Teil des ersten blauen Vortex,
// der Rest entsteht durch die Symmetrie. Aufbau überall gleich: am Vortex vier Felder reine erste Grundform, weiter draußen zweimal neun davon, außerhalb des Startgebiets weit verteilt sechs kleine Mischfelder, Rot und Blau weiter
// draußen, Stern und Gelb klein und weit vorn. Gräben (2 und 3 Felder) kommen erst mit ausgebauten Brücken. Dazu schwächende Türme zwischen den Seiten.
import { Mischzeichen, MISCHZEICHEN } from './misch';
import { gegenstuecke, Landkarte, LOCH, neueKarte, Punkt, setzePunkt, setzeTurm, setzeVortex, Symmetrie, Zeichen } from './landkarte';

interface Stift {
  /** rundes Vorkommen, Radius wie in KARTE: 4 ≈ 30 Extraktoren, 2,5 ≈ 13, 2 ≈ 10, 1 ≈ 4 */
  vorkommen(z: Zeichen | Mischzeichen, x: number, y: number, r: number): void;
  /** 4 Felder reine Grundform am ersten blauen Vortex und außerhalb des Startgebiets sechs Mischfelder (Abstand zur Vortex-Mitte) */
  heimat(mischfelder: readonly Punkt[]): void;
  /** weitere reine Grundform außerhalb des Startgebiets, je 9 Felder: wer sich ausdehnt, fördert mehr (Henning, 01.01.2027) */
  grundform(lagen: readonly Punkt[]): void;
  loch(x: number, y: number, breit: number, hoch: number): void;
  /** Ringgraben um (x, y), innen ragt bis |dx|, |dy| <= innen */
  insel(x: number, y: number, innen: number, breit: number): void;
  /** neutraler Turm, linke obere Ecke auf dem Zonenraster */
  turm(x: number, y: number): void;
  /** Siegpunkt (Modus Capture), linke obere Ecke auf dem Zonenraster */
  punkt(x: number, y: number): void;
}

function baue(name: string, breite: number, hoehe: number, symmetrie: Symmetrie, vortexe: 2 | 4, vortex: [number, number], male: (s: Stift) => void): Landkarte {
  const k = neueKarte(name, breite, hoehe, symmetrie, vortexe);
  setzeVortex(k, 0, ...vortex);
  const felder = k.felder.split('');
  const setze = (x: number, y: number, z: string) => {
    for (const [a, b] of [[x, y], ...gegenstuecke(k, x, y)]) if (a >= 0 && b >= 0 && a < breite && b < hoehe) felder[b * breite + a] = z;
  };
  const loch = (x: number, y: number, b: number, h: number) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + b; i++) setze(i, j, LOCH);
  };
  const tuerme: [number, number][] = [], punkte: [number, number][] = [];
  const stift: Stift = {
    heimat(mischfelder) {
      // die reine Grundform: genau 4 Felder, als Einziges im Startgebiet
      stift.vorkommen('K', vortex[0] + 1 - 10.5, vortex[1] + 1 - 10.5, 1);
      mischfelder.forEach(([dx, dy], i) => stift.vorkommen(MISCHZEICHEN[i], vortex[0] + 1 + dx, vortex[1] + 1 + dy, 2));
    },
    grundform: (lagen) => lagen.forEach(([x, y]) => stift.vorkommen('K', x, y, 1.5)),
    turm: (x, y) => tuerme.push([x, y]),
    punkt: (x, y) => punkte.push([x, y]),
    vorkommen(z, x, y, r) {
      for (let j = Math.ceil(y - r); j <= y + r; j++)
        for (let i = Math.ceil(x - r); i <= x + r; i++) if ((i - x) ** 2 + (j - y) ** 2 <= r * r) setze(i, j, z);
    },
    loch,
    insel(x, y, innen, b) {
      const n = 2 * (innen + b) + 1;
      loch(x - innen - b, y - innen - b, n, b);
      loch(x - innen - b, y + innen + 1, n, b);
      loch(x - innen - b, y - innen, b, 2 * innen + 1);
      loch(x + innen + 1, y - innen, b, 2 * innen + 1);
    },
  };
  male(stift);
  k.felder = felder.join('');
  for (const [x, y] of tuerme) setzeTurm(k, x, y);
  for (const [x, y] of punkte) setzePunkt(k, x, y);
  return k;
}

export const STANDARDKARTEN: Landkarte[] = [
  // klein und schnell: kurze Wege, je ein Riegel vor der Basis und eine Insel
  baue('Kurzes Duell', 120, 72, 'dreh', 2, [15, 33], (s) => {
    s.heimat([[0, -29], [27, -11], [6, 29], [31, 9], [-12, 33], [36, -28]]);
    s.grundform([[42, 34], [50, 65]]);
    s.vorkommen('r', 36, 12, 2.5);
    s.vorkommen('b', 50, 58, 2);
    s.vorkommen('S', 55, 27, 1);
    s.vorkommen('g', 55, 44, 1);
    s.loch(34, 24, 2, 24);
    s.vorkommen('r', 37, 61, 2.5);
    s.insel(37, 61, 6, 2);
    s.turm(57, 9);
  }),
  // ein Fluss teilt die Karte, hinüber führen zwei Furten: oder man baut Brücken
  baue('Der Graben', 192, 108, 'dreh', 2, [21, 51], (s) => {
    s.heimat([[0, -29], [20, 21], [-18, 23], [27, -16], [45, 8], [0, 46]]);
    s.grundform([[48, 52], [22, 8]]);
    s.vorkommen('r', 52, 24, 2.5);
    s.vorkommen('b', 70, 80, 2);
    s.vorkommen('S', 84, 46, 1);
    s.vorkommen('g', 84, 62, 1);
    s.loch(95, 0, 1, 14);
    s.loch(95, 28, 1, 26);
    s.vorkommen('r', 40, 90, 2.5);
    s.insel(40, 90, 8, 2);
    s.vorkommen('b', 72, 16, 2.5);
    s.insel(72, 16, 8, 3);
    s.turm(87, 18);
  }),
  // lange Gräben teilen drei Bahnen: außen Rot und Blau, in der Mitte Stern und Gelb
  baue('Drei Bahnen', 168, 108, 'dreh', 2, [18, 51], (s) => {
    s.heimat([[0, -29], [-15, 25], [25, 29], [36, -27], [3, 45], [45, 8]]);
    s.grundform([[45, 52], [19, 8]]);
    s.vorkommen('r', 54, 16, 2.5);
    s.vorkommen('b', 58, 91, 2.5);
    s.vorkommen('S', 76, 48, 1);
    s.vorkommen('g', 76, 59, 1);
    s.loch(42, 33, 42, 2);
    s.loch(42, 73, 42, 2);
    s.vorkommen('b', 66, 12, 2);
    s.insel(66, 12, 5, 2);
    s.vorkommen('r', 80, 94, 2);
    s.insel(80, 94, 5, 3);
    s.turm(81, 39);
  }),
  // Stern und Gelb liegen reichlich in einer ummauerten Mitte mit Zugang von oben und unten
  baue('Die Festung', 192, 120, 'dreh', 2, [24, 57], (s) => {
    s.heimat([[0, -29], [-21, 20], [13, 26], [40, 13], [38, -24], [-9, 45]]);
    s.grundform([[51, 58], [25, 14]]);
    s.vorkommen('r', 56, 28, 2.5);
    s.vorkommen('b', 62, 96, 2.5);
    s.vorkommen('S', 86, 52, 1.5);
    s.vorkommen('g', 86, 68, 1.5);
    s.loch(72, 36, 3, 48); // Westmauer, im Gegenstück die Ostmauer
    s.loch(75, 36, 15, 3); // oben bleibt in der Mitte ein Tor
    s.loch(75, 81, 15, 3);
    s.vorkommen('b', 82, 14, 2.5);
    s.insel(82, 14, 6, 2);
    s.vorkommen('r', 36, 102, 2.5);
    s.insel(36, 102, 6, 3);
    s.turm(93, 48); // innerhalb der Mauern
  }),
  // zwei gegen zwei: die Verbündeten teilen sich die Vorkommen an ihrer gemeinsamen Flanke
  baue('Flanken (2 gegen 2)', 192, 144, 'kreuz', 4, [21, 33], (s) => {
    s.heimat([[0, -29], [15, 25], [-18, 23], [29, 7], [37, -13], [37, 27]]);
    s.grundform([[48, 34], [56, 6]]);
    s.vorkommen('r', 52, 15, 2.5);
    s.vorkommen('b', 46, 60, 2.5);
    s.vorkommen('S', 84, 66, 1);
    s.vorkommen('g', 84, 30, 1);
    s.loch(66, 0, 2, 24);
    s.loch(66, 42, 2, 30);
    s.vorkommen('b', 82, 11, 2);
    s.insel(82, 11, 5, 2);
    s.vorkommen('r', 22, 63, 2);
    s.insel(22, 63, 5, 3);
    s.turm(81, 45);
  }),
  // zwei gegen zwei um eine Insel in der Mitte: an Land liegt wenig Stern und Gelb, auf der Insel viel
  baue('Mittelinsel (2 gegen 2)', 216, 156, 'kreuz', 4, [21, 36], (s) => {
    s.heimat([[0, -29], [11, 27], [-18, 23], [34, 13], [27, -33], [44, -12]]);
    s.grundform([[48, 37], [56, 9]]);
    s.vorkommen('r', 54, 18, 2.5);
    s.vorkommen('b', 56, 68, 2.5);
    s.vorkommen('S', 92, 36, 1);
    s.vorkommen('g', 70, 54, 1);
    s.vorkommen('S', 102, 72, 2);
    s.vorkommen('g', 90, 72, 2);
    // Quader um die Mitte mit je einem Tor nach allen Seiten
    s.loch(82, 58, 18, 3);
    s.loch(82, 61, 3, 9);
    s.vorkommen('b', 90, 14, 2.5);
    s.insel(90, 14, 6, 3);
    s.turm(96, 27);
  }),
  // ---------- Capture: eine ungerade Zahl von Siegpunkten, einer genau in der Mitte ----------
  // klein: fünf Punkte, kurze Wege
  baue('Capture: Fünf Höfe', 141, 81, 'dreh', 2, [15, 39], (s) => {
    s.heimat([[0, -29], [-12, 27], [40, -5], [30, -34], [28, 36], [42, 18]]);
    s.grundform([[42, 40], [54, 18]]);
    s.vorkommen('r', 36, 14, 2.5);
    s.vorkommen('b', 52, 64, 2);
    s.vorkommen('S', 62, 30, 1);
    s.vorkommen('g', 62, 50, 1);
    s.loch(48, 30, 2, 21);
    s.punkt(69, 39);
    s.punkt(69, 6);
    s.punkt(42, 57);
    s.turm(69, 21);
  }),
  // groß: sieben Punkte über die ganze Höhe, dazwischen je ein Turm
  baue('Capture: Sieben Posten', 195, 117, 'dreh', 2, [21, 57], (s) => {
    s.heimat([[0, -29], [-18, 23], [19, 23], [35, -25], [45, 8], [0, 46]]);
    s.grundform([[48, 58], [22, 14]]);
    s.vorkommen('r', 54, 24, 2.5);
    s.vorkommen('b', 68, 93, 2);
    s.vorkommen('S', 84, 48, 1);
    s.vorkommen('g', 84, 68, 1);
    s.loch(75, 42, 2, 33);
    s.vorkommen('r', 40, 99, 2.5);
    s.insel(40, 99, 8, 2);
    s.punkt(96, 57);
    s.punkt(96, 9);
    s.punkt(60, 57);
    s.punkt(63, 81);
    s.turm(96, 33);
  }),
  // die Punkte liegen in ummauerten Höfen mit je einem Tor: wer sie halten will, muss hinein
  baue('Capture: Drei Burgen', 171, 105, 'dreh', 2, [18, 51], (s) => {
    s.heimat([[0, -29], [-15, 25], [19, 23], [36, -27], [3, 45], [45, 8]]);
    s.grundform([[43, 42], [19, 8]]);
    s.vorkommen('r', 48, 14, 2.5);
    s.vorkommen('b', 48, 90, 2.5);
    s.vorkommen('S', 70, 30, 1);
    s.vorkommen('g', 70, 74, 1);
    // Mittelburg: Tore oben und unten
    s.loch(75, 42, 3, 21);
    s.loch(78, 42, 3, 3);
    s.loch(90, 42, 3, 3);
    s.punkt(84, 51);
    // obere Burg und ihr Gegenstück: offen zur Mitte
    s.loch(75, 9, 21, 2);
    s.loch(75, 11, 2, 12);
    s.punkt(84, 15);
    s.punkt(45, 51);
    s.turm(108, 30);
  }),
  // zwei gegen zwei: ein Punkt in der Mitte, je zwei vor den Flanken und zwischen den Verbündeten
  baue('Capture: Kreuz (2 gegen 2)', 195, 147, 'kreuz', 4, [21, 33], (s) => {
    s.heimat([[0, -29], [8, 28], [-18, 23], [29, 5], [35, 29], [43, -16]]);
    s.grundform([[46, 24], [60, 56]]);
    s.vorkommen('r', 52, 15, 2.5);
    s.vorkommen('b', 46, 62, 2.5);
    s.vorkommen('S', 84, 60, 1);
    s.vorkommen('g', 84, 30, 1);
    s.loch(66, 33, 2, 30);
    s.punkt(96, 72);
    s.punkt(96, 12);
    s.punkt(60, 72);
    s.turm(72, 18);
  }),
];
