// Je Design ein Klangset: eigenes Instrument, eigene Tonart, eigene Baugeräusche, Musik und Fabriklärm.
import { note, stoss } from './bausteine';
import type { DesignId } from './designs/art';
import type { KlangName } from './ereignisse';
import { SIMPEL_KLANG } from './klang-simpel';

type C = BaseAudioContext;
type Z = AudioNode;
export interface Anschlag { f: number; t?: number; dauer: number; laut: number }

export interface KlangSet {
  grund: number; // tiefster Ton in Hertz
  leiter: number[]; // fünf Halbtöne: die Tonleiter aller Effekte und der Melodie
  /** das Instrument: ein angeschlagener Ton */
  ton(c: C, z: Z, ab: number, a: Anschlag): void;
  // Baugeräusche
  klick(c: C, z: Z, t: number): void;
  bauen(c: C, z: Z, t: number): void;
  posten(c: C, z: Z, t: number): void;
  abriss(c: C, z: Z, t: number): void;
  drehen(c: C, z: Z, t: number): void;
  nein(c: C, z: Z, t: number): void;
  alarm(c: C, z: Z, t: number): void;
  /** Effekte, die statt der gemeinsamen Tonfolge ganz eigen klingen */
  eigen?: Partial<Record<KlangName, (c: C, z: Z, t: number, stufe: number) => void>>;
  musik: {
    takt: number; // Sekunden je Akkord
    akkorde: number[][]; // Halbtöne über dem Grundton
    flaeche(c: C, z: Z, t: number, f: number, dauer: number): void; // ein Ton des Akkords
    /** was über und unter dem Akkord geschieht: Melodie, Rhythmus, Umgebung */
    dazu(c: C, z: Z, t: number, akkord: number[], zufall: () => number): void;
  };
  werk: { art: OscillatorType; f: number; tief: number; laut: number; schlag: number[]; schlagDauer: number };
}

/** Ton Nummer i der Tonleiter, über die Oktaven fortgesetzt */
export const stufenTon = (s: KlangSet, i: number) => s.grund * 2 ** ((s.leiter[i % 5] + 12 * Math.floor(i / 5)) / 12);
const hz = (grund: number, halbton: number) => grund * 2 ** (halbton / 12);

// ---------- Spielerisch: Holzschlägel und Plastikklötze, Dur, hüpfend ----------
const spiel: KlangSet = {
  grund: 65.41, leiter: [0, 2, 4, 7, 9],
  ton(c, z, ab, { f, t = 0, dauer, laut }) {
    note(c, z, ab, { f, t, dauer, laut });
    note(c, z, ab, { f: f * 4, t, dauer: dauer * 0.2, laut: laut * 0.35 });
  },
  klick: (c, z, t) => note(c, z, t, { f: 620, nach: 1100, dauer: 0.05, laut: 0.14 }),
  bauen(c, z, t) {
    note(c, z, t, { f: 260, nach: 620, dauer: 0.09, laut: 0.34 }); // Plopp
    stoss(c, z, t, { f: 2600, dauer: 0.025, laut: 0.18 });
  },
  posten(c, z, t) {
    note(c, z, t, { f: 130, nach: 520, dauer: 0.22, laut: 0.34, art: 'triangle' });
    [20, 22, 25].forEach((i, n) => spiel.ton(c, z, t, { f: stufenTon(spiel, i), t: 0.18 + n * 0.07, dauer: 0.3, laut: 0.18 }));
  },
  abriss(c, z, t) {
    note(c, z, t, { f: 700, nach: 140, dauer: 0.16, laut: 0.24, art: 'triangle' });
    stoss(c, z, t, { f: 1600, nach: 400, dauer: 0.1, laut: 0.18 });
  },
  drehen(c, z, t) {
    note(c, z, t, { f: 500, nach: 760, dauer: 0.05, laut: 0.14, art: 'triangle' });
    note(c, z, t, { f: 760, nach: 980, t: 0.055, dauer: 0.05, laut: 0.12, art: 'triangle' });
  },
  nein(c, z, t) {
    note(c, z, t, { f: 280, nach: 150, dauer: 0.12, laut: 0.18, art: 'triangle' });
    note(c, z, t, { f: 210, nach: 110, t: 0.13, dauer: 0.16, laut: 0.18, art: 'triangle' });
  },
  alarm: (c, z, t) => [0, 0.2, 0.4, 0.6, 0.8].forEach((ab, i) => note(c, z, t, { t: ab, f: i % 2 ? 660 : 880, dauer: 0.18, laut: 0.2, art: 'square', tief: 2400 })),
  musik: {
    takt: 4,
    akkorde: [[24, 28, 31], [33, 36, 40], [29, 33, 36], [31, 35, 38]],
    flaeche: (c, z, t, f, dauer) => note(c, z, t, { f, dauer, laut: 0.04, art: 'triangle', an: 0.4 }),
    dazu(c, z, t, akkord, zufall) {
      for (let i = 0; i < 8; i++) {
        const ab = t + i / 2;
        if (i % 2 === 0) note(c, z, ab, { f: hz(spiel.grund, akkord[i % 4 ? 2 : 0] - 12), dauer: 0.28, laut: 0.14, art: 'triangle' });
        else stoss(c, z, ab, { f: 6000, dauer: 0.04, laut: 0.03 });
        if (zufall() < 0.55) spiel.ton(c, z, ab, { f: stufenTon(spiel, 15 + Math.floor(zufall() * 8)), dauer: 0.4, laut: 0.07 });
      }
    },
  },
  werk: { art: 'triangle', f: 98, tief: 400, laut: 0.5, schlag: [1900, 2500, 1900, 3200], schlagDauer: 0.02 },
};

// ---------- Natur: Holz, Flöte, Wind und Vögel ----------
/** dumpfer Schlag auf Holz */
const holz = (c: C, z: Z, t: number, f: number, laut: number, ab = 0) => {
  note(c, z, t, { t: ab, f, nach: f * 0.7, dauer: 0.09, laut });
  note(c, z, t, { t: ab, f: f * 2.4, dauer: 0.035, laut: laut * 0.5 });
  stoss(c, z, t, { t: ab, f: f * 5, dauer: 0.03, laut: laut * 0.6, q: 3 });
};
const vogel = (c: C, z: Z, t: number, f: number) => [0, 0.13, 0.22].forEach((ab, i) => note(c, z, t, { t: ab, f: f * (1 + i * 0.08), nach: f * 1.35, dauer: 0.08, laut: 0.03 }));
const natur: KlangSet = {
  grund: 73.42, leiter: [0, 2, 5, 7, 9],
  ton(c, z, ab, { f, t = 0, dauer, laut }) {
    note(c, z, ab, { f, t, dauer: dauer * 1.3, laut, an: 0.05 });
    note(c, z, ab, { f, t, dauer: dauer * 1.3, laut: laut * 0.35, an: 0.09, verstimmt: 9, art: 'triangle' });
    stoss(c, z, ab, { f: f * 2, t, dauer: 0.12, laut: laut * 0.12, q: 8, an: 0.04 });
  },
  klick: (c, z, t) => holz(c, z, t, 520, 0.12),
  bauen: (c, z, t) => { holz(c, z, t, 190, 0.4); holz(c, z, t, 260, 0.16, 0.07); },
  posten(c, z, t) {
    [0, 0.16, 0.32].forEach((ab, i) => holz(c, z, t, 110 + i * 20, 0.4, ab)); // Trommel
    natur.ton(c, z, t, { f: stufenTon(natur, 10), t: 0.45, dauer: 0.7, laut: 0.18 });
  },
  abriss(c, z, t) {
    stoss(c, z, t, { f: 900, nach: 250, dauer: 0.22, laut: 0.3, q: 0.7 }); // Rascheln
    holz(c, z, t, 140, 0.2, 0.05);
  },
  drehen: (c, z, t) => { holz(c, z, t, 390, 0.14); holz(c, z, t, 470, 0.14, 0.06); },
  nein: (c, z, t) => { holz(c, z, t, 100, 0.3); holz(c, z, t, 85, 0.3, 0.12); },
  // Hornruf
  alarm: (c, z, t) => [0, 0.5].forEach((ab) => {
    note(c, z, t, { t: ab, f: stufenTon(natur, 8), dauer: 0.22, laut: 0.22, art: 'sawtooth', tief: 900, an: 0.04 });
    note(c, z, t, { t: ab + 0.2, f: stufenTon(natur, 10), dauer: 0.28, laut: 0.22, art: 'sawtooth', tief: 900, an: 0.04 });
  }),
  musik: {
    takt: 7,
    akkorde: [[24, 31, 33], [29, 33, 36], [26, 33, 38], [31, 36, 38]],
    flaeche: (c, z, t, f, dauer) => note(c, z, t, { f, dauer, laut: 0.06, an: 2.5 }),
    dazu(c, z, t, _, zufall) {
      stoss(c, z, t, { f: 300 + zufall() * 200, nach: 500 + zufall() * 300, dauer: 8, laut: 0.05, q: 0.8, an: 3 }); // Wind
      for (let i = 0; i < 4; i++) if (zufall() < 0.45) natur.ton(c, z, t, { f: stufenTon(natur, 15 + Math.floor(zufall() * 6)), t: i * 1.7, dauer: 1.3, laut: 0.06 });
      if (zufall() < 0.6) vogel(c, z, t + zufall() * 5, 2200 + zufall() * 1200);
    },
  },
  werk: { art: 'sine', f: 82, tief: 300, laut: 0.45, schlag: [520, 640, 430], schlagDauer: 0.05 },
};

// ---------- Hightech: Synthesizer, Moll, Echo und Funksignale ----------
const hightech: KlangSet = {
  grund: 69.3, leiter: [0, 3, 5, 7, 10],
  ton(c, z, ab, { f, t = 0, dauer, laut }) {
    // drei leiser werdende Echos
    [0, 0.16, 0.32].forEach((echo, i) => note(c, z, ab, { f, t: t + echo, dauer, laut: laut * [0.8, 0.3, 0.12][i], art: 'square', tief: 3200 - i * 900 }));
  },
  klick: (c, z, t) => note(c, z, t, { f: 1900, dauer: 0.03, laut: 0.08, art: 'square' }),
  bauen(c, z, t) {
    note(c, z, t, { f: 320, nach: 1400, dauer: 0.1, laut: 0.16, art: 'sawtooth', tief: 2600 }); // Materialisieren
    note(c, z, t, { f: 90, dauer: 0.12, laut: 0.3 });
  },
  posten(c, z, t) {
    note(c, z, t, { f: 80, nach: 640, dauer: 0.5, laut: 0.22, art: 'sawtooth', tief: 1800, an: 0.2 });
    note(c, z, t, { t: 0.45, f: 120, nach: 45, dauer: 0.4, laut: 0.4 });
  },
  abriss(c, z, t) {
    note(c, z, t, { f: 1600, nach: 70, dauer: 0.22, laut: 0.15, art: 'sawtooth' });
    stoss(c, z, t, { f: 5000, nach: 800, dauer: 0.2, laut: 0.14, q: 3 });
  },
  drehen: (c, z, t) => [1200, 1600].forEach((f, i) => note(c, z, t, { t: i * 0.04, f, dauer: 0.035, laut: 0.12, art: 'square' })),
  nein: (c, z, t) => [0, 0.09].forEach((ab) => note(c, z, t, { t: ab, f: 130, dauer: 0.07, laut: 0.18, art: 'sawtooth', tief: 1200 })),
  alarm: (c, z, t) => [0, 0.32, 0.64].forEach((ab) => note(c, z, t, { t: ab, f: 420, nach: 1250, dauer: 0.26, laut: 0.18, art: 'sawtooth', tief: 3000 })),
  musik: {
    takt: 6,
    akkorde: [[24, 31, 34], [20, 27, 31], [27, 34, 38], [22, 29, 32]],
    flaeche(c, z, t, f, dauer) {
      for (const verstimmt of [-9, 9]) note(c, z, t, { f, dauer, laut: 0.035, art: 'sawtooth', tief: 700, an: 2, verstimmt });
    },
    dazu(c, z, t, akkord, zufall) {
      note(c, z, t, { f: hz(hightech.grund, akkord[0] - 12), dauer: 6, laut: 0.14, an: 1 });
      for (let i = 0; i < 16; i++) // Arpeggio
        if (i % 4 !== 3) note(c, z, t + i * 0.375, { f: hz(hightech.grund, akkord[i % 3] + 12), dauer: 0.22, laut: 0.035, art: 'square', tief: 900 + i * 120 });
      if (zufall() < 0.5) note(c, z, t + zufall() * 5, { f: 1800 + zufall() * 1400, nach: 900, dauer: 0.6, laut: 0.02 }); // Funksignal
    },
  },
  werk: { art: 'square', f: 110, tief: 260, laut: 0.3, schlag: [5200, 7000], schlagDauer: 0.015 },
};

// ---------- Technik: Amboss, Messing, Dampf und Zahnräder ----------
/** angeschlagenes Metall: unharmonische Obertöne */
const metall = (c: C, z: Z, t: number, f: number, laut: number, dauer: number, ab = 0) =>
  [1, 2.76, 5.4].forEach((m, i) => note(c, z, t, { t: ab, f: f * m, dauer: dauer / (i + 1), laut: laut / (i * 1.5 + 1) }));
const dampf = (c: C, z: Z, t: number, dauer: number, laut: number, ab = 0) => stoss(c, z, t, { t: ab, f: 5000, nach: 2200, dauer, laut, q: 0.8, an: dauer * 0.15 });
const technik: KlangSet = {
  grund: 61.74, leiter: [0, 2, 3, 7, 9],
  ton(c, z, ab, { f, t = 0, dauer, laut }) {
    // Blech: gedämpfter Sägezahn mit leisem Glockenoberton
    note(c, z, ab, { f, t, dauer, laut: laut * 0.9, art: 'sawtooth', tief: f * 4, an: 0.03 });
    note(c, z, ab, { f: f * 2.76, t, dauer: dauer * 0.35, laut: laut * 0.25 });
  },
  klick: (c, z, t) => metall(c, z, t, 900, 0.09, 0.06),
  bauen(c, z, t) {
    metall(c, z, t, 310, 0.24, 0.25); // Amboss
    stoss(c, z, t, { f: 1200, dauer: 0.04, laut: 0.3 });
    note(c, z, t, { f: 110, nach: 60, dauer: 0.1, laut: 0.3 });
  },
  posten(c, z, t) {
    dampf(c, z, t, 0.6, 0.22);
    [0.1, 0.34].forEach((ab) => metall(c, z, t, 150, 0.32, 0.6, ab));
  },
  abriss(c, z, t) {
    [0, 0.05, 0.11].forEach((ab, i) => metall(c, z, t, 420 - i * 90, 0.14, 0.12, ab)); // Scheppern
    stoss(c, z, t, { f: 1800, nach: 500, dauer: 0.2, laut: 0.24 });
  },
  drehen: (c, z, t) => [0, 0.035, 0.07].forEach((ab) => { stoss(c, z, t, { t: ab, f: 2200, dauer: 0.018, laut: 0.6, q: 4 }); metall(c, z, t, 1300, 0.07, 0.03, ab); }), // Ratsche
  nein(c, z, t) {
    note(c, z, t, { f: 72, dauer: 0.25, laut: 0.24, art: 'square', tief: 700 });
    metall(c, z, t, 130, 0.16, 0.2);
  },
  // Dampfpfeife
  alarm: (c, z, t) => [0, 0.5].forEach((ab) => {
    for (const f of [587, 740]) note(c, z, t, { t: ab, f: f * 0.9, nach: f, dauer: 0.4, laut: 0.12, art: 'triangle', an: 0.08 });
    dampf(c, z, t, 0.4, 0.1, ab);
  }),
  musik: {
    takt: 4.8,
    akkorde: [[24, 27, 31], [29, 33, 36], [27, 31, 34], [26, 31, 33]],
    flaeche: (c, z, t, f, dauer) => note(c, z, t, { f, dauer, laut: 0.04, art: 'sawtooth', tief: 500, an: 0.8 }),
    dazu(c, z, t, akkord, zufall) {
      for (let i = 0; i < 8; i++) { // Uhrwerk
        const ab = t + i * 0.6;
        stoss(c, z, ab, { f: i % 2 ? 3400 : 2400, dauer: 0.025, laut: 0.05, q: 6 });
        if (i % 4 === 0) note(c, z, ab, { f: hz(technik.grund, akkord[0] - 12), nach: hz(technik.grund, akkord[0] - 13), dauer: 0.5, laut: 0.18, art: 'triangle' });
        if (zufall() < 0.3) technik.ton(c, z, ab, { f: stufenTon(technik, 12 + Math.floor(zufall() * 7)), dauer: 0.55, laut: 0.06 });
      }
      if (zufall() < 0.4) dampf(c, z, t, 1.2, 0.04, zufall() * 3);
    },
  },
  werk: { art: 'sawtooth', f: 55, tief: 200, laut: 0.6, schlag: [700, 1800, 700, 900], schlagDauer: 0.06 },
};

export const KLANGSETS: Record<DesignId, KlangSet> = { spiel, natur, hightech, technik, simpel: SIMPEL_KLANG };
