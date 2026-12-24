// Das Klangset zu "Simpel": der erste Entwurf, Ton für Ton (D-Moll-Pentatonik, leise und sachlich).
import { note, stoss } from './bausteine';
import type { KlangSet } from './klangsets';

/** Halbtöne über dem tiefen D in Hertz */
const hz = (halbton: number) => 73.42 * 2 ** (halbton / 12);
const MELODIE = [36, 39, 41, 43, 46, 48];
type C = BaseAudioContext;
/** Rauschen, dessen Höhe von f nach `nach` gleitet */
const zisch = (c: C, z: AudioNode, t: number, f: number, dauer: number, laut: number, nach = f) => stoss(c, z, t, { f, dauer, laut, nach });

export const SIMPEL_KLANG: KlangSet = {
  grund: 73.42, leiter: [0, 3, 5, 7, 10],
  ton: (c, z, ab, { f, t, dauer, laut }) => note(c, z, ab, { f, t, dauer, laut }),
  klick: (c, z, t) => note(c, z, t, { f: hz(36), dauer: 0.05, laut: 0.12, art: 'triangle' }),
  bauen(c, z, t) {
    zisch(c, z, t, 1800, 0.05, 0.25);
    note(c, z, t, { f: 190, nach: 90, dauer: 0.11, laut: 0.35, art: 'triangle' });
  },
  posten(c, z, t) {
    zisch(c, z, t, 500, 0.25, 0.35, 150);
    note(c, z, t, { f: hz(12), nach: hz(0), dauer: 0.35, laut: 0.4, art: 'triangle' });
    note(c, z, t, { t: 0.12, f: hz(31), dauer: 0.45, laut: 0.14 });
  },
  abriss(c, z, t) {
    zisch(c, z, t, 2400, 0.16, 0.3, 300);
    note(c, z, t, { f: 240, nach: 60, dauer: 0.14, laut: 0.18, art: 'sawtooth' });
  },
  drehen(c, z, t) {
    zisch(c, z, t, 3200, 0.03, 0.2);
    note(c, z, t, { t: 0.035, f: hz(43), dauer: 0.045, laut: 0.1, art: 'triangle' });
  },
  nein(c, z, t) {
    note(c, z, t, { f: 150, dauer: 0.09, laut: 0.14, art: 'square' });
    note(c, z, t, { t: 0.1, f: 112, dauer: 0.13, laut: 0.14, art: 'square' });
  },
  alarm: (c, z, t) => [0, 0.36, 0.72].forEach((ab) => {
    note(c, z, t, { t: ab, f: hz(31), nach: hz(37), dauer: 0.2, laut: 0.16, art: 'sawtooth' });
    note(c, z, t, { t: ab, f: hz(19), dauer: 0.24, laut: 0.2, art: 'square' });
  }),
  eigen: {
    // je höher die Stufe, desto höher der Glockenschlag
    lieferung: (c, z, t, stufe) => {
      const f = hz([36, 39, 41, 43, 46][stufe - 1] ?? 36);
      note(c, z, t, { f, dauer: 0.4, laut: 0.1 });
      note(c, z, t, { f: f * 2.76, dauer: 0.14, laut: 0.03 });
    },
    forschung: (c, z, t) => [36, 43, 48].forEach((h, i) => note(c, z, t, { t: i * 0.08, f: hz(h), dauer: 0.35, laut: 0.16, art: 'triangle' })),
    stufe: (c, z, t) => {
      [24, 31, 36, 39, 43].forEach((h, i) => note(c, z, t, { t: i * 0.09, f: hz(h), dauer: 0.7, laut: 0.16, art: 'triangle' }));
      zisch(c, z, t, 800, 0.6, 0.08, 6000);
    },
    gewinn: (c, z, t) => {
      note(c, z, t, { f: hz(24), dauer: 0.5, laut: 0.14, an: 0.06 });
      note(c, z, t, { t: 0.12, f: hz(31), dauer: 0.6, laut: 0.14, an: 0.06 });
    },
    verlust: (c, z, t) => {
      note(c, z, t, { f: hz(19), dauer: 0.45, laut: 0.18, art: 'triangle', an: 0.03 });
      note(c, z, t, { t: 0.18, f: hz(13), dauer: 0.7, laut: 0.18, art: 'triangle', an: 0.03 });
    },
    warnung: (c, z, t) => [0, 0.14].forEach((ab) => note(c, z, t, { t: ab, f: hz(34), dauer: 0.1, laut: 0.12, art: 'triangle' })),
    sieg: (c, z, t) => {
      [24, 28, 31, 36].forEach((h, i) => note(c, z, t, { t: i * 0.16, f: hz(h), dauer: 0.5, laut: 0.2, art: 'triangle' }));
      [24, 31, 36, 40].forEach((h) => note(c, z, t, { t: 0.66, f: hz(h), dauer: 1.8, laut: 0.12, art: 'triangle', an: 0.03 }));
    },
    niederlage: (c, z, t) => {
      [31, 27, 24].forEach((h, i) => note(c, z, t, { t: i * 0.3, f: hz(h), dauer: 0.6, laut: 0.18, art: 'triangle', an: 0.03 }));
      [7, 12, 15].forEach((h) => note(c, z, t, { t: 0.9, f: hz(h), dauer: 2, laut: 0.16, art: 'triangle', an: 0.08 }));
    },
  },
  musik: {
    takt: 6,
    // Dm, B, F, C: je Akkord ein weicher Klang und darüber einzelne Töne
    akkorde: [[0, 15, 19, 24], [8, 12, 15, 24], [3, 12, 19, 22], [10, 17, 22, 26]],
    flaeche: (c, z, t, f, dauer) => note(c, z, t, { f, dauer, laut: 0.07, art: f < hz(12) - 0.01 ? 'sine' : 'triangle', an: 2 }),
    dazu(c, z, t, _, zufall) {
      for (let i = 0; i < 8; i++)
        if (zufall() < 0.3) note(c, z, t + (i * 6) / 8, { f: hz(MELODIE[Math.floor(zufall() * MELODIE.length)]), dauer: 1.4, laut: 0.05, an: 0.02 });
    },
  },
  werk: { art: 'sawtooth', f: 73.42, tief: 220, laut: 0.5, schlag: [1500, 2600], schlagDauer: 0.035 },
};
