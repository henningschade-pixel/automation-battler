import type { Sieg } from '../config';
// Gleichlauf (Lockstep): beide Rechner rechnen dieselbe Partie und tauschen nur Befehle aus. Der Gastgeber gibt den
// Takt vor und sagt, in welchem Tick welcher Befehl ausgeführt wird. Ohne Netz, damit testbar.
import { FORSCHUNG, GEBAEUDE, KI_PROFILE, Profil, TICKS_PRO_SEKUNDE } from '../config';
import type { Landkarte } from '../sim/landkarte';
import { KI } from '../sim/ki';
import { Befehl, Sim } from '../sim/sim';
import type { RatenOption } from '../sim/werte';
import { Aufstellung, ZU_ZWEIT } from './lobby';

/** ki: ab hier spielt die KI für einen Mitspieler weiter. Kommt nur vom Gastgeber, nie von einem Gast */
export type Zug = Befehl | { t: 'ki'; p: number; profil: Profil };
export type Eintrag = [tick: number, zug: Zug];
export interface Rahmen {
  from: number; // ab diesem Tick ist der Rahmen vollständig
  upTo: number; // so weit darf der Gast rechnen
  cmds: Eintrag[];
  summen: [tick: number, summe: number][];
  tempo: number;
}

const PRUEFEN = 5 * TICKS_PRO_SEKUNDE;
const ganz = (...w: unknown[]) => w.every((n) => Number.isInteger(n));

/** Befehle aus dem Netz sind fremde Daten */
export function pruefeBefehl(c: unknown): c is Befehl {
  const b = c as Record<string, unknown> | null;
  if (!b) return false;
  if (b.t === 'place') return typeof b.art === 'string' && Object.hasOwn(GEBAEUDE, b.art) && !['vortex', 'untergrund'].includes(b.art) && ganz(b.x, b.y, b.dir) && (b.filter === undefined || Number.isSafeInteger(b.filter)) && (b.weiche === undefined || Array.isArray(b.weiche));
  if (b.t === 'dig') return ganz(b.x0, b.y0, b.x1, b.y1, b.dir) && (b.einDir === undefined || ganz(b.einDir));
  if (b.t === 'remove' || b.t === 'leeren') return ganz(b.x, b.y);
  if (b.t === 'sperre') return ganz(b.x0, b.y0, b.x1, b.y1) && typeof b.an === 'boolean';
  return b.t === 'research' && typeof b.was === 'string' && Object.hasOwn(FORSCHUNG, b.was);
}

/** Die Partie mit ihren KI-Plätzen: bei allen Rechnern dieselbe */
class Partie {
  sim: Sim;
  private kis: KI[];
  constructor(seed: number, sieg?: Sieg, karte?: Landkarte, wer: Aufstellung = ZU_ZWEIT, raten?: RatenOption) {
    this.sim = new Sim(seed, { wechselnd: true, sieg, karte, teams: wer.teams, raten });
    this.kis = wer.ki.flatMap((profil, p) => (profil && Object.hasOwn(KI_PROFILE, profil) ? [new KI(p, profil)] : []));
  }
  fuehre(zug: Zug) {
    if (zug.t !== 'ki') this.sim.befehle.push(zug);
    else if (!this.kis.some((k) => k.p === zug.p)) this.kis.push(new KI(zug.p, zug.profil));
  }
  rechne() {
    for (const k of this.kis) k.schritt(this.sim);
    this.sim.schritt();
  }
}

export class Gastgeber {
  sim: Sim;
  log: Eintrag[] = [];
  private partie: Partie;
  private wartend: Zug[] = [];
  private gesendet: number;
  private neu: Eintrag[] = [];
  private summen: [number, number][] = [];

  /** log und upTo: eine gespeicherte Partie nachrechnen */
  constructor(readonly seed: number, log: Eintrag[] = [], upTo = 0, nach: (s: Sim) => void = () => {}, sieg?: Sieg, karte?: Landkarte, wer?: Aufstellung, raten?: RatenOption) {
    this.partie = new Partie(seed, sieg, karte, wer, raten);
    this.sim = this.partie.sim;
    let i = 0;
    while (this.sim.tick < upTo && this.sim.sieger < 0) {
      for (; i < log.length && log[i][0] <= this.sim.tick; i++) this.partie.fuehre(log[i][1]);
      this.partie.rechne();
      nach(this.sim);
    }
    this.log = log.slice(0, i);
    this.gesendet = this.sim.tick;
  }

  /** p und wer bestimmt der Gastgeber, nie der Absender */
  befehl(c: unknown, p: number, wer = 0) {
    if (pruefeBefehl(c) && this.sim.sieger < 0) this.wartend.push({ ...c, p, wer });
  }

  /** wer die Fabrik verlässt, gibt seine Sperren frei */
  gibFrei(p: number, wer: number) {
    if (this.sim.lebt[p]) this.wartend.push({ t: 'sperre', p, wer, x0: 0, y0: 0, x1: 9999, y1: 9999, an: false });
  }

  /** ein Mitspieler ist weg: die KI übernimmt seinen Platz */
  uebernahme(p: number, profil: Profil = 'normal') {
    if (this.sim.lebt[p]) this.wartend.push({ t: 'ki', p, profil });
  }

  schritt() {
    if (this.sim.sieger >= 0) return;
    for (const c of this.wartend) {
      const e: Eintrag = [this.sim.tick, c];
      this.log.push(e);
      this.neu.push(e);
      this.partie.fuehre(c);
    }
    this.wartend = [];
    this.partie.rechne();
    if (this.sim.tick % PRUEFEN === 0) this.summen.push([this.sim.tick, this.sim.pruefsumme()]);
  }

  /** was seit dem letzten Rahmen geschehen ist */
  rahmen(tempo: number): Rahmen {
    const r: Rahmen = { from: this.gesendet, upTo: this.sim.tick, cmds: this.neu, summen: this.summen, tempo };
    this.gesendet = this.sim.tick;
    this.neu = [];
    this.summen = [];
    return r;
  }

  /** Nachlieferung, wenn beim Gast etwas fehlt */
  ab(from: number, tempo: number): Rahmen {
    return { from, upTo: this.sim.tick, cmds: this.log.filter((e) => e[0] >= from), summen: [], tempo };
  }
}

export class Gast {
  sim: Sim;
  upTo = 0;
  /** Tick der ersten Abweichung, -1 solange alles gleich ist */
  abweichung = -1;
  private partie: Partie;
  private plan = new Map<number, Zug[]>();
  private soll = new Map<number, number>();
  private ist = new Map<number, number>();

  constructor(seed: number, log: Eintrag[] = [], upTo = 0, sieg?: Sieg, karte?: Landkarte, wer?: Aufstellung, raten?: RatenOption) {
    this.partie = new Partie(seed, sieg, karte, wer, raten);
    this.sim = this.partie.sim;
    this.nimm({ from: 0, upTo, cmds: log, summen: [], tempo: 1 });
  }

  /** false: dazwischen fehlt etwas, ab upTo neu anfordern */
  nimm(r: Rahmen): boolean {
    if (r.from > this.upTo) return false;
    for (const [t, c] of r.cmds) {
      if (t < this.upTo) continue; // schon bekannt
      const liste = this.plan.get(t);
      if (liste) liste.push(c);
      else this.plan.set(t, [c]);
    }
    this.upTo = Math.max(this.upTo, r.upTo);
    for (const [t, summe] of r.summen) {
      this.soll.set(t, summe);
      this.vergleiche(t);
    }
    return true;
  }

  kann() {
    return this.sim.tick < this.upTo && this.sim.sieger < 0;
  }

  schritt() {
    for (const c of this.plan.get(this.sim.tick) ?? []) this.partie.fuehre(c);
    this.plan.delete(this.sim.tick);
    this.partie.rechne();
    if (this.sim.tick % PRUEFEN === 0) {
      this.ist.set(this.sim.tick, this.sim.pruefsumme());
      this.vergleiche(this.sim.tick);
    }
  }

  private vergleiche(t: number) {
    const a = this.soll.get(t), b = this.ist.get(t);
    if (a === undefined || b === undefined) return;
    this.soll.delete(t);
    this.ist.delete(t);
    if (a !== b && this.abweichung < 0) this.abweichung = t;
  }
}
