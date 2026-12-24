// Eigene Karten im Speicher des Browsers, gemeinsam für Spiel und Map-Designer. Schlüssel ist der Name.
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

/** alle wählbaren Karten außer der eingebauten Standardkarte: erst die mitgelieferten, dann die eigenen */
export const waehlbar = (vortexe: Vortexe = 2): Wahlkarte[] => [
  ...STANDARDKARTEN.map((karte) => ({ wert: MITGELIEFERT + karte.name, name: karte.name, karte })),
  ...ladeKarten().map((karte) => ({ wert: karte.name, name: karte.name, karte })),
].filter((w) => w.karte.vortex.length === vortexe);

const wahlKey = (vortexe: Vortexe) => (vortexe === 4 ? `${WAHL}-4` : WAHL);

/** die für neue Partien gewählte Karte, '' = Standardkarte */
export function gewaehlteKarte(vortexe: Vortexe = 2): string {
  const wert = lies(wahlKey(vortexe));
  return waehlbar(vortexe).some((w) => w.wert === wert) ? (wert as string) : '';
}
export function waehleKarte(wert: string, vortexe: Vortexe = 2) {
  try {
    localStorage.setItem(wahlKey(vortexe), JSON.stringify(wert));
  } catch { /* gesperrt: gilt dann nur bis zum Neuladen */ }
}
/** die gewählte Karte selbst, ohne die Standardkarte */
export const meineKarte = (vortexe: Vortexe = 2) => waehlbar(vortexe).find((w) => w.wert === gewaehlteKarte(vortexe))?.karte;
