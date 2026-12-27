// Die Lobby vor einer Mehrspielerpartie: vier Plätze, die der Gastgeber verwaltet. Ohne Netz, damit testbar.
import { KI_PROFILE, MAX_SPIELER, Profil } from '../config';

/** offen: wartet auf einen Menschen; zu: bleibt leer */
export type PlatzArt = 'mensch' | 'ki' | 'offen' | 'zu';
export interface Platz { art: PlatzArt; name: string; team: number; profil: Profil; kennung: string }
/** teams: jeder eine eigene Fabrik; gemeinsam: je Team eine Fabrik, an der alle zusammen bauen */
export type Modus = 'alle' | 'teams' | 'gemeinsam';
/** regel: Siegbedingung und Raten als Satz, damit die Mitspieler sie vor dem Start sehen */
export interface Lobby { modus: Modus; plaetze: Platz[]; regel?: string }

/** Die Fabriken der Partie, in der Reihenfolge der Plätze auf der Karte */
export interface Aufstellung {
  teams: number[];
  ki: (Profil | null)[];
  namen: string[];
  kennungen: string[][]; // die Menschen an jeder Fabrik
}

export const ZU_ZWEIT: Aufstellung = { teams: [0, 1], ki: [null, null], namen: ['Blau', 'Rot'], kennungen: [[], []] };

export const fabrikVon = (a: Aufstellung, kennung: string) => a.kennungen.findIndex((k) => k.includes(kennung));

/** fremde Namen: kurz und ohne Steuerzeichen */
export const sauber = (name: unknown, sonst: string) => (typeof name === 'string' ? name.replace(/[\u0000-\u001f<>&"']/g, '').trim().slice(0, 16) : '') || sonst;

const leer = (i: number, art: PlatzArt = 'offen'): Platz => ({ art, name: '', team: i % 2, profil: 'normal', kennung: '' });

export function neueLobby(name: string, kennung: string): Lobby {
  return { modus: 'alle', plaetze: [{ ...leer(0), art: 'mensch', name: sauber(name, 'Gastgeber'), kennung }, leer(1), leer(2, 'zu'), leer(3, 'zu')] };
}

export const platzVon = (l: Lobby, kennung: string) => l.plaetze.findIndex((p) => p.art === 'mensch' && p.kennung === kennung);

/** Wer anklopft, bekommt seinen alten oder den ersten offenen Platz; -1: kein Platz */
export function beitreten(l: Lobby, kennung: string, name: unknown): number {
  let i = platzVon(l, kennung);
  if (i < 0) i = l.plaetze.findIndex((p) => p.art === 'offen');
  if (i < 0 || !kennung) return -1;
  Object.assign(l.plaetze[i], { art: 'mensch', kennung, name: sauber(name, `Spieler ${i + 1}`) });
  return i;
}

export function verlasse(l: Lobby, kennung: string) {
  const i = platzVon(l, kennung);
  if (i > 0) Object.assign(l.plaetze[i], { art: 'offen', kennung: '', name: '' });
}

/** Der Gastgeber gibt seinen eigenen Platz an eine KI oder räumt ihn (er schaut dann zu), oder setzt sich wieder hin */
export function setzeGastgeber(l: Lobby, art: PlatzArt, profil: Profil, name: string, kennung: string) {
  if (art === 'offen' || !Object.hasOwn(KI_PROFILE, profil)) return;
  const ich = art === 'mensch';
  Object.assign(l.plaetze[0], { art, profil, kennung: ich ? kennung : '', name: ich ? sauber(name, 'Gastgeber') : '' });
}

/** Der Gastgeber besetzt einen anderen Platz; ein Mitspieler darauf fliegt raus */
export function besetze(l: Lobby, i: number, art: PlatzArt, profil: Profil = 'normal') {
  if (i <= 0 || i >= MAX_SPIELER || art === 'mensch' || !Object.hasOwn(KI_PROFILE, profil)) return;
  Object.assign(l.plaetze[i], { art, profil, kennung: '', name: '' });
}

export const waehleTeam = (l: Lobby, i: number, team: number) => {
  if (l.plaetze[i] && (team === 0 || team === 1)) l.plaetze[i].team = team;
};

/** Mitspieler in der Reihenfolge der Partie: Teamkollegen sitzen nebeneinander, das Team des Gastgebers zuerst */
export function reihenfolge(l: Lobby): Platz[] {
  const da = l.plaetze.filter((p) => p.art === 'mensch' || p.art === 'ki');
  return l.modus === 'alle' ? da : [...da].sort((a, b) => +(a.team !== da[0].team) - +(b.team !== da[0].team));
}

const kiName = (p: Platz) => `KI ${KI_PROFILE[p.profil].name}`;

/** Die Aufstellung für den Start, oder warum es noch nicht geht */
export function aufstellung(l: Lobby): Aufstellung | string {
  const da = reihenfolge(l);
  if (da.length < 2) return 'Es braucht mindestens zwei Spieler: warte auf Mitspieler oder setze eine KI ein.';
  const alle = l.modus === 'alle';
  if (!alle && new Set(da.map((p) => p.team)).size < 2) return 'Beide Teams brauchen mindestens einen Spieler.';
  // je Fabrik die Plätze, die sie steuern
  const fabriken = l.modus === 'gemeinsam' ? [da.filter((p) => p.team === da[0].team), da.filter((p) => p.team !== da[0].team)] : da.map((p) => [p]);
  const menschen = fabriken.map((f) => f.filter((p) => p.art === 'mensch'));
  return {
    teams: fabriken.map((f, i) => (alle ? i : +(f[0].team !== da[0].team))),
    // eine gemeinsame Fabrik steuert die KI nur, wenn kein Mensch im Team ist
    ki: fabriken.map((f, i) => (menschen[i].length ? null : f[0].profil)),
    namen: fabriken.map((f, i) => (menschen[i].length ? menschen[i].map((p) => p.name).join(' & ') : `${kiName(f[0])} ${i + 1}`)),
    kennungen: menschen.map((m) => m.map((p) => p.kennung)),
  };
}
