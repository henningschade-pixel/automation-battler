// Eigene Karten aus dem Map-Designer: Format, Zeichnen mit Symmetrie, Prüfen. Ohne Bezug zur Oberfläche.
import { GEBAEUDE, GEBIET, KARTE, KARTEN_GRENZEN } from '../config';
import { MISCH_ARTEN, MISCH_STANDARD, MischArt, MISCHZEICHEN, zieheMisch } from './misch';
import { lochKarte, punktLagen, turmLagen, vorkommenKarte } from './karte';
import { setzeMasse, W, H } from './raster';
import { KLASSISCH, Satz, vorkommenWare } from './satz';

/** dreh: um 180°; links: linke und rechte Hälfte gespiegelt; oben: obere und untere; kreuz: beides; keine: alles einzeln */
export const SYMMETRIEN = ['dreh', 'links', 'oben', 'kreuz', 'keine'] as const;
export type Symmetrie = (typeof SYMMETRIEN)[number];
export type Punkt = [x: number, y: number];

/** ein Zeichen je Feld */
export const LEER = '.', LOCH = '#';
export const VORKOMMEN = { K: 'kreis', Q: 'quadrat', S: 'stern', r: 'rot', b: 'blau', g: 'gelb' } as const;
export type Zeichen = keyof typeof VORKOMMEN;
export const NAME_VON: Record<Zeichen, string> = { K: 'Kreis', Q: 'Quadrat', S: 'Stern', r: 'Rot', b: 'Blau', g: 'Gelb' };

export interface Landkarte {
  v: 1;
  name: string;
  breite: number;
  hoehe: number;
  symmetrie: Symmetrie; // nur eine Hilfe beim Zeichnen: gespeichert ist immer die ganze Karte
  auslosen: boolean; // welche Form und Farbe an welcher Stelle liegt, je Partie neu
  felder: string; // zeilenweise, breite * hoehe Zeichen
  /** linke obere Ecke. Zwei: Blau, Rot. Vier (2 gegen 2): Blau, Blau, Rot, Rot, in der Reihenfolge der Plätze */
  vortex: Punkt[];
  tuerme?: Punkt[]; // linke obere Ecke je Turm; ältere Karten haben keine
  punkte?: Punkt[]; // linke obere Ecke je Siegpunkt (nur im Modus Capture); ältere Karten haben keine
  misch?: MischArt[]; // welche Elemente die Mischfelder 1 bis 6 verbinden; ältere Karten haben keine
}

const SEITE: number = GEBAEUDE.vortex.breit;
const zonen = (n: number, von: number, bis: number) => Math.max(von, Math.min(bis, Math.round(n / GEBIET.zone) * GEBIET.zone));
/** feste Gebäude der Karte: beide füllen eine Zone */
const BAUWERKE = ['tuerme', 'punkte'] as const;
export const kopie = (k: Landkarte): Landkarte => ({ ...k, vortex: k.vortex.map(([x, y]): Punkt => [x, y]), tuerme: (k.tuerme ?? []).map((t): Punkt => [...t]), punkte: (k.punkte ?? []).map((t): Punkt => [...t]), misch: [...(k.misch ?? MISCH_STANDARD)] });
const TURM_SEITE = GEBIET.zone;
/** Überschneidet das Quadrat (x, y, n) das Quadrat (a, b, m)? */
const trifft = (x: number, y: number, n: number, [a, b]: Punkt, m: number) => x < a + m && a < x + n && y < b + m && b < y + n;

// Spiegelungen als Bits: 1 oben/unten, 2 links/rechts, 3 beides (Drehung). Bei vier Vortexen ist Vortex p ^ bits
// das Gegenstück von Vortex p.
const BILDER: Record<Symmetrie, number[]> = { dreh: [3], links: [2], oben: [1], kreuz: [2, 1, 3], keine: [] };
const bild = (k: Landkarte, bits: number, x: number, y: number, groesse: number): Punkt => [bits & 2 ? k.breite - groesse - x : x, bits & 1 ? k.hoehe - groesse - y : y];

/** die gespiegelten Felder; groesse: Kantenlänge eines Quadrats, dessen linke obere Ecke (x, y) ist */
export const gegenstuecke = (k: Landkarte, x: number, y: number, groesse = 1): Punkt[] => BILDER[k.symmetrie].map((bits) => bild(k, bits, x, y, groesse));
export const partner = (k: Landkarte, x: number, y: number, groesse = 1): Punkt | null => gegenstuecke(k, x, y, groesse)[0] ?? null;

/** Vortexe, die für sich stehen; die übrigen folgen aus der Symmetrie */
function eigene(k: Landkarte): number[] {
  if (k.vortex.length === 2) return k.symmetrie === 'keine' ? [0, 1] : [0];
  return { dreh: [0, 1], links: [0, 1], oben: [0, 2], kreuz: [0], keine: [0, 1, 2, 3] }[k.symmetrie];
}

export const vortexName = (k: Landkarte, p: number) => (k.vortex.length === 2 ? ['Blau', 'Rot'][p] : `${p < 2 ? 'Blau' : 'Rot'} ${(p % 2) + 1}`);
const gegner = (k: Landkarte, p: number, q: number) => (k.vortex.length === 2 ? p !== q : p >> 1 !== q >> 1);

/** Wie viele Vortexe eine Karte für diese Aufstellung braucht; 0: dafür gibt es nur die eingebaute große Karte */
export function vortexeFuer(teams: readonly number[]): 0 | 2 | 4 {
  if (teams.length === 2) return 2;
  return teams.length === 4 && teams[0] === teams[1] && teams[2] === teams[3] && teams[0] !== teams[2] ? 4 : 0;
}

/** Passt die Karte zur Aufstellung? Zwei Vortexe: zwei Fabriken. Vier: zwei Teams zu zweit */
export const kartePasst = (k: Landkarte, teams: readonly number[]) => k.vortex.length === vortexeFuer(teams);

const imVortex = (k: Landkarte, x: number, y: number) => k.vortex.some(([a, b]) => x >= a && y >= b && x < a + SEITE && y < b + SEITE);

/** Quadrat der Kantenlänge `groesse` um (x, y) malen, mitsamt dem Gegenstück. Unter einem Vortex bleibt es frei. */
export function male(k: Landkarte, x: number, y: number, zeichen: string, groesse: number) {
  const felder = k.felder.split(''), halb = Math.floor((groesse - 1) / 2);
  const setze = (a: number, b: number) => {
    if (a >= 0 && b >= 0 && a < k.breite && b < k.hoehe && !imVortex(k, a, b)) felder[b * k.breite + a] = zeichen;
  };
  for (let b = y - halb; b < y - halb + groesse; b++)
    for (let a = x - halb; a < x - halb + groesse; a++) {
      if (a < 0 || b < 0 || a >= k.breite || b >= k.hoehe) continue;
      setze(a, b);
      for (const p of gegenstuecke(k, a, b)) setze(...p);
    }
  k.felder = felder.join('');
  // was übermalt wird, verliert seinen Turm
  const ecke: Punkt = [x - halb, y - halb];
  for (const e of [ecke, ...gegenstuecke(k, ...ecke, groesse)]) raeumeTuerme(k, e, groesse);
}

const raeumeTuerme = (k: Landkarte, [x, y]: Punkt, n: number) => {
  for (const was of BAUWERKE) k[was] = (k[was] ?? []).filter((t) => !trifft(x, y, n, t, TURM_SEITE));
};
const ohneDoppelte = (punkte: Punkt[]) => punkte.filter(([x, y], i) => punkte.findIndex(([a, b]) => a === x && b === y) === i);
const amVortex = (k: Landkarte, t: Punkt) => k.vortex.some((v) => trifft(t[0], t[1], TURM_SEITE, v, SEITE));

/** Turm auf die Zone bei (x, y) setzen oder, steht dort schon einer, wegnehmen. Mit Symmetrie samt Gegenstück */
export const setzeTurm = (k: Landkarte, x: number, y: number) => setzeBauwerk(k, 'tuerme', x, y);
/** Siegpunkt: wie ein Turm */
export const setzePunkt = (k: Landkarte, x: number, y: number) => setzeBauwerk(k, 'punkte', x, y);

/** ein Bauwerk verdrängt, was auf der Zone stand */
function setzeBauwerk(k: Landkarte, was: (typeof BAUWERKE)[number], x: number, y: number) {
  const auf = (n: number, mass: number) => Math.max(0, Math.min(mass - TURM_SEITE, Math.floor(n / TURM_SEITE) * TURM_SEITE));
  const ecke: Punkt = [auf(x, k.breite), auf(y, k.hoehe)];
  const beide = ohneDoppelte([ecke, ...gegenstuecke(k, ...ecke, TURM_SEITE)]);
  const vorher = { tuerme: k.tuerme ?? [], punkte: k.punkte ?? [] };
  const da = vorher[was].some(([a, b]) => a === ecke[0] && b === ecke[1]);
  for (const t of beide) raeumeTuerme(k, t, TURM_SEITE);
  if (da || beide.some((t) => amVortex(k, t)) || k[was]!.length + beide.length > KARTEN_GRENZEN[was]) {
    if (!da) Object.assign(k, vorher);
    return;
  }
  k[was]!.push(...beide);
  const felder = k.felder.split('');
  for (const [a, b] of beide) for (let j = 0; j < TURM_SEITE; j++) for (let i = 0; i < TURM_SEITE; i++) felder[(b + j) * k.breite + a + i] = LEER;
  k.felder = felder.join('');
}

/** auf das Zonenraster und vom Rand weg */
function raste(wert: number, mass: number): number {
  const rand = KARTEN_GRENZEN.vortexRand;
  return Math.max(rand, Math.min(mass - SEITE - rand, Math.floor(wert / GEBIET.zone) * GEBIET.zone));
}

/** Vortex p auf die Zone bei (x, y). Mit Symmetrie folgen die Gegenstücke. */
export function setzeVortex(k: Landkarte, p: number, x: number, y: number) {
  const ecke: Punkt = [raste(x, k.breite), raste(y, k.hoehe)];
  k.vortex[p] = ecke;
  for (const bits of BILDER[k.symmetrie]) k.vortex[k.vortex.length === 2 ? 1 - p : p ^ bits] = bild(k, bits, ...ecke, SEITE);
  // der Boden darunter wird frei
  const felder = k.felder.split('');
  for (const [a, b] of k.vortex) for (let j = 0; j < SEITE; j++) for (let i = 0; i < SEITE; i++) felder[(b + j) * k.breite + a + i] = LEER;
  k.felder = felder.join('');
  for (const was of BAUWERKE) k[was] = (k[was] ?? []).filter((t) => !amVortex(k, t));
}

export function neueKarte(name: string, breite: number, hoehe: number, symmetrie: Symmetrie, vortexe: 2 | 4 = 2): Landkarte {
  const k: Landkarte = { v: 1, name, breite, hoehe, symmetrie, auslosen: true, felder: LEER.repeat(breite * hoehe), vortex: Array.from({ length: vortexe }, (): Punkt => [0, 0]), tuerme: [], punkte: [], misch: [...MISCH_STANDARD] };
  const mitte = Math.floor((hoehe - SEITE) / 2);
  if (vortexe === 4) {
    // zwei gegen zwei: links das eine Team, rechts das andere, die Verbündeten übereinander
    const oben = Math.floor(hoehe / 4) - 1;
    for (const p of eigene(k)) setzeVortex(k, p, p & 2 ? breite - 12 : 9, p & 1 ? hoehe - SEITE - oben : oben);
  } else if (symmetrie === 'keine') {
    setzeVortex(k, 0, 9, mitte);
    setzeVortex(k, 1, breite - 12, mitte);
  } else if (symmetrie === 'oben') setzeVortex(k, 0, Math.floor(breite / 2), 6);
  else setzeVortex(k, 0, 9, mitte);
  return k;
}

/** dieselbe Karte für eins gegen eins oder zwei gegen zwei: die Vortexe werden neu gestellt, das Gemalte bleibt */
export function mitVortexen(k: Landkarte, vortexe: 2 | 4): Landkarte {
  const symmetrie = vortexe === 4 ? 'kreuz' : k.symmetrie === 'kreuz' ? 'dreh' : k.symmetrie;
  const leer = neueKarte(k.name, k.breite, k.hoehe, symmetrie, vortexe);
  const n: Landkarte = { ...k, symmetrie, vortex: leer.vortex };
  spiegleNeu(n);
  return n;
}

/**
 * Der Teil mit dem ersten blauen Vortex, aus dem sich der Rest spiegelt. quer/laengs: Teilt die Symmetrie links von
 * rechts oder oben von unten? hinten: Liegt der Vortex dann rechts bzw. unten?
 */
function blauerTeil(k: Landkarte) {
  const [vx, vy] = k.vortex[0];
  const dx = (vx + SEITE / 2) / k.breite - 0.5, dy = (vy + SEITE / 2) / k.hoehe - 0.5;
  const s = k.symmetrie;
  const quer = s === 'links' || s === 'kreuz' || (s === 'dreh' && Math.abs(dx) >= Math.abs(dy));
  const laengs = s === 'oben' || s === 'kreuz' || (s === 'dreh' && !quer);
  const rechts = quer && dx > 0, unten = laengs && dy > 0;
  return { rechts, unten, enthaelt: (x: number, y: number) => (!quer || (x + 0.5 > k.breite / 2) === rechts) && (!laengs || (y + 0.5 > k.hoehe / 2) === unten) };
}

/**
 * Neue Größe, gerundet auf ganze Zonen. Mit Symmetrie bleibt der Teil von Blau an seinem Rand stehen und wird neu
 * gespiegelt, ohne Symmetrie bleibt alles links oben.
 */
export function neueMasse(k: Landkarte, breite: number, hoehe: number): Landkarte {
  const b = zonen(breite, KARTEN_GRENZEN.breite.von, KARTEN_GRENZEN.breite.bis), h = zonen(hoehe, KARTEN_GRENZEN.hoehe.von, KARTEN_GRENZEN.hoehe.bis);
  const teil = blauerTeil(k);
  const sx = teil.rechts ? b - k.breite : 0, sy = teil.unten ? h - k.hoehe : 0;
  const felder = Array.from({ length: b * h }, (_, f) => {
    const x = (f % b) - sx, y = Math.floor(f / b) - sy;
    return x >= 0 && y >= 0 && x < k.breite && y < k.hoehe && teil.enthaelt(x, y) ? k.felder[y * k.breite + x] : LEER;
  }).join('');
  const bleiben = (liste: Punkt[] = []) => liste.filter(([x, y]) => teil.enthaelt(x + 1, y + 1)).map(([x, y]): Punkt => [x + sx, y + sy])
    .filter(([x, y]) => x >= 0 && y >= 0 && x + TURM_SEITE <= b && y + TURM_SEITE <= h);
  const n: Landkarte = { ...k, breite: b, hoehe: h, felder, vortex: k.vortex.map(([x, y]): Punkt => [raste(x + sx, b), raste(y + sy, h)]), tuerme: bleiben(k.tuerme), punkte: bleiben(k.punkte) };
  spiegleNeu(n);
  return n;
}

/** nach einem Wechsel von Größe oder Symmetrie: der Teil mit dem ersten blauen Vortex gilt, der Rest wird daraus neu */
export function spiegleNeu(k: Landkarte) {
  if (k.symmetrie !== 'keine') {
    const felder = k.felder.split(''), { enthaelt } = blauerTeil(k);
    for (let y = 0; y < k.hoehe; y++)
      for (let x = 0; x < k.breite; x++) {
        if (!enthaelt(x, y)) continue;
        for (const [a, b] of gegenstuecke(k, x, y)) felder[b * k.breite + a] = felder[y * k.breite + x];
      }
    k.felder = felder.join('');
    for (const was of BAUWERKE) {
      const blau = (k[was] ?? []).filter(([x, y]) => enthaelt(x + 1, y + 1));
      k[was] = ohneDoppelte(blau.flatMap((t) => [t, ...gegenstuecke(k, ...t, TURM_SEITE)])).slice(0, KARTEN_GRENZEN[was]);
    }
  }
  for (const p of eigene(k)) setzeVortex(k, p, ...k.vortex[p]);
}

/** Die eingebaute Karte als Ausgangspunkt zum Ändern */
export function standardVorlage(): Landkarte {
  setzeMasse();
  // die Mischfelder bekommen Platzhalter, die keine Ware sein können
  const marken = MISCHZEICHEN.map((_, i) => -1 - i);
  const loch = lochKarte(), zeichen = new Map<number, string>([...Object.entries(VORKOMMEN).map(([z, stelle]) => [vorkommenWare(KLASSISCH, stelle), z] as const), ...marken.map((w, i) => [w, MISCHZEICHEN[i]] as const)]);
  const felder = vorkommenKarte(1, KLASSISCH, 2, marken).map((w, f) => (loch[f] ? LOCH : w ? zeichen.get(w)! : LEER)).join('');
  const { x, y } = KARTE.vortex;
  return { v: 1, name: 'Meine Karte', breite: W, hoehe: H, symmetrie: 'dreh', auslosen: true, felder, vortex: [[x, y], [W - x - SEITE, H - y - SEITE]], tuerme: turmLagen(), punkte: [], misch: [...MISCH_STANDARD] };
}

/** Vorkommen und Löcher für die Simulation */
export function kartenInhalt(k: Landkarte, satz: Satz, seed = 1): { vorkommen: number[]; loch: Uint8Array } {
  const vorkommen = new Array<number>(k.felder.length).fill(0), loch = new Uint8Array(k.felder.length);
  const misch = zieheMisch(seed, satz, k.misch);
  const ware = new Map<string, number>([...Object.entries(VORKOMMEN).map(([z, stelle]) => [z, vorkommenWare(satz, stelle)] as const), ...MISCHZEICHEN.map((z, i) => [z, misch[i]] as const)]);
  for (let f = 0; f < k.felder.length; f++) {
    if (k.felder[f] === LOCH) loch[f] = 1;
    else vorkommen[f] = ware.get(k.felder[f]) ?? 0;
  }
  return { vorkommen, loch };
}

/** von (x, y) aus zu Fuß erreichbare Felder: außen um die Löcher herum muss es immer gehen */
function erreichbar(k: Landkarte, [x, y]: Punkt): Uint8Array {
  const gesehen = new Uint8Array(k.felder.length), offen = [y * k.breite + x];
  gesehen[offen[0]] = 1;
  for (const f of offen)
    for (const n of [f - 1, f + 1, f - k.breite, f + k.breite]) {
      if (n < 0 || n >= gesehen.length || gesehen[n] || k.felder[n] === LOCH) continue;
      if (Math.abs(n - f) === 1 && Math.floor(n / k.breite) !== Math.floor(f / k.breite)) continue;
      gesehen[n] = 1;
      offen.push(n);
    }
  return gesehen;
}

/** Liegt das Feld im Startgebiet der Seite? Dieselbe Regel wie Gebiet.start */
export function imStartgebiet(k: Landkarte, p: number, x: number, y: number): boolean {
  const mitte = (n: number) => Math.floor(n / GEBIET.zone) * GEBIET.zone + 1;
  const [vx, vy] = k.vortex[p];
  return (mitte(x) - vx - 1) ** 2 + (mitte(y) - vy - 1) ** 2 <= GEBIET.startRadius ** 2;
}

/** Warum die Karte noch nicht spielbar ist; leer = spielbar */
export function maengel(k: Landkarte): string[] {
  const out: string[] = [];
  const gemalt = [...Object.keys(VORKOMMEN), ...MISCHZEICHEN].filter((z) => k.felder.includes(z));
  const name = (z: string) => (NAME_VON as Record<string, string>)[z] ?? `Mischfeld ${z}`;
  // das Quadrat darf auch nur in einem Mischfeld stecken
  const imMisch = MISCHZEICHEN.some((z, i) => k.felder.includes(z) && (k.misch ?? MISCH_STANDARD)[i].includes('Q'));
  const fehlt = (Object.keys(VORKOMMEN) as Zeichen[]).filter((z) => !k.felder.includes(z) && !(z === 'Q' && imMisch));
  if (fehlt.length) out.push(`Es fehlt: ${fehlt.map((z) => NAME_VON[z]).join(', ')}. Die Zielformen brauchen alle drei Formen und Farben${fehlt.includes('Q') ? ' (Quadrat rein oder in einem Mischfeld)' : ''}.`);
  const alle = k.vortex.map((_, p) => p), paare = alle.flatMap((p) => alle.slice(p + 1).map((q) => [k.vortex[p], k.vortex[q]]));
  if (paare.some(([[ax, ay], [bx, by]]) => (ax - bx) ** 2 + (ay - by) ** 2 < KARTEN_GRENZEN.vortexAbstand ** 2))
    out.push(`Die Vortexe stehen zu nah: mindestens ${KARTEN_GRENZEN.vortexAbstand} Felder Abstand.`);
  // Stufe 1 entsteht immer aus der Form an der Kreis-Stelle: ohne sie im Startgebiet kommt niemand vom Fleck
  for (const p of alle)
    if (k.felder.includes('K') && ![...k.felder].some((c, f) => c === 'K' && imStartgebiet(k, p, f % k.breite, Math.floor(f / k.breite))))
      out.push(`${vortexName(k, p)} hat keinen Kreis im Startgebiet: damit beginnt jede Partie.`);
  for (const p of alle) {
    const frei = erreichbar(k, k.vortex[p]);
    const zu = gemalt.filter((z) => ![...k.felder].some((c, f) => c === z && frei[f]));
    const fern = alle.some((q) => gegner(k, p, q) && !frei[k.vortex[q][1] * k.breite + k.vortex[q][0]]);
    if (zu.length || fern) {
      out.push(`Löcher versperren ${vortexName(k, p)} den Weg${zu.length ? ` zu ${zu.map(name).join(', ')}` : ' zum Gegner'}.`);
    }
  }
  return out;
}

/** Fremde Daten (Datei, Speicher, Netz): die Karte, wenn sie heil ist, sonst null */
export function pruefeKarte(roh: unknown): Landkarte | null {
  const k = roh as Landkarte | null;
  if (!k || typeof k !== 'object' || k.v !== 1 || typeof k.name !== 'string') return null;
  const mass = (n: number, g: { von: number; bis: number }) => Number.isInteger(n) && n >= g.von && n <= g.bis && n % GEBIET.zone === 0;
  if (!mass(k.breite, KARTEN_GRENZEN.breite) || !mass(k.hoehe, KARTEN_GRENZEN.hoehe) || !SYMMETRIEN.includes(k.symmetrie)) return null;
  if (typeof k.felder !== 'string' || k.felder.length !== k.breite * k.hoehe || /[^.#KQSrbg1-6]/.test(k.felder)) return null;
  const ecke = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every((n, i) => Number.isInteger(n) && raste(n, i ? k.hoehe : k.breite) === n);
  if (!Array.isArray(k.vortex) || (k.vortex.length !== 2 && k.vortex.length !== 4) || !k.vortex.every(ecke)) return null;
  const tuerme: unknown = k.tuerme ?? [];
  const aufZone = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every((n, i) => Number.isInteger(n) && n >= 0 && n % GEBIET.zone === 0 && n + GEBIET.zone <= (i ? k.hoehe : k.breite));
  const punkte: unknown = k.punkte ?? [];
  if (!Array.isArray(tuerme) || tuerme.length > KARTEN_GRENZEN.tuerme || !tuerme.every(aufZone)) return null;
  if (!Array.isArray(punkte) || punkte.length > KARTEN_GRENZEN.punkte || !punkte.every(aufZone)) return null;
  // Karten mit nur drei Mischfeldern (26.12.2026) bekommen die übrigen dazu
  const misch: unknown = Array.isArray(k.misch) && k.misch.length === 3 ? [...k.misch, ...MISCH_STANDARD.slice(3)] : k.misch ?? MISCH_STANDARD;
  if (!Array.isArray(misch) || misch.length !== MISCHZEICHEN.length || !misch.every((a) => (MISCH_ARTEN as readonly unknown[]).includes(a))) return null;
  return { v: 1, name: k.name.slice(0, 40), breite: k.breite, hoehe: k.hoehe, symmetrie: k.symmetrie, auslosen: !!k.auslosen, felder: k.felder, vortex: k.vortex.map(([x, y]): Punkt => [x, y]), tuerme: (tuerme as Punkt[]).map((t): Punkt => [...t]), punkte: (punkte as Punkt[]).map((t): Punkt => [...t]), misch: [...(misch as MischArt[])] };
}
