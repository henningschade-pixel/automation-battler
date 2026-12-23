import type { Sieg } from '../config';
// Gleichlauf (Lockstep): beide Rechner rechnen dieselbe Partie und tauschen nur Befehle aus. Der Gastgeber gibt den
// Takt vor und sagt, in welchem Tick welcher Befehl ausgeführt wird. Ohne Netz, damit testbar.
import { FORSCHUNG, GEBAEUDE, TICKS_PRO_SEKUNDE } from '../config';
import type { Landkarte } from '../sim/landkarte';
import { Befehl, Sim } from '../sim/sim';

export type Eintrag = [tick: number, befehl: Befehl];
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
  if (b.t === 'place') return typeof b.art === 'string' && Object.hasOwn(GEBAEUDE, b.art) && !['vortex', 'untergrund'].includes(b.art) && ganz(b.x, b.y, b.dir) && (b.filter === undefined || Number.isSafeInteger(b.filter));
  if (b.t === 'dig') return ganz(b.x0, b.y0, b.x1, b.y1, b.dir) && (b.einDir === undefined || ganz(b.einDir));
  if (b.t === 'remove') return ganz(b.x, b.y);
  return b.t === 'research' && typeof b.was === 'string' && Object.hasOwn(FORSCHUNG, b.was);
}

export class Gastgeber {
  sim: Sim;
  log: Eintrag[] = [];
  private wartend: Befehl[] = [];
  private gesendet: number;
  private neu: Eintrag[] = [];
  private summen: [number, number][] = [];

  /** log und upTo: eine gespeicherte Partie nachrechnen */
  constructor(readonly seed: number, log: Eintrag[] = [], upTo = 0, nach: (s: Sim) => void = () => {}, sieg?: Sieg, karte?: Landkarte) {
    this.sim = new Sim(seed, { wechselnd: true, sieg, karte });
    let i = 0;
    while (this.sim.tick < upTo && this.sim.sieger < 0) {
      for (; i < log.length && log[i][0] <= this.sim.tick; i++) this.sim.befehle.push(log[i][1]);
      this.sim.schritt();
      nach(this.sim);
    }
    this.log = log.slice(0, i);
    this.gesendet = this.sim.tick;
  }

  /** p bestimmt der Gastgeber, nie der Absender */
  befehl(c: unknown, p: number) {
    if (pruefeBefehl(c) && this.sim.sieger < 0) this.wartend.push({ ...c, p });
  }

  schritt() {
    if (this.sim.sieger >= 0) return;
    for (const c of this.wartend) {
      const e: Eintrag = [this.sim.tick, c];
      this.log.push(e);
      this.neu.push(e);
      this.sim.befehle.push(c);
    }
    this.wartend = [];
    this.sim.schritt();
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
  private plan = new Map<number, Befehl[]>();
  private soll = new Map<number, number>();
  private ist = new Map<number, number>();

  constructor(seed: number, log: Eintrag[] = [], upTo = 0, sieg?: Sieg, karte?: Landkarte) {
    this.sim = new Sim(seed, { wechselnd: true, sieg, karte });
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
    for (const c of this.plan.get(this.sim.tick) ?? []) this.sim.befehle.push(c);
    this.plan.delete(this.sim.tick);
    this.sim.schritt();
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
