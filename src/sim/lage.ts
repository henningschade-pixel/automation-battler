// Liest den Zustand aus, damit die Anzeige erklären kann, was steht und warum. Ändert nichts.
import type { Bau } from './sim';

const EINGAENGE: Partial<Record<Bau['art'], number>> = { zerschneider: 1, rotor: 1, stapler: 2, faerber: 2, mischer: 2 };
export const eingaenge = (art: Bau['art']) => EINGAENGE[art] ?? 0;
export const istMaschine = (art: Bau['art']) => art === 'extraktor' || art in EINGAENGE;
export const lage = (b: Bau): 0 | 1 | 2 => (b.art === 'posten' ? (b.kraft || b.uebung ? 0 : 2) : b.laeuft ? 0 : b.aus[0] || b.aus[1] ? 1 : 2);
