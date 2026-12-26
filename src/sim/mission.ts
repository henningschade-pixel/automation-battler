// Missionen: befristete Wettrennen um Formen außerhalb der Stufenfolge (Henning, 25.12.2026). Fünf nacheinander,
// mit den Geräten der niedrigsten erforschten Stufe, für alle Seiten dieselben. Wer im Team zuerst genug davon an den Vortex liefert, ist eine Zeit lang
// schneller.
import { MISSION } from '../config';
import { rezeptWare } from './bauplan';
import { canon, istForm } from './formen';
import { REZEPTE } from './rezepte';
import { rng } from './rng';
import { Satz, stufenWaren } from './satz';
import type { Sim } from './sim';

export interface Mission {
  stufe: number; // 3..5: welche Geräte sie braucht
  rezept: string; // wie man sie baut, siehe rezepte.ts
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

/**
 * Je Stufe so viele Formen, wie eine Partie Missionen hat, gezogen aus allen mit genau 4 Schritten (Henning,
 * 26.12.2026), keine davon eine Zielform der Partie. Index ist die Stufe minus 1; vor MISSION.stufen.min ist leer.
 */
export function zieheMissionen(seed: number, satz: Satz, vorkommen: readonly number[] = []): Mission[][] {
  const zufall = rng(seed ^ 0x3155);
  // weder Zielform noch Vorkommen: die ließen sich sonst mit dem liefern, was ohnehin da ist
  const ziele = [...stufenWaren(satz), ...new Set(vorkommen.filter(istForm))].map(canon);
  const [nah, , gelb] = satz.farben;
  return satz.schritte.map((_, i) => {
    const stufe = i + 1, wahl: Mission[] = [];
    if (stufe < MISSION.stufen.min || stufe > MISSION.stufen.max) return wahl;
    const rest = REZEPTE[stufe as keyof typeof REZEPTE].split(' ');
    const gesehen = new Set(ziele);
    while (wahl.length < MISSION.anzahl && rest.length) {
      const [rezept] = rest.splice(Math.floor(zufall() * rest.length), 1);
      const ware = rezeptWare(rezept, nah, gelb);
      // Drehungen zählen an Vortex und Front als dieselbe Form
      if (gesehen.has(canon(ware))) continue;
      gesehen.add(canon(ware));
      wahl.push({ stufe, rezept, ware });
    }
    return wahl;
  });
}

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
  const stufe = Math.min(missionStufe(s), MISSION.stufen.max), liste = s.missionen[stufe - 1];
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
  if (++a.stand[team] >= MISSION.stueck) {
    s.gewonnen[a.nr] = team;
    s.boost[team] = s.tick + MISSION.dauer;
    s.wartetBis = s.boost[team] + MISSION.pause;
    s.auftrag = null;
  }
  return true;
}
