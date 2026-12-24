// Alle Klänge entstehen hier im Browser aus Schwingungen und Rauschen: keine Tondateien, nichts Fremdes.
import { Klang, KlangName, Sperrzeit, Ton } from './ereignisse';

/** Halbtöne über dem tiefen D in Hertz */
const hz = (halbton: number) => 73.42 * 2 ** (halbton / 12);

interface Note { f: number; t?: number; dauer: number; laut?: number; art?: OscillatorType; nach?: number; an?: number }

/** ein Ton mit weichem Einsatz und Ausklang, wahlweise gleitend */
function note(c: BaseAudioContext, ziel: AudioNode, ab: number, { f, t = 0, dauer, laut = 0.2, art = 'sine', nach, an = 0.005 }: Note) {
  const o = c.createOscillator(), g = c.createGain(), s = ab + t;
  o.type = art;
  o.frequency.setValueAtTime(f, s);
  if (nach) o.frequency.exponentialRampToValueAtTime(nach, s + dauer);
  g.gain.setValueAtTime(0, s);
  g.gain.linearRampToValueAtTime(laut, s + an);
  g.gain.exponentialRampToValueAtTime(0.0001, s + dauer);
  o.connect(g).connect(ziel);
  o.start(s);
  o.stop(s + dauer + 0.02);
}

const rauschen = new WeakMap<BaseAudioContext, AudioBuffer>();
function rauschPuffer(c: BaseAudioContext) {
  let p = rauschen.get(c);
  if (!p) {
    rauschen.set(c, (p = c.createBuffer(1, c.sampleRate, c.sampleRate)));
    const d = p.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return p;
}
/** gefiltertes Rauschen: Aufsetzen, Scharren, Zischen */
function stoss(c: BaseAudioContext, ziel: AudioNode, ab: number, f: number, dauer: number, laut: number, nach = f) {
  const q = c.createBufferSource(), filter = c.createBiquadFilter(), g = c.createGain();
  q.buffer = rauschPuffer(c);
  filter.type = 'bandpass';
  filter.Q.value = 1.4;
  filter.frequency.setValueAtTime(f, ab);
  filter.frequency.exponentialRampToValueAtTime(nach, ab + dauer);
  g.gain.setValueAtTime(laut, ab);
  g.gain.exponentialRampToValueAtTime(0.0001, ab + dauer);
  q.connect(filter).connect(g).connect(ziel);
  q.start(ab);
  q.stop(ab + dauer);
}

/** Die Effekte. Tonvorrat: D-Moll-Pentatonik, passend zur Musik */
export const EFFEKTE: Record<KlangName, (c: BaseAudioContext, z: AudioNode, t: number, stufe: number) => void> = {
  klick: (c, z, t) => note(c, z, t, { f: hz(36), dauer: 0.05, laut: 0.12, art: 'triangle' }),
  bauen: (c, z, t) => {
    stoss(c, z, t, 1800, 0.05, 0.25);
    note(c, z, t, { f: 190, nach: 90, dauer: 0.11, laut: 0.35, art: 'triangle' });
  },
  posten: (c, z, t) => {
    stoss(c, z, t, 500, 0.25, 0.35, 150);
    note(c, z, t, { f: hz(12), nach: hz(0), dauer: 0.35, laut: 0.4, art: 'triangle' });
    note(c, z, t, { t: 0.12, f: hz(31), dauer: 0.45, laut: 0.14 });
  },
  abriss: (c, z, t) => {
    stoss(c, z, t, 2400, 0.16, 0.3, 300);
    note(c, z, t, { f: 240, nach: 60, dauer: 0.14, laut: 0.18, art: 'sawtooth' });
  },
  drehen: (c, z, t) => {
    stoss(c, z, t, 3200, 0.03, 0.2);
    note(c, z, t, { t: 0.035, f: hz(43), dauer: 0.045, laut: 0.1, art: 'triangle' });
  },
  nein: (c, z, t) => {
    note(c, z, t, { f: 150, dauer: 0.09, laut: 0.14, art: 'square' });
    note(c, z, t, { t: 0.1, f: 112, dauer: 0.13, laut: 0.14, art: 'square' });
  },
  // je höher die Stufe, desto höher der Glockenschlag
  lieferung: (c, z, t, stufe) => {
    const f = hz([36, 39, 41, 43, 46][stufe - 1] ?? 36);
    note(c, z, t, { f, dauer: 0.4, laut: 0.1 });
    note(c, z, t, { f: f * 2.76, dauer: 0.14, laut: 0.03 });
  },
  forschung: (c, z, t) => [36, 43, 48].forEach((h, i) => note(c, z, t, { t: i * 0.08, f: hz(h), dauer: 0.35, laut: 0.16, art: 'triangle' })),
  stufe: (c, z, t) => {
    [24, 31, 36, 39, 43].forEach((h, i) => note(c, z, t, { t: i * 0.09, f: hz(h), dauer: 0.7, laut: 0.16, art: 'triangle' }));
    stoss(c, z, t, 800, 0.6, 0.08, 6000);
  },
  gewinn: (c, z, t) => {
    note(c, z, t, { f: hz(24), dauer: 0.5, laut: 0.14, an: 0.06 });
    note(c, z, t, { t: 0.12, f: hz(31), dauer: 0.6, laut: 0.14, an: 0.06 });
  },
  verlust: (c, z, t) => {
    note(c, z, t, { f: hz(19), dauer: 0.45, laut: 0.18, art: 'triangle', an: 0.03 });
    note(c, z, t, { t: 0.18, f: hz(13), dauer: 0.7, laut: 0.18, art: 'triangle', an: 0.03 });
  },
  alarm: (c, z, t) => [0, 0.36, 0.72].forEach((ab) => {
    note(c, z, t, { t: ab, f: hz(31), nach: hz(37), dauer: 0.2, laut: 0.16, art: 'sawtooth' });
    note(c, z, t, { t: ab, f: hz(19), dauer: 0.24, laut: 0.2, art: 'square' });
  }),
  warnung: (c, z, t) => [0, 0.14].forEach((ab) => note(c, z, t, { t: ab, f: hz(34), dauer: 0.1, laut: 0.12, art: 'triangle' })),
  sieg: (c, z, t) => {
    [24, 28, 31, 36].forEach((h, i) => note(c, z, t, { t: i * 0.16, f: hz(h), dauer: 0.5, laut: 0.2, art: 'triangle' }));
    [24, 31, 36, 40].forEach((h) => note(c, z, t, { t: 0.66, f: hz(h), dauer: 1.8, laut: 0.12, art: 'triangle', an: 0.03 }));
  },
  niederlage: (c, z, t) => {
    [31, 27, 24].forEach((h, i) => note(c, z, t, { t: i * 0.3, f: hz(h), dauer: 0.6, laut: 0.18, art: 'triangle', an: 0.03 }));
    [7, 12, 15].forEach((h) => note(c, z, t, { t: 0.9, f: hz(h), dauer: 2, laut: 0.16, art: 'triangle', an: 0.08 }));
  },
};

/** Dm, B, F, C: je Akkord ein weicher Klang und darüber einzelne Töne */
const AKKORDE = [[0, 15, 19, 24], [8, 12, 15, 24], [3, 12, 19, 22], [10, 17, 22, 26]];
const MELODIE = [36, 39, 41, 43, 46, 48];
export const TAKT = 6; // Sekunden je Akkord

/** ein Takt Musik ab der Zeit t */
export function takt(c: BaseAudioContext, ziel: AudioNode, t: number, nr: number, zufall = Math.random) {
  for (const h of AKKORDE[nr % AKKORDE.length]) note(c, ziel, t, { f: hz(h), dauer: TAKT + 1.5, laut: 0.07, art: h < 12 ? 'sine' : 'triangle', an: 2 });
  for (let i = 0; i < 8; i++)
    if (zufall() < 0.3) note(c, ziel, t + (i * TAKT) / 8, { f: hz(MELODIE[Math.floor(zufall() * MELODIE.length)]), dauer: 1.4, laut: 0.05, an: 0.02 });
}

/** Lautstärke der Regler 0..100 als Verstärkung: unten feiner */
const pegel = (p: number, voll: number) => (p / 100) ** 2 * voll;

export class Klaenge {
  private c: AudioContext | null = null;
  private effekte!: GainNode;
  private musik!: GainNode;
  private werk!: GainNode; // Brummen und Klappern der eigenen Fabrik
  private sperre = new Sperrzeit();
  private naechster = 0;
  private nr = 0;
  private maschinen = 0;
  private schlag = 0;

  constructor(private ton: Ton) {}

  /** erst nach einer Eingabe erlaubt der Browser Ton */
  wecke() {
    if (!this.ton.an || document.hidden) return;
    if (!this.c) {
      const c = (this.c = new AudioContext());
      const summe = c.createDynamicsCompressor();
      summe.connect(c.destination);
      [this.effekte, this.musik, this.werk] = [c.createGain(), c.createGain(), c.createGain()];
      for (const g of [this.effekte, this.musik, this.werk]) g.connect(summe);
      this.werk.gain.value = 0;
      for (const f of [hz(0), hz(0) * 1.006]) {
        const o = c.createOscillator(), tief = c.createBiquadFilter(), g = c.createGain();
        o.type = 'sawtooth';
        o.frequency.value = f;
        tief.frequency.value = 220;
        g.gain.value = 0.25;
        o.connect(tief).connect(g).connect(this.werk);
        o.start();
      }
      this.stelle(this.ton);
      setInterval(() => this.plane(), 200);
    }
    if (this.c.state === 'suspended') void this.c.resume();
  }

  /** Tab im Hintergrund: ganz still */
  ruhe() {
    void this.c?.suspend();
  }

  stelle(ton: Ton) {
    this.ton = ton;
    if (!this.c) return;
    this.effekte.gain.value = ton.an ? pegel(ton.effekte, 2.4) : 0;
    this.musik.gain.value = ton.an ? pegel(ton.musik, 4) : 0;
    if (!ton.an) { this.werk.gain.value = 0; void this.c.suspend(); }
    else this.wecke();
  }

  spiele({ name, stufe = 1 }: Klang) {
    const c = this.c;
    if (!c || !this.ton.an || c.state !== 'running' || !this.sperre.frei(name, c.currentTime)) return;
    EFFEKTE[name](c, this.effekte, c.currentTime + 0.01, stufe);
  }

  /** wie viele eigene Maschinen gerade arbeiten, 0 in der Pause */
  fabrik(arbeitend: number) {
    this.maschinen = arbeitend;
    if (!this.c || !this.ton.an) return;
    const dichte = Math.min(1, arbeitend / 40);
    this.werk.gain.setTargetAtTime(arbeitend ? pegel(this.ton.effekte, 0.3) * (0.3 + 0.7 * dichte) : 0, this.c.currentTime, 0.5);
  }

  private plane() {
    const c = this.c!;
    if (c.state !== 'running') return;
    if (this.naechster < c.currentTime + 0.5) {
      this.naechster = Math.max(this.naechster, c.currentTime + 0.1);
      if (this.ton.musik) takt(c, this.musik, this.naechster, this.nr++);
      this.naechster += TAKT;
    }
    // leises Klappern: je mehr Maschinen, desto öfter
    if (this.maschinen && Math.random() < Math.min(0.8, 0.15 + this.maschinen / 60)) {
      const t = c.currentTime + 0.02 + Math.random() * 0.1;
      stoss(c, this.werk, t, this.schlag++ % 2 ? 2600 : 1500, 0.035, 0.5);
    }
  }
}
