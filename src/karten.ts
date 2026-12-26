// Eigene Karten im Speicher des Browsers, gemeinsam für Spiel und Map-Designer. Schlüssel ist der Name.
import { KARTE, KARTE4 } from './config';
import { Landkarte, pruefeKarte } from './sim/landkarte';
import { STANDARDKARTEN } from './sim/vorlagen';

const KARTEN = 'neu-karten', WAHL = 'neu-karte';
export const MITGELIEFERT = 'std:'; // eigene Karten dürfen heißen wie mitgelieferte


function lies(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null; // nichts, Unlesbares oder gesperrt
  }
}

export function ladeKarten(): Landkarte[] {
  const roh = lies(KARTEN);
  return Array.isArray(roh) ? roh.map(pruefeKarte).filter((k) => !!k) : [];
}

function schreibe(karten: Landkarte[]): boolean {
  try {
    localStorage.setItem(KARTEN, JSON.stringify(karten));
    return true;
  } catch {
    return false; // Speicher voll oder gesperrt
  }
}
export const speichereKarte = (k: Landkarte) => schreibe([...ladeKarten().filter((a) => a.name !== k.name), k].sort((a, b) => a.name.localeCompare(b.name, 'de')));
export const loescheKarte = (name: string) => schreibe(ladeKarten().filter((a) => a.name !== name));

/** 2: eins gegen eins, 4: zwei gegen zwei */
export type Vortexe = 2 | 4;
export interface Wahlkarte { wert: string; name: string; karte: Landkarte }

/** alle wählbaren Karten außer der eingebauten Standardkarte: erst die mitgelieferten, dann die eigenen.
 * Capture braucht Siegpunkte; sonst fehlen die mitgelieferten Capture-Karten, damit die Liste kurz bleibt */
export const waehlbar = (vortexe: Vortexe = 2, capture = false): Wahlkarte[] => [
  ...STANDARDKARTEN.filter((k) => !!k.punkte?.length === capture).map((karte) => ({ wert: MITGELIEFERT + karte.name, name: karte.name, karte })),
  ...ladeKarten().filter((k) => !capture || k.punkte?.length).map((karte) => ({ wert: karte.name, name: karte.name, karte })),
].filter((w) => w.karte.vortex.length === vortexe);

// Capture merkt sich seine Karte für sich
const wahlKey = (vortexe: Vortexe, capture: boolean) => `${WAHL}${vortexe === 4 ? '-4' : ''}${capture ? '-capture' : ''}`;

/** die für neue Partien gewählte Karte, '' = Standardkarte */
export function gewaehlteKarte(vortexe: Vortexe = 2, capture = false): string {
  const wert = lies(wahlKey(vortexe, capture));
  return waehlbar(vortexe, capture).some((w) => w.wert === wert) ? (wert as string) : '';
}
export function waehleKarte(wert: string, vortexe: Vortexe = 2, capture = false) {
  try {
    localStorage.setItem(wahlKey(vortexe, capture), JSON.stringify(wert));
  } catch { /* gesperrt: gilt dann nur bis zum Neuladen */ }
}
/** die gewählte Karte selbst, ohne die Standardkarte */
export const meineKarte = (vortexe: Vortexe = 2, capture = false) => waehlbar(vortexe, capture).find((w) => w.wert === gewaehlteKarte(vortexe, capture))?.karte;
/** so viele Siegpunkte hat die gewählte Karte */
export const punktZahl = (vortexe: Vortexe = 2) =>
  meineKarte(vortexe, true)?.punkte?.length ?? (vortexe === 4 ? KARTE4.punkte.length * 4 : KARTE.punkte.length * 2);
