// Die Klänge entstehen im Browser aus Schwingungen und Rauschen; Baugeräusche und Musik sind Aufnahmen (proben.ts).
// Was nach welchem Design klingt, steht in klangsets.ts.
import { stoss } from './bausteine';
import type { DesignId } from './designs/art';
import { Klang, KlangName, Sperrzeit, Ton } from './ereignisse';
import { KlangSet, KLANGSETS, stufenTon } from './klangsets';
import { MUSIK, MUSIK_LAUT, Probe, PROBEN, ProbenName, schleife } from './proben';

/** Die Effekte. Aufbau und Tonfolge sind überall gleich, Instrument, Tonart und Geräusche kommen aus dem Klangset */
type Effekt = (s: KlangSet, c: BaseAudioContext, z: AudioNode, t: number, stufe: number) => void;
/** Töne der Leiter nacheinander (abstand) oder zugleich (0) */
const folge = (s: KlangSet, c: BaseAudioContext, z: AudioNode, t: number, stufen: number[], abstand: number, dauer: number, laut: number, ab = 0) =>
  stufen.forEach((i, n) => s.ton(c, z, t, { f: stufenTon(s, i), t: ab + n * abstand, dauer, laut }));

export const EFFEKTE: Record<KlangName, Effekt> = {
  klick: (s, c, z, t) => s.klick(c, z, t),
  bauen: (s, c, z, t) => s.bauen(c, z, t),
  posten: (s, c, z, t) => s.posten(c, z, t),
  abriss: (s, c, z, t) => s.abriss(c, z, t),
  drehen: (s, c, z, t) => s.drehen(c, z, t),
  nein: (s, c, z, t) => s.nein(c, z, t),
  alarm: (s, c, z, t) => s.alarm(c, z, t),
  // je höher die Stufe, desto höher der Ton
  lieferung: (s, c, z, t, stufe) => folge(s, c, z, t, [14 + stufe], 0, 0.4, 0.1),
  forschung: (s, c, z, t) => folge(s, c, z, t, [15, 18, 20], 0.08, 0.35, 0.16),
  stufe: (s, c, z, t) => folge(s, c, z, t, [10, 13, 15, 17, 20], 0.09, 0.7, 0.16),
  gewinn: (s, c, z, t) => folge(s, c, z, t, [10, 13], 0.12, 0.55, 0.14),
  verlust: (s, c, z, t) => folge(s, c, z, t, [8, 5], 0.18, 0.6, 0.18),
  warnung: (s, c, z, t) => folge(s, c, z, t, [16, 16], 0.14, 0.12, 0.13),
  sieg: (s, c, z, t) => {
    folge(s, c, z, t, [10, 12, 13, 15], 0.16, 0.5, 0.2);
    folge(s, c, z, t, [10, 13, 15, 17], 0, 1.8, 0.1, 0.66);
  },
  niederlage: (s, c, z, t) => {
    folge(s, c, z, t, [13, 11, 10], 0.3, 0.6, 0.18);
    folge(s, c, z, t, [3, 5, 6], 0, 2, 0.14, 0.9);
  },
};

/** ein Effekt im Klang des Sets */
export function spieleEffekt(s: KlangSet, name: KlangName, c: BaseAudioContext, z: AudioNode, t: number, stufe: number) {
  const eigen = s.eigen?.[name];
  if (eigen) eigen(c, z, t, stufe);
  else EFFEKTE[name](s, c, z, t, stufe);
}

/** ein Takt Musik ab der Zeit t */
export function takt(s: KlangSet, c: BaseAudioContext, ziel: AudioNode, t: number, nr: number, zufall = Math.random) {
  const { akkorde, flaeche, dazu, takt: lang } = s.musik, akkord = akkorde[nr % akkorde.length];
  for (const h of akkord) flaeche(c, ziel, t, s.grund * 2 ** (h / 12), lang * 1.25);
  dazu(c, ziel, t, akkord, zufall);
}

/** Lautstärke der Regler 0..100 als Verstärkung: unten feiner */
const pegel = (p: number, voll: number) => (p / 100) ** 2 * voll;

interface Stueck { datei: string; quelle: AudioBufferSourceNode | null; fehlt: boolean }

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
  private set: KlangSet = KLANGSETS.spiel;
  private summe!: AudioNode;
  private design: DesignId = 'spiel';
  private aufnahmen = new Map<string, AudioBuffer | null>(); // null: wird geladen oder fehlt
  private stueck: Stueck | null = null;
  private brummen: { o: OscillatorNode; tief: BiquadFilterNode }[] = [];

  constructor(private ton: Ton) {}

  /** erst nach einer Eingabe erlaubt der Browser Ton */
  wecke() {
    if (!this.ton.an || document.hidden) return;
    if (!this.c) {
      const c = (this.c = new AudioContext());
      const summe = c.createDynamicsCompressor();
      summe.connect(c.destination);
      this.summe = summe;
      [this.effekte, this.musik, this.werk] = [c.createGain(), c.createGain(), c.createGain()];
      for (const g of [this.effekte, this.musik, this.werk]) g.connect(summe);
      this.werk.gain.value = 0;
      this.brummen = [0, 1].map(() => {
        const o = c.createOscillator(), tief = c.createBiquadFilter(), g = c.createGain();
        g.gain.value = 0.25;
        o.connect(tief).connect(g).connect(this.werk);
        o.start();
        return { o, tief };
      });
      this.stimme();
      this.lade();
      this.stelle(this.ton);
      setInterval(() => this.plane(), 200);
    }
    if (this.c.state === 'suspended') void this.c.resume();
  }

  /** anderes Design: alte Musik weich ausblenden, neue sofort beginnen */
  setzeSet(id: DesignId) {
    if (this.set === KLANGSETS[id]) return;
    this.set = KLANGSETS[id];
    this.design = id;
    const c = this.c;
    if (!c) return;
    const alt = this.musik;
    alt.gain.setTargetAtTime(0, c.currentTime, 0.15);
    setTimeout(() => alt.disconnect(), 1500);
    this.musik = c.createGain();
    this.musik.connect(this.summe);
    this.musik.gain.value = this.ton.an ? pegel(this.ton.musik, 4) : 0;
    this.naechster = this.nr = 0;
    this.stimme();
    this.lade();
    this.ladeMusik();
  }

  /** das Musikstück des Designs holen und in Schleife spielen; nur eines liegt entpackt im Speicher */
  private ladeMusik() {
    const datei = MUSIK[this.design];
    if (!this.c || !this.ton.musik || this.stueck?.datei === datei) return;
    this.stueck?.quelle?.stop(this.c.currentTime + 1); // erst nach dem Ausblenden
    const stueck: NonNullable<Stueck> = { datei, quelle: null, fehlt: false };
    this.stueck = stueck;
    fetch(`musik/${datei}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((b) => this.c!.decodeAudioData(b))
      .then((b) => {
        if (this.stueck !== stueck) return; // inzwischen anderes Design
        const quelle = this.c!.createBufferSource(), laut = this.c!.createGain();
        quelle.buffer = b;
        quelle.loop = true;
        [quelle.loopStart, quelle.loopEnd] = schleife(b.getChannelData(0), b.sampleRate);
        laut.gain.value = MUSIK_LAUT;
        quelle.connect(laut).connect(this.musik);
        quelle.start(0, quelle.loopStart);
        stueck.quelle = quelle;
      })
      .catch(() => { stueck.fehlt = true; });
  }

  /** die Aufnahmen des Designs holen, jede nur einmal */
  private lade() {
    for (const { datei } of Object.values(PROBEN[this.design])) {
      if (this.aufnahmen.has(datei)) continue;
      this.aufnahmen.set(datei, null);
      fetch(`klang/${datei}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
        .then((b) => this.c!.decodeAudioData(b))
        .then((b) => this.aufnahmen.set(datei, b))
        .catch(() => { /* dann bleibt der synthetische Klang */ });
    }
  }

  /** Fabrikbrummen nach dem Klangset */
  private stimme() {
    this.brummen.forEach(({ o, tief }, i) => {
      o.type = this.set.werk.art;
      o.frequency.value = this.set.werk.f * (i ? 1.006 : 1);
      tief.frequency.value = this.set.werk.tief;
    });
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
    else { this.wecke(); this.ladeMusik(); }
  }

  spiele({ name, stufe = 1 }: Klang) {
    const c = this.c;
    if (!c || !this.ton.an || c.state !== 'running' || !this.sperre.frei(name, c.currentTime)) return;
    const probe = (PROBEN[this.design] as Partial<Record<string, Probe>>)[name as ProbenName];
    const aufnahme = probe && this.aufnahmen.get(probe.datei);
    if (!aufnahme) return spieleEffekt(this.set, name, c, this.effekte, c.currentTime + 0.01, stufe);
    const quelle = c.createBufferSource(), laut = c.createGain();
    quelle.buffer = aufnahme;
    laut.gain.value = probe.laut;
    quelle.connect(laut).connect(this.effekte);
    quelle.start();
  }

  /** wie viele eigene Maschinen gerade arbeiten, 0 in der Pause */
  fabrik(arbeitend: number) {
    this.maschinen = arbeitend;
    if (!this.c || !this.ton.an) return;
    const dichte = Math.min(1, arbeitend / 40);
    this.werk.gain.setTargetAtTime(arbeitend ? pegel(this.ton.effekte, 0.3) * (0.3 + 0.7 * dichte) * this.set.werk.laut * 2 : 0, this.c.currentTime, 0.5);
  }

  private plane() {
    const c = this.c!;
    if (c.state !== 'running') return;
    if (this.naechster < c.currentTime + 0.5) {
      this.naechster = Math.max(this.naechster, c.currentTime + 0.1);
      if (this.ton.musik && this.stueck?.fehlt) takt(this.set, c, this.musik, this.naechster, this.nr++);
      this.naechster += this.set.musik.takt;
    }
    // leises Klappern: je mehr Maschinen, desto öfter
    if (this.maschinen && Math.random() < Math.min(0.8, 0.15 + this.maschinen / 60)) {
      const t = c.currentTime + 0.02 + Math.random() * 0.1;
      const { schlag, schlagDauer } = this.set.werk;
      stoss(c, this.werk, t, { f: schlag[this.schlag++ % schlag.length], dauer: schlagDauer, laut: 0.5 });
    }
  }
}
