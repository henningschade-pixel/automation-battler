// Eigene Karten im Speicher des Browsers, gemeinsam für Spiel und Map-Designer. Schlüssel ist der Name.
import { Landkarte, pruefeKarte } from './sim/landkarte';

const KARTEN = 'neu-karten', WAHL = 'neu-karte';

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

/** die für neue Partien gewählte Karte, '' = Standardkarte */
export function gewaehlteKarte(): string {
  const name = lies(WAHL);
  return typeof name === 'string' && ladeKarten().some((k) => k.name === name) ? name : '';
}
export function waehleKarte(name: string) {
  try {
    localStorage.setItem(WAHL, JSON.stringify(name));
  } catch { /* gesperrt: gilt dann nur bis zum Neuladen */ }
}
