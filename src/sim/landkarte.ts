// Eigene Karten aus dem Map-Designer: Format, Zeichnen mit Symmetrie, Prüfen. Ohne Bezug zur Oberfläche.
import { GEBAEUDE, GEBIET, KARTE, KARTEN_GRENZEN } from '../config';
import { lochKarte, turmLagen, vorkommenKarte } from './karte';
import { setzeMasse, W, H } from './raster';
import { KLASSISCH, Satz, vorkommenWare } from './satz';

/** dreh: um 180°; links: linke und rechte Hälfte gespiegelt; oben: obere und untere; keine: beide Seiten einzeln */
export const SYMMETRIEN = ['dreh', 'links', 'oben', 'keine'] as const;
export type Symmetrie = (typeof SYMMETRIEN)[number];
export type Punkt = [x: number, y: number];

/** ein Zeichen je Feld */
export const LEER = '.', LOCH = '#';
export const VORKOMMEN = { K: 'kreis', Q: 'quadrat', S: 'stern', r: 'rot', b: 'blau', g: 'gruen' } as const;
export type Zeichen = keyof typeof VORKOMMEN;
export const NAME_VON: Record<Zeichen, string> = { K: 'Kreis', Q: 'Quadrat', S: 'Stern', r: 'Rot', b: 'Blau', g: 'Grün' };

export interface Landkarte {
  v: 1;
  name: string;
  breite: number;
  hoehe: number;
  symmetrie: Symmetrie; // nur eine Hilfe beim Zeichnen: gespeichert ist immer die ganze Karte
  auslosen: boolean; // welche Form und Farbe an welcher Stelle liegt, je Partie neu
  felder: string; // zeilenweise, breite * hoehe Zeichen
  vortex: [Punkt, Punkt]; // linke obere Ecke, Blau und Rot
  tuerme?: Punkt[]; // linke obere Ecke je Turm; ältere Karten haben keine
}

const SEITE: number = GEBAEUDE.vortex.breit;
const zonen = (n: number, von: number, bis: number) => Math.max(von, Math.min(bis, Math.round(n / GEBIET.zone) * GEBIET.zone));
export const kopie = (k: Landkarte): Landkarte => ({ ...k, vortex: [[...k.vortex[0]], [...k.vortex[1]]], tuerme: (k.tuerme ?? []).map((t): Punkt => [...t]) });
const TURM_SEITE = GEBIET.zone;
/** Überschneidet das Quadrat (x, y, n) das Quadrat (a, b, m)? */
const trifft = (x: number, y: number, n: number, [a, b]: Punkt, m: number) => x < a + m && a < x + n && y < b + m && b < y + n;

/** das gespiegelte Feld; groesse: Kantenlänge eines Quadrats, dessen linke obere Ecke (x, y) ist */
export function partner({ symmetrie, breite, hoehe }: Landkarte, x: number, y: number, groesse = 1): Punkt | null {
  const sx = breite - groesse - x, sy = hoehe - groesse - y;
  return symmetrie === 'dreh' ? [sx, sy] : symmetrie === 'links' ? [sx, y] : symmetrie === 'oben' ? [x, sy] : null;
}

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
      const p = partner(k, a, b);
      if (p) setze(...p);
    }
  k.felder = felder.join('');
  // was übermalt wird, verliert seinen Turm
  const ecke: Punkt = [x - halb, y - halb], gegen = partner(k, ...ecke, groesse);
  raeumeTuerme(k, ecke, groesse);
  if (gegen) raeumeTuerme(k, gegen, groesse);
}

const raeumeTuerme = (k: Landkarte, [x, y]: Punkt, n: number) => {
  k.tuerme = (k.tuerme ?? []).filter((t) => !trifft(x, y, n, t, TURM_SEITE));
};
const amVortex = (k: Landkarte, t: Punkt) => k.vortex.some((v) => trifft(t[0], t[1], TURM_SEITE, v, SEITE));

/** Turm auf die Zone bei (x, y) setzen oder, steht dort schon einer, wegnehmen. Mit Symmetrie samt Gegenstück */
export function setzeTurm(k: Landkarte, x: number, y: number) {
  const auf = (n: number, mass: number) => Math.max(0, Math.min(mass - TURM_SEITE, Math.floor(n / TURM_SEITE) * TURM_SEITE));
  const ecke: Punkt = [auf(x, k.breite), auf(y, k.hoehe)], gegen = partner(k, ...ecke, TURM_SEITE);
  const beide = gegen && (gegen[0] !== ecke[0] || gegen[1] !== ecke[1]) ? [ecke, gegen] : [ecke];
  const alle = k.tuerme ?? [];
  const da = alle.some(([a, b]) => a === ecke[0] && b === ecke[1]);
  for (const t of beide) raeumeTuerme(k, t, TURM_SEITE);
  if (da || beide.some((t) => amVortex(k, t)) || k.tuerme!.length + beide.length > KARTEN_GRENZEN.tuerme) {
    if (!da) k.tuerme = alle;
    return;
  }
  k.tuerme!.push(...beide);
  const felder = k.felder.split('');
  for (const [a, b] of beide) for (let j = 0; j < TURM_SEITE; j++) for (let i = 0; i < TURM_SEITE; i++) felder[(b + j) * k.breite + a + i] = LEER;
  k.felder = felder.join('');
}

/** auf das Zonenraster und vom Rand weg */
function raste(wert: number, mass: number): number {
  const rand = KARTEN_GRENZEN.vortexRand;
  return Math.max(rand, Math.min(mass - SEITE - rand, Math.floor(wert / GEBIET.zone) * GEBIET.zone));
}

/** Vortex der Seite p auf die Zone bei (x, y). Mit Symmetrie folgt der andere. */
export function setzeVortex(k: Landkarte, p: 0 | 1, x: number, y: number) {
  const ecke: Punkt = [raste(x, k.breite), raste(y, k.hoehe)];
  k.vortex[p] = ecke;
  const gegen = partner(k, ...ecke, SEITE);
  if (gegen) k.vortex[1 - p] = gegen;
  // der Boden darunter wird frei
  const felder = k.felder.split('');
  for (const [a, b] of k.vortex) for (let j = 0; j < SEITE; j++) for (let i = 0; i < SEITE; i++) felder[(b + j) * k.breite + a + i] = LEER;
  k.felder = felder.join('');
  k.tuerme = (k.tuerme ?? []).filter((t) => !amVortex(k, t));
}

export function neueKarte(name: string, breite: number, hoehe: number, symmetrie: Symmetrie): Landkarte {
  const k: Landkarte = { v: 1, name, breite, hoehe, symmetrie, auslosen: true, felder: LEER.repeat(breite * hoehe), vortex: [[0, 0], [0, 0]], tuerme: [] };
  const mitte = Math.floor((hoehe - SEITE) / 2);
  setzeVortex(k, 0, 9, mitte);
  if (symmetrie === 'keine') setzeVortex(k, 1, breite - 12, mitte);
  else if (symmetrie === 'oben') setzeVortex(k, 0, Math.floor(breite / 2), 6);
  return k;
}

/** die Hälfte mit dem blauen Vortex: Teilt die Achse links und rechts (quer) oder oben und unten, und liegt Blau hinten? */
function blaueHaelfte(k: Landkarte) {
  const [vx, vy] = k.vortex[0];
  const dx = (vx + SEITE / 2) / k.breite - 0.5, dy = (vy + SEITE / 2) / k.hoehe - 0.5;
  const quer = k.symmetrie === 'links' || (k.symmetrie === 'dreh' && Math.abs(dx) >= Math.abs(dy));
  const hinten = (quer ? dx : dy) > 0;
  return { quer, hinten, enthaelt: (x: number, y: number) => k.symmetrie === 'keine' || (quer ? x + 0.5 > k.breite / 2 : y + 0.5 > k.hoehe / 2) === hinten };
}

/**
 * Neue Größe, gerundet auf ganze Zonen. Mit Symmetrie bleibt die Hälfte von Blau an ihrem Rand stehen und wird neu
 * gespiegelt, ohne Symmetrie bleibt alles links oben.
 */
export function neueMasse(k: Landkarte, breite: number, hoehe: number): Landkarte {
  const b = zonen(breite, KARTEN_GRENZEN.breite.von, KARTEN_GRENZEN.breite.bis), h = zonen(hoehe, KARTEN_GRENZEN.hoehe.von, KARTEN_GRENZEN.hoehe.bis);
  const haelfte = blaueHaelfte(k), mit = k.symmetrie !== 'keine';
  const sx = mit && haelfte.quer && haelfte.hinten ? b - k.breite : 0, sy = mit && !haelfte.quer && haelfte.hinten ? h - k.hoehe : 0;
  const felder = Array.from({ length: b * h }, (_, f) => {
    const x = (f % b) - sx, y = Math.floor(f / b) - sy;
    return x >= 0 && y >= 0 && x < k.breite && y < k.hoehe && haelfte.enthaelt(x, y) ? k.felder[y * k.breite + x] : LEER;
  }).join('');
  const vortex = k.vortex.map(([x, y]): Punkt => [raste(x + sx, b), raste(y + sy, h)]) as [Punkt, Punkt];
  const tuerme = (k.tuerme ?? []).filter(([x, y]) => haelfte.enthaelt(x + 1, y + 1)).map(([x, y]): Punkt => [x + sx, y + sy])
    .filter(([x, y]) => x >= 0 && y >= 0 && x + TURM_SEITE <= b && y + TURM_SEITE <= h);
  const n: Landkarte = { ...k, breite: b, hoehe: h, felder, vortex, tuerme };
  spiegleNeu(n);
  return n;
}

/** nach einem Wechsel von Größe oder Symmetrie: die Hälfte mit dem blauen Vortex gilt, die andere wird daraus neu */
export function spiegleNeu(k: Landkarte) {
  if (k.symmetrie !== 'keine') {
    const felder = k.felder.split(''), { enthaelt } = blaueHaelfte(k);
    for (let y = 0; y < k.hoehe; y++)
      for (let x = 0; x < k.breite; x++) {
        if (!enthaelt(x, y)) continue;
        const [a, b] = partner(k, x, y)!;
        felder[b * k.breite + a] = felder[y * k.breite + x];
      }
    k.felder = felder.join('');
    const blau = (k.tuerme ?? []).filter(([x, y]) => enthaelt(x + 1, y + 1));
    const paare = blau.flatMap((t) => [t, partner(k, ...t, TURM_SEITE)!]);
    k.tuerme = paare.filter(([x, y], i) => paare.findIndex(([a, b]) => a === x && b === y) === i).slice(0, KARTEN_GRENZEN.tuerme);
  }
  setzeVortex(k, 0, ...k.vortex[0]);
  if (k.symmetrie === 'keine') setzeVortex(k, 1, ...k.vortex[1]);
}

/** Die eingebaute Karte als Ausgangspunkt zum Ändern */
export function standardVorlage(): Landkarte {
  setzeMasse();
  const loch = lochKarte(), zeichen = new Map(Object.entries(VORKOMMEN).map(([z, stelle]) => [vorkommenWare(KLASSISCH, stelle), z]));
  const felder = vorkommenKarte(1, KLASSISCH).map((w, f) => (loch[f] ? LOCH : w ? zeichen.get(w)! : LEER)).join('');
  const { x, y } = KARTE.vortex;
  return { v: 1, name: 'Meine Karte', breite: W, hoehe: H, symmetrie: 'dreh', auslosen: true, felder, vortex: [[x, y], [W - x - SEITE, H - y - SEITE]], tuerme: turmLagen() };
}

/** Vorkommen und Löcher für die Simulation */
export function kartenInhalt(k: Landkarte, satz: Satz): { vorkommen: number[]; loch: Uint8Array } {
  const vorkommen = new Array<number>(k.felder.length).fill(0), loch = new Uint8Array(k.felder.length);
  const ware = new Map(Object.entries(VORKOMMEN).map(([z, stelle]) => [z, vorkommenWare(satz, stelle)]));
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
  const fehlt = (Object.keys(VORKOMMEN) as Zeichen[]).filter((z) => !k.felder.includes(z));
  if (fehlt.length) out.push(`Es fehlt: ${fehlt.map((z) => NAME_VON[z]).join(', ')}. Die Zielformen brauchen alle drei Formen und Farben.`);
  const [[ax, ay], [bx, by]] = k.vortex;
  if ((ax - bx) ** 2 + (ay - by) ** 2 < KARTEN_GRENZEN.vortexAbstand ** 2) out.push(`Die Vortexe stehen zu nah: mindestens ${KARTEN_GRENZEN.vortexAbstand} Felder Abstand.`);
  // Stufe 1 entsteht immer aus der Form an der Kreis-Stelle: ohne sie im Startgebiet kommt niemand vom Fleck
  for (const p of [0, 1])
    if (k.felder.includes('K') && ![...k.felder].some((c, f) => c === 'K' && imStartgebiet(k, p, f % k.breite, Math.floor(f / k.breite))))
      out.push(`${p ? 'Rot' : 'Blau'} hat keinen Kreis im Startgebiet: damit beginnt jede Partie.`);
  for (const p of [0, 1]) {
    const frei = erreichbar(k, k.vortex[p]);
    const zu = (Object.keys(VORKOMMEN) as Zeichen[]).filter((z) => k.felder.includes(z) && ![...k.felder].some((c, f) => c === z && frei[f]));
    const [x, y] = k.vortex[1 - p];
    if (zu.length || !frei[y * k.breite + x]) {
      out.push(`Löcher versperren ${p ? 'Rot' : 'Blau'} den Weg${zu.length ? ` zu ${zu.map((z) => NAME_VON[z]).join(', ')}` : ' zum Gegner'}.`);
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
  if (typeof k.felder !== 'string' || k.felder.length !== k.breite * k.hoehe || /[^.#KQSrbg]/.test(k.felder)) return null;
  const ecke = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every((n, i) => Number.isInteger(n) && raste(n, i ? k.hoehe : k.breite) === n);
  if (!Array.isArray(k.vortex) || k.vortex.length !== 2 || !k.vortex.every(ecke)) return null;
  const tuerme: unknown = k.tuerme ?? [];
  const aufZone = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every((n, i) => Number.isInteger(n) && n >= 0 && n % GEBIET.zone === 0 && n + GEBIET.zone <= (i ? k.hoehe : k.breite));
  if (!Array.isArray(tuerme) || tuerme.length > KARTEN_GRENZEN.tuerme || !tuerme.every(aufZone)) return null;
  return { v: 1, name: k.name.slice(0, 40), breite: k.breite, hoehe: k.hoehe, symmetrie: k.symmetrie, auslosen: !!k.auslosen, felder: k.felder, vortex: [[...k.vortex[0]], [...k.vortex[1]]], tuerme: (tuerme as Punkt[]).map((t): Punkt => [...t]) };
}
