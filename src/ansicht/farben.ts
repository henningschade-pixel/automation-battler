// Farben der Spieler und Teams. Nur Anzeige.

export interface Farbe { farbe: string; zahl: number; toenung: number; name: string }
const f = (name: string, farbe: string, toenung: number): Farbe => ({ name, farbe, zahl: parseInt(farbe.slice(1), 16), toenung });

const BLAU = f('Blau', '#3aa0ff', 0xffffff), ROT = f('Rot', '#ff5b45', 0xff9a88);
const GRUEN = f('Grün', '#4cd27a', 0x8fe6a0), LILA = f('Lila', '#c07bff', 0xd2a6ff);
const TUERKIS = f('Türkis', '#2fd0c8', 0x8ff2ea), ORANGE = f('Orange', '#ff9d2e', 0xffc070), PINK = f('Pink', '#ff6fb5', 0xffa8d4);

const EINZELN = [BLAU, ROT, GRUEN, LILA];
// mit Teamkollegen: je Team eine Familie, kalt gegen warm
const TEAMS = [[BLAU, TUERKIS, LILA], [ROT, ORANGE, PINK]];

/** je Spieler eine Farbe; `team[t]` ist die Farbe des Teams t auf der Karte */
export function farben(teams: readonly number[]): { spieler: Farbe[]; team: Farbe[] } {
  const gemeinsam = new Set(teams).size < teams.length;
  const spieler = teams.map((t, p) => (gemeinsam ? (TEAMS[t] ?? [EINZELN[t]])[teams.slice(0, p).filter((x) => x === t).length] ?? EINZELN[p] : EINZELN[p]));
  const team: Farbe[] = [...EINZELN];
  teams.forEach((t, p) => { if (teams.indexOf(t) === p) team[t] = spieler[p]; });
  return { spieler, team };
}
