// Missionen: befristete Wettrennen um Formen außerhalb der Stufenfolge (Henning, 25.12.2026). Fünf nacheinander,
// auf der niedrigsten erforschten Stufe, für alle Seiten dieselben. Wer im Team zuerst genug davon an den Vortex liefert, ist eine Zeit lang
// schneller.
import { MISSION } from '../config';
import { abStufe, planDerStufe } from './bauplan';
import { canon, parse } from './formen';
import { rng } from './rng';
import { FOLGEN, malt, Satz, Schritt, stufenWaren } from './satz';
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
/** Schritte, die eine Form ohne Vorstufe ergeben, mit beiden Grundformen */
const EINFACH: Schritt[] = (['halb', 'viertel', 'anstrich'] as const).flatMap((bau) => ([0, 1] as const).map((form) => ({ bau, form })));

/**
 * Je Stufe die Formen, die aus der Vorstufe der Partie mit einem anderen Schritt entsteht: so baut man sie mit
 * denselben Geräten wie die Stufe selbst, und keine verlangt eines, das dort noch nicht frei ist (Henning).
 */
export function zieheMissionen(seed: number, satz: Satz): Mission[][] {
  const zufall = rng(seed ^ 0x3155);
  const ab = abStufe(satz);
  const stufen = stufenWaren(satz).map(canon);
  const alle = FOLGEN.flatMap((f) => f);
  return satz.schritte.map((eigener, i) => {
    const wahl: Mission[] = [];
    // erst Schritte, wie sie auf dieser Stufe vorkommen; geht dort keiner, jeder, der sich auf die Vorstufe setzen lässt.
    // Ganz am Anfang (noch kein Stapler) bleibt nur eine einfache Form neben der Stufenfolge
    for (const liste of [i ? FOLGEN.filter((f) => satz.schritte.slice(0, i).every((q, k) => gleich(q, f[k]))).map((f) => f[i]) : EINFACH, alle, EINFACH]) {
      const gesehen = new Set<string>();
      for (const w of liste) {
        const name = `${w.bau} ${w.form ?? ''}`;
        // ab Stufe 2 baut die Mission auf der Vorstufe auf
        if (gesehen.has(name) || gleich(w, eigener) || (i && liste !== EINFACH && EINFACH.some((e) => e.bau === w.bau))) continue;
        if (i > 2 && !malt(w)) continue; // ab Stufe 4 gehört die Mischfarbe dazu
        gesehen.add(name);
        const neu = { ...satz, schritte: [...satz.schritte.slice(0, i), w] };
        const ware = stufenWaren(neu)[i];
        if (!ware || ROH.includes(ware) || stufen.includes(canon(ware))) continue;
        if (planDerStufe(neu, i + 1).teile.some((t) => (ab[t.art] ?? 1) > i + 1)) continue;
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

export const missionZiel = (stufe: number) => MISSION.stueck[stufe - 1];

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
  const stufe = missionStufe(s), liste = s.missionen[stufe - 1];
  const m = liste[s.gestartet.filter((q) => q.stufe === stufe).length % liste.length];
  s.gestartet.push(m);
  s.auftrag = { nr, stufe, ware: m.ware, bis: s.tick + MISSION.laufzeit, stand: [0, 0, 0, 0] };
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
    s.boost[team] = s.tick + MISSION.dauer;
    s.wartetBis = s.boost[team] + MISSION.pause;
    s.auftrag = null;
  }
  return true;
}
