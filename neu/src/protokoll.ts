import type { Sieg } from './config';
// Nachrichten zwischen Anzeige und Simulation (Web Worker)
import type { Forschung, Profil } from './config';
import type { Eintrag, Rahmen } from './net/gleichlauf';
import type { Landkarte } from './sim/landkarte';
import type { Art } from './sim/raster';
import type { Satz } from './sim/satz';
import type { Befehl } from './sim/sim';

export type AnWorker =
  | { t: 'befehl'; c: Befehl }
  | { t: 'tempo'; v: number } // 0 = Pause
  | { t: 'info'; id: number } // Gebäude unter der Infokarte, 0 = keins
  | { t: 'neu'; seed: number; lasttest?: boolean; blau: Spieler; rot: Gegner; sieg?: Sieg; karte?: Landkarte }
  // Online-Partie
  | { t: 'netz'; rolle: 'gastgeber' | 'gast'; seed: number; log: Eintrag[]; upTo: number; tempo: number; da: boolean; sieg?: Sieg; karte?: Landkarte }
  | { t: 'rahmen'; rahmen: Rahmen } // beim Gast: vom Gastgeber
  | { t: 'fern'; c: unknown } // beim Gastgeber: Befehl des Gasts
  | { t: 'da'; da: boolean }; // beim Gastgeber: ist der Mitspieler verbunden?

export type Spieler = 'mensch' | Profil;
export type Gegner = 'uebung' | Profil;

export interface BauBild {
  id: number;
  art: Art;
  p: number;
  x: number;
  y: number;
  dir: number;
  spiegel: boolean;
  filter: number;
  felder: number[];
  eingaenge?: { f: number; d: number }[]; // Vortex: freigeschaltete Eingänge
  einstieg: boolean;
  partner: number;
  weg: number[];
}

/** Maschinenzustand: 0 arbeitet, 1 Ausgang voll, 2 Eingang fehlt */
export type Lage = 0 | 1 | 2;

export interface InfoBild {
  id: number;
  art: Art;
  spiegel: boolean;
  filter?: number; // Filter: durchgelassene Ware, 0 = Zielformen
  ware: number;
  wartet: boolean;
  ein: number[];
  aus: number[];
  arbeit: number[];
  laeuft: boolean;
  anteil: number; // Fortschritt des laufenden Takts, 0..1
  auslastung: number; // Prozent der letzten 30 s
  unterwegs: number; // Untergrund
  vorkommen: number;
  vorrat: number[]; // Frontposten: wartende Stufen
  kraft: number; // Druckfaktor der laufenden Form
  aufbau: number; // Prozent
}

/** Zahlen nach der Partie, je Seite [Blau, Rot] */
export interface Auswertung {
  geliefert: number[][]; // an den Vortex, je Stufe
  forschung: Record<Forschung, number>[];
  posten: number[];
  zonen: number[];
  verlauf: [tick: number, blau: number, rot: number][]; // Gebiet in Zonen
}

export type VonWorker =
  | { t: 'rahmen'; gen: number; rahmen: Rahmen } // Gastgeber: an den Gast weitergeben
  | { t: 'abweichung'; gen: number }
  | { t: 'karte'; breite: number; hoehe: number; vorkommen: number[]; loch: Uint8Array; vortex: { x: number; y: number; front: number }[]; satz: Satz }
  | { t: 'bauten'; liste: BauBild[] }
  | {
      t: 'stand';
      tick: number;
      tempo: number;
      waren: Float64Array; // je drei: Gebäude-ID, Ware, Ticks auf dem Feld; negativ: verlässt den Filter zur Seite
      takt: number; // Ticks je Bandfeld
      unterwegs: number[]; // Ware im Untergrund, je drei: Einstieg-ID, Ware, Anteil des Wegs (0 bis 1)
      lagen: [id: number, lage: Lage][];
      punkte: number;
      geliefert: number[];
      info: InfoBild | null;
      herr: number[]; // Besitzer je Zone
      wert: number[];
      forschung: Record<Forschung, number>;
      stufe: number;
      posten: number;
      warnungen: number[]; // Felder, auf denen eine Form nicht angenommen wird
      sieger: number; // -1 = läuft
      grund: '' | 'vortex' | 'zeit' | 'gebiet';
      sieg: Sieg;
      ich: number; // eigene Seite
      auswertung: Auswertung | null; // erst nach Spielende
    };
