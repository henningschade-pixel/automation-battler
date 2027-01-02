import type { Sieg } from './config';
// Nachrichten zwischen Anzeige und Simulation (Web Worker)
import type { Forschung, Profil } from './config';
import type { Eintrag, Rahmen } from './net/gleichlauf';
import type { Aufstellung } from './net/lobby';
import type { Landkarte } from './sim/landkarte';
import type { Art } from './sim/raster';
import type { StandInfo } from './spielstand';
import type { Satz } from './sim/satz';
import type { Erfolg, Messpunkt } from './statistik';
import type { Befehl } from './sim/sim';
import type { Weiche } from './sim/weiche';
import type { RatenOption, Werte } from './sim/werte';

export type AnWorker =
  | { t: 'befehl'; c: Befehl }
  | { t: 'tempo'; v: number } // 0 = Pause
  | { t: 'info'; id: number } // Gebäude unter der Infokarte, 0 = keins
  | { t: 'neu'; seed: number; lasttest?: boolean; blau: Spieler; rot: Gegner; sieg?: Sieg; karte?: Landkarte; raten?: RatenOption; sichern?: boolean }
  | { t: 'sichern' } // sofort speichern, etwa wenn der Tab verdeckt wird
  | { t: 'laden' } // den gespeicherten Stand fortsetzen
  // Online-Partie
  | { t: 'netz'; rolle: 'gastgeber' | 'gast'; seed: number; log: Eintrag[]; upTo: number; tempo: number; sieg?: Sieg; karte?: Landkarte; wer: Aufstellung; ich: number; mitglied: number; fehlt: number[]; zuschauer: boolean; raten?: RatenOption }
  | { t: 'rahmen'; rahmen: Rahmen } // beim Gast: vom Gastgeber
  | { t: 'fern'; c: unknown; p: number; wer: number } // beim Gastgeber: Befehl eines Gasts
  | { t: 'da'; fehlt: number[] } // beim Gastgeber: Plätze, deren Mensch gerade nicht verbunden ist
  | { t: 'uebernahme'; p: number } // beim Gastgeber: die KI spielt für diesen Platz weiter
  | { t: 'gibFrei'; p: number; wer: number }; // beim Gastgeber: Sperren eines Ausgeschiedenen aufheben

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
  weiche?: Weiche; // nur Filter
  felder: number[];
  eingaenge?: { f: number; d: number }[]; // Vortex und Frontposten: ihre Eingänge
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
  weiche?: Weiche; // nur Filter
  ware: number;
  wartet: boolean;
  ein: number[];
  gesammelt: number; // Stücke am Eingang, der mehrere braucht
  aus: number[];
  arbeit: number[];
  laeuft: boolean;
  anteil: number; // Fortschritt des laufenden Takts, 0..1
  auslastung: number; // Prozent der letzten 30 s
  unterwegs: number; // Untergrund
  vorkommen: number;
  vorrat: number[]; // Frontposten: wartende Stufen
  kraft: number; // Druckfaktor der laufenden Form
  stueck: number; // Frontposten: Anlieferung je Minute
  wert: number; // Frontposten: mittlerer Stufenwert der Anlieferung
  aufbau: number; // Prozent
}

/** Zahlen nach der Partie, je Spieler; zonen, verlauf und missionen je Team 0..3 */
export interface Auswertung {
  geliefert: number[][]; // an den Vortex, je Stufe
  forschung: Record<Forschung, number>[];
  posten: number[];
  zonen: number[];
  verlauf: Messpunkt[];
  missionen: Erfolg[]; // die gewonnenen
  verdient: number[]; // Forschungspunkte, auch die aus Missionen
  felder: number; // Zonen auf der Karte
}

export type VonWorker =
  | { t: 'spielstand'; info: StandInfo | null; unlesbar?: boolean } // was gespeichert ist
  | { t: 'geladen'; rot: Gegner } // Karte, Gebäude und Stand davor sind schon geschickt
  | { t: 'rahmen'; gen: number; rahmen: Rahmen } // Gastgeber: an den Gast weitergeben
  | { t: 'abweichung'; gen: number }
  | { t: 'karte'; werte: Werte; breite: number; hoehe: number; vorkommen: number[]; loch: Uint8Array; tuerme: readonly (readonly [number, number])[]; punkte: readonly (readonly [number, number])[]; vortex: { x: number; y: number; front: number }[]; satz: Satz; teams: number[]; missionen: boolean }
  | { t: 'bauten'; liste: BauBild[] }
  | {
      t: 'stand';
      tick: number;
      tempo: number;
      waren: Float64Array; // je drei: Gebäude-ID, Ware, Ticks auf dem Feld; negativ: verlässt den Filter zur Seite, -1 - (4 * Ticks + Drehung); Verteiler: -1 - (16 * Ticks + 4 * Laufrichtung beim Ankommen + Ausgangsrichtung)
      /** Maschinen mit Inhalt, je neun: ID, Fortschritt (0 bis 1), Fortschritt je Tick, Eingang links, rechts, in Arbeit links, rechts, heraus links, rechts */
      werke: Float64Array;
      verschluckt: number[]; // seit dem letzten Abbild in Müll und Vortex gefallen, je drei: Feld, Laufrichtung, Ware
      takt: number; // Ticks je Bandfeld
      unterwegs: number[]; // Ware im Untergrund, je drei: Einstieg-ID, Ware, Anteil des Wegs (0 bis 1)
      lagen: [id: number, lage: Lage][];
      punkte: number;
      geliefert: number[];
      info: InfoBild | null;
      herr: number[]; // Besitzer (Team + 1) je Zone
      wert: number[];
      anspruch: number[]; // Team + 1, das gerade an der Zone baut
      vorn: number[]; // je Zone: wer im Druckvorteil ist (Team + 1, 0 = Patt), -1 = kein Druck
      stark: number[]; // die beiden stärksten Drücke in Punkten
      schwach: number[];
      lebt: boolean[];
      sperre: Uint8Array; // je Feld: 0 frei, sonst 1 + 8 * Fabrik + wer
      forschung: Record<Forschung, number>;
      stufe: number;
      posten: number;
      warnungen: number[]; // Felder, auf denen eine Form nicht angenommen wird
      sieger: number; // Siegerteam oder UNENTSCHIEDEN, -1 = läuft
      grund: '' | 'vortex' | 'zeit' | 'gebiet' | 'punkte';
      /** Türme, dann Siegpunkte: Besitzer, wer gerade übernimmt (je Team + 1) und Fortschritt in Ticks */
      staetten: [herr: number, anspruch: number, zeit: number][];
      sieg: Sieg;
      ich: number; // eigene Seite
      /** laufende Mission, Boost je Team und wie lange noch (Ticks) */
      auftrag: { nr: number; stufe: number; ware: number; rest: number; stand: number[] } | null;
      boost: number[];
      gewonnen: number[];
      auswertung: Auswertung | null; // erst nach Spielende
    };
