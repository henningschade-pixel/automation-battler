// Missionen: befristete Wettrennen um Formen außerhalb der Stufenfolge (Henning, 25.12.2026). Fünf nacheinander,
// auf der niedrigsten erforschten Stufe, für alle Seiten dieselben. Wer im Team zuerst genug davon an den Vortex liefert, ist eine Zeit lang
// schneller.
import { AB_STUFE, MISSION } from '../config';
import { planDerStufe } from './bauplan';
import { canon, parse } from './formen';
import { rng } from './rng';
import { FOLGEN, malt, Satz, Schritt, Stueck, stufenWaren } from './satz';
import type { Sim } from './sim';

export interface Mission {
  stufe: number; // 1..5
  /** wie die Stufe dieser Nummer, nur mit anderem letzten Schritt: daraus folgen Bauschritte und Grundriss */
  satz: Satz;
  ware: number;
}

/** die laufende Mission */
export interface Auftrag {
  nr: number; // 0..4
  stufe: number;
  ware: number;
  bis: number; // Tick, ab dem sie verfallen ist
  stand: number[]; // gelieferte Stück je Team 0..3
}

const ROH = ['CuCuCuCu', 'RuRuRuRu', 'SuSuSuSu'].map(parse);
const gleich = (a: Schritt, b: Schritt) => a.bau === b.bau && a.form === b.form;
/** alle Schritte, die eine Mission nehmen kann, auch solche, die auf dieser Stufe sonst nicht vorkommen */
const ALLE: Schritt[] = [
  ...FOLGEN.flat(),
  ...([0, 1] as const).flatMap((form) => (['ost', 'west', 'sued', 'ganz'] as Stueck[]).flatMap((t): Schritt[] => [{ bau: t, form }, { bau: `${t}Farbig`, form }])),
];

/**
 * Je Stufe die Formen, die aus der Vorstufe der Partie mit einem anderen Schritt entsteht: so baut man sie mit
 * denselben Geräten wie die Stufe selbst, und keine verlangt eines, das dort noch nicht frei ist (Henning).
 */
export function zieheMissionen(seed: number, satz: Satz): Mission[][] {
  const zufall = rng(seed ^ 0x3155);
  const stufen = stufenWaren(satz).map(canon);
  return satz.schritte.map((eigener, i) => {
    const wahl: Mission[] = [];
    // erst Schritte, wie sie auf dieser Stufe vorkommen; geht dort keiner, jeder, der sich auf die Vorstufe setzen lässt
    const hier = FOLGEN.filter((f) => satz.schritte.slice(0, i).every((q, k) => gleich(q, f[k]))).map((f) => f[i]);
    for (const liste of [hier, ALLE]) {
      const gesehen = new Set<string>();
      for (const w of liste) {
        const name = `${w.bau} ${w.form ?? ''}`;
        // ab Stufe 2 baut die Mission auf der Vorstufe auf
        if (gesehen.has(name) || gleich(w, eigener) || (i && w.bau === 'roh')) continue;
        if (i > 3 && !malt(w)) continue; // auf Stufe 5 gehört die Mischfarbe dazu
        gesehen.add(name);
        const neu = { ...satz, schritte: [...satz.schritte.slice(0, i), w] };
        const ware = stufenWaren(neu)[i];
        if (!ware || (i && ROH.includes(ware)) || stufen.includes(canon(ware))) continue;
        if (planDerStufe(neu, i + 1).teile.some((t) => (AB_STUFE[t.art] ?? 1) > i + 1)) continue;
        // Drehungen zählen an Vortex und Front als dieselbe Form
        if (!wahl.some((m) => canon(m.ware) === canon(ware))) wahl.push({ stufe: i + 1, satz: neu, ware });
      }
      if (wahl.length) break;
    }
    // gemischt: Missionen derselben Stufe fragen nacheinander verschiedene Formen
    for (let k = wahl.length - 1; k > 0; k--) {
      const j = Math.floor(zufall() * (k + 1));
      [wahl[k], wahl[j]] = [wahl[j], wahl[k]];
    }
    return wahl;
  });
}

/** Stufe einer Mission: 2 bis 4 (MISSION.stufen) */
export type MissionsStufe = keyof typeof MISSION.stueck;
export const missionZiel = (stufe: number) => MISSION.stueck[stufe as MissionsStufe];
/** so lange läuft der Boost einer Mission dieser Stufe */
export const boostDauer = (stufe: number) => MISSION.dauer[stufe as MissionsStufe];

/** die niedrigste erforschte Stufe; der Übungsgegner forscht nicht und zählt nicht mit */
export function missionStufe(s: Sim): number {
  return Math.min(...s.teams.map((_, p) => p).filter((p) => s.lebt[p] && !(s.uebung && p === 1)).map((p) => s.stufe(p)));
}

/** einmal je Tick: verfallene Missionen schließen, nach der Pause die nächste öffnen */
export function missionSchritt(s: Sim) {
  if (!s.missionen.length) return;
  if (s.auftrag && s.tick >= s.auftrag.bis) {
    s.auftrag = null;
    s.wartetBis = s.tick + MISSION.pause;
  }
  const nr = s.gestartet.length;
  if (s.auftrag || s.tick < s.wartetBis || nr >= MISSION.anzahl) return;
  if (missionStufe(s) < MISSION.stufen.min) return;
  const stufe = Math.min(missionStufe(s), MISSION.stufen.max) as MissionsStufe, liste = s.missionen[stufe - 1];
  const m = liste[s.gestartet.filter((q) => q.stufe === stufe).length % liste.length];
  s.gestartet.push(m);
  s.auftrag = { nr, stufe, ware: m.ware, bis: s.tick + MISSION.laufzeit[stufe], stand: [0, 0, 0, 0] };
}

/**
 * Ist das die Form einer Mission, die schon vorbei ist? Die schluckt der Vortex ohne Punkte: sonst blieben Reste
 * auf einem gemeinsamen Band liegen und verstopften die Lieferung der Zielformen für immer.
 */
export function altlast(s: Sim, ware: number): boolean {
  const c = canon(ware);
  return s.gestartet.some((m, nr) => s.auftrag?.nr !== nr && canon(m.ware) === c);
}

/** Lieferung an den Vortex von Spieler p: false, wenn die Ware zu keiner laufenden Mission gehört */
export function missionLiefern(s: Sim, p: number, ware: number): boolean {
  const a = s.auftrag;
  if (!a || canon(ware) !== canon(a.ware)) return false;
  const team = s.teams[p];
  if (++a.stand[team] >= missionZiel(a.stufe)) {
    s.gewonnen[a.nr] = team;
    s.boost[team] = s.tick + boostDauer(a.stufe);
    s.wartetBis = s.boost[team] + MISSION.pause;
    s.auftrag = null;
  }
  return true;
}
