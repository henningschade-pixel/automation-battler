// Mitschrift für die Auswertung: Forschungspunkte, Druck und Gebiet über die Zeit, gewonnene Missionen.
// Liest die Simulation nur; nichts davon wirkt auf das Spiel zurück.
import { FORSCHUNG, Forschung, MAX_SPIELER, TICKS_PRO_SEKUNDE } from './config';
import { druckVon } from './sim/gebiet';
import type { Sim } from './sim/sim';

export const PROBE = 10 * TICKS_PRO_SEKUNDE; // Abstand der Punkte im Verlauf

/** ein Zeitpunkt, alle Werte je Team 0..3 */
export interface Messpunkt {
  tick: number;
  punkte: number[]; // bisher verdiente Forschungspunkte
  druck: number[]; // Druck aller Frontposten, Mittel seit dem vorigen Punkt
  zonen: number[];
}

export interface Erfolg { nr: number; team: number; tick: number; ware: number }

/** alles, was Spieler p je verdient hat: was noch da ist und was in der Forschung steckt */
export function verdient(s: Sim, p: number): number {
  const { punkte, forschung } = s.seiten[p];
  return (Object.keys(forschung) as Forschung[]).reduce((n, was) => FORSCHUNG[was].slice(0, forschung[was]).reduce((m, k) => m + k, n), punkte);
}

const jeTeam = () => new Array<number>(MAX_SPIELER).fill(0);

export class Mitschrift {
  punkte: Messpunkt[] = [];
  missionen: Erfolg[] = [];
  private druck = jeTeam();
  private proben = 0;

  /** nach jedem Tick der Simulation aufrufen */
  merke(s: Sim) {
    s.gewonnen.forEach((team, nr) => {
      if (team >= 0 && !this.missionen.some((m) => m.nr === nr)) this.missionen.push({ nr, team, tick: s.tick, ware: s.gestartet[nr].ware });
    });
    const ende = s.sieger >= 0;
    if (this.punkte.length && this.punkte[this.punkte.length - 1].tick === s.tick) return;
    // einmal je Sekunde: der Druck schwankt mit dem Nachschub, ein Einzelwert alle 10 s wäre Zufall
    if (ende || s.tick % TICKS_PRO_SEKUNDE === 0) {
      for (const b of s.bauten.values()) if (b.art === 'posten') this.druck[s.teams[b.p]] += druckVon(s, b)[0] / 10;
      this.proben++;
    }
    if (!ende && s.tick % PROBE !== 0) return;
    const punkte = jeTeam();
    s.teams.forEach((t, p) => { punkte[t] += verdient(s, p); });
    this.punkte.push({ tick: s.tick, punkte, druck: this.druck.map((d) => d / Math.max(1, this.proben)), zonen: s.gebiet.anteile() });
    this.druck = jeTeam();
    this.proben = 0;
  }
}
