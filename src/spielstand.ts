// Speichern der Solopartie: der ganze Rechenstand als Datenabbild im Browser (IndexedDB). Beim Laden bekommen die
// Objekte ihre Klassen zurück. Wirkt nicht auf das Spiel: geladen rechnet es genauso weiter.
import { Gebiet } from './sim/gebiet';
import { KI } from './sim/ki';
import { H, setzeMasse, W } from './sim/raster';
import { Sim } from './sim/sim';
import type { Gegner } from './protokoll';
import { Mitschrift } from './statistik';

/** erhöhen, wenn sich die Felder des Zustands ändern: ältere Stände werden dann verworfen */
export const SPIELSTAND = 2;

export type Messung = Map<number, { an: number; ticks: number; wert: number }>;
export interface Spielstand {
  version: number;
  zeit: number; // Uhrzeit des Speicherns
  breite: number;
  hoehe: number;
  rot: Gegner;
  sim: Sim;
  kis: KI[];
  mitschrift: Mitschrift;
  messung: Messung;
}
/** was das Menü über den gespeicherten Stand wissen muss */
export interface StandInfo { rot: Gegner; tick: number }

/** verweist auf den laufenden Zustand: die Kopie entsteht beim Speichern, in einem Zug samt aller Querverweise */
export const packe = (sim: Sim, kis: KI[], mitschrift: Mitschrift, messung: Messung, rot: Gegner): Spielstand =>
  ({ version: SPIELSTAND, zeit: Date.now(), breite: W, hoehe: H, rot, sim, kis, mitschrift, messung });

export function entpacke(roh: unknown): Spielstand | null {
  const s = roh as Spielstand | null;
  if (!s || s.version !== SPIELSTAND || !s.sim?.gebiet || !s.sim.bauten || !s.kis || !s.mitschrift) return null;
  setzeMasse(s.breite, s.hoehe);
  Object.setPrototypeOf(s.sim, Sim.prototype);
  Object.setPrototypeOf(s.sim.gebiet, Gebiet.prototype);
  for (const k of s.kis) Object.setPrototypeOf(k, KI.prototype);
  Object.setPrototypeOf(s.mitschrift, Mitschrift.prototype);
  return s;
}

// ---------- Ablage ----------
// Ohne IndexedDB (privates Fenster, gesperrt) wird still nicht gespeichert.
let db: Promise<IDBDatabase> | null = null;
function lager(art: IDBTransactionMode): Promise<IDBObjectStore> {
  db ??= new Promise((ja, nein) => {
    const r = indexedDB.open('automation-battler', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('stand');
    r.onsuccess = () => ja(r.result);
    r.onerror = () => nein(r.error);
  });
  return db.then((d) => d.transaction('stand', art).objectStore('stand'));
}
const fertig = <T>(r: IDBRequest<T>) => new Promise<T>((ja, nein) => { r.onsuccess = () => ja(r.result); r.onerror = () => nein(r.error); });

export const lies = async (): Promise<unknown> => fertig((await lager('readonly')).get('solo')).catch(() => null);
export const schreibe = async (s: Spielstand) => { await fertig((await lager('readwrite')).put(s, 'solo')); };
export const loesche = async () => { await fertig((await lager('readwrite')).delete('solo')); };
