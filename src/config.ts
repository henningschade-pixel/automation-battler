// Alle Spielwerte des neuen Spiels. Außerhalb dieser Datei stehen keine Zahlen zum Spielgleichgewicht.

/** Farben als Ware (1..3) und als Anstrich eines Viertels (0 = ungefärbt), siehe sim/formen.ts */
export const FARBE = { ohne: 0, rot: 1, gruen: 2, blau: 3 } as const;

/** Die fünf Zielformen. Jede enthält die vorige vollständig. Stufe n steht an Index n - 1. */
export const STUFEN = [
  { form: 'CuCu----', druck: 1, punkte: 1 },
  { form: 'CuCuRuRu', druck: 2, punkte: 3 },
  { form: 'CrCrRrRr', druck: 3, punkte: 6 },
  { form: 'CrCrRrRr:--CbCb--', druck: 4, punkte: 12 },
  { form: 'CrCrRrRr:--CbCb--:SgSgSgSg', druck: 5, punkte: 24 },
] as const;

export const TICKS_PRO_SEKUNDE = 20;

/** Ticks je Feld auf dem Band, je Tempostufe: 60, 75, 100, 120 Stück je Minute */
export const BAND_TICKS = [20, 16, 12, 10] as const;
/** Maschinentempo: so viel Prozent schneller je Forschungsschritt */
export const MASCHINEN_PLUS = 25;

/** Gebäude: breit = Felder quer zur Blickrichtung (bzw. Kantenlänge beim Vortex), takt in Ticks */
export const GEBAEUDE = {
  extraktor: { breit: 1, takt: 40 },
  band: { breit: 1, takt: 0 },
  verteiler: { breit: 1, takt: 0 },
  untergrund: { breit: 1, takt: 0 },
  muell: { breit: 1, takt: 0 },
  zerschneider: { breit: 2, takt: 40 },
  rotor: { breit: 1, takt: 20 },
  stapler: { breit: 2, takt: 40 },
  faerber: { breit: 2, takt: 40 },
  vortex: { breit: 3, takt: 0 },
  posten: { breit: 3, takt: 0 },
  filter: { breit: 1, takt: 0 }, // neue Gebäude hinten anhängen: die Reihenfolge geht in die Prüfsumme ein
} as const;

/** längster Weg eines Untergrunds in Feldern, ohne die beiden Schächte, je Ausbauschritt (FORSCHUNG.tunnel) */
export const UNTERGRUND_LAENGE = [1, 2, 3, 4] as const;

/**
 * Karte. Alles gilt für Seite 0; Seite 1 ist um 180° gedreht.
 * Der Vortex liegt genau auf einer Gebietszone (Vielfache von 3).
 */
export const KARTE = {
  breite: 132,
  hoehe: 84,
  vortex: { x: 12, y: 39 },
  vorkommen: [
    { ware: 'CuCuCuCu', x: 7, y: 34, r: 2.3 }, // Grundformen im Hinterland, hinter dem Vortex
    { ware: 'RuRuRuRu', x: 7, y: 46, r: 2.3 },
    { ware: 'rot', x: 43, y: 19, r: 2.5 }, // eigene Hälfte, schon an der Front: wer Stufe 3 will, muss hinaus
    { ware: 'blau', x: 59, y: 13, r: 2.5 }, // nahe der Mittellinie
    { ware: 'SuSuSuSu', x: 61, y: 36, r: 2.3 }, // Kartenmitte
    { ware: 'gruen', x: 61, y: 48, r: 2.3 },
  ],
  // Unbebaubare Löcher (Rechtecke der Hälfte von Seite 0, b/h = Breite/Höhe). Zwei Felder breit:
  // erst eine ausgebaute Brücke kommt hinüber, außen herum geht es immer.
  loecher: [
    { x: 38, y: 28, b: 2, h: 28 }, // vor der Basis, kürzt den Weg in die Mitte
    { x: 50, y: 4, b: 2, h: 21 }, // vor dem blauen Vorkommen
  ],
} as const;

/** höchstens so viele Spieler in einer Partie */
export const MAX_SPIELER = 4;

/**
 * Karte für drei und vier Spieler. Alles gilt für Platz 0 (links oben); Platz 1, 2 und 3 sind um je 90° im
 * Uhrzeigersinn weitergedreht. vortex.front: Richtung, in die der erste Eingang zeigt.
 */
export const KARTE4 = {
  breite: 132,
  hoehe: 132,
  vortex: { x: 21, y: 24, front: 0 },
  vorkommen: [
    { ware: 'CuCuCuCu', x: 14, y: 22, r: 2.3 },
    { ware: 'RuRuRuRu', x: 21, y: 16, r: 2.3 },
    { ware: 'rot', x: 47, y: 14, r: 2.5 },
    { ware: 'blau', x: 61, y: 33, r: 2.5 }, // an der Grenze zum Nachbarn
    { ware: 'SuSuSuSu', x: 55, y: 55, r: 2.3 }, // zur Kartenmitte hin
    { ware: 'gruen', x: 59, y: 48, r: 2.3 },
  ],
  loecher: [
    { x: 37, y: 37, b: 2, h: 16 }, // vor der Basis, Richtung Mitte
    { x: 39, y: 37, b: 14, h: 2 },
  ],
} as const;

/** Grenzen für eigene Karten aus dem Map-Designer, Maße in Feldern (Vielfache von GEBIET.zone) */
export const KARTEN_GRENZEN = {
  breite: { von: 48, bis: 180 },
  hoehe: { von: 36, bis: 132 },
  vortexRand: 3, // so viel Platz bleibt zwischen Vortex und Kartenrand
  vortexAbstand: 30, // Felder zwischen den Vortex-Mitten, sonst überlappen die Startgebiete
} as const;

/** Gebiet in Zonen zu zone × zone Feldern; Besitzwert von -max (Seite 1) bis +max (Seite 0) */
export const GEBIET = {
  zone: 3,
  max: 1000,
  kritisch: 600, // ab diesem Wert wechselt eine Zone den Besitzer
  startRadius: 11, // um den Vortex, in Feldern
  alle: 5, // Ticks zwischen zwei Verrechnungen
  verteidigung: 75, // % des eigenen Drucks, der im eigenen Gebiet zählt
} as const;

/** zerstoerung: nur der gefallene Vortex; zeit: nach wert Minuten entscheidet das Gebiet; gebiet: wer wert % der Karte hält */
export interface Sieg { art: 'zerstoerung' | 'zeit' | 'gebiet'; wert: number }
export const SIEG: Sieg = { art: 'zeit', wert: 40 };

/**
 * staerke: Druck in der Mitte; halbwert: Felder, nach denen er halb so stark ist. Nach außen fällt er invers-quadratisch,
 * halbwert² / (halbwert² + Abstand²), ohne harte Grenze (Henning).
 */
export const FRONTPOSTEN = { staerke: 8, halbwert: 7, vorrat: 4, aufbau: 45 * TICKS_PRO_SEKUNDE } as const;
export const VORTEX_DRUCK = { staerke: 10, halbwert: 4 } as const;
/** Ringe um den Frontposten: dort ist der Druck auf 1/n gefallen. Nur Anzeige */
export const POSTEN_RINGE = [2, 4, 10] as const;

export type Forschung = 'stufe' | 'posten' | 'band' | 'maschine' | 'frontTempo' | 'tunnel' | 'eingang';
/** Kosten je Schritt in Forschungspunkten. stufe: Schritt 1 schaltet Stufe 2 frei; posten: je ein weiterer Frontposten */
export const FORSCHUNG: Record<Forschung, readonly number[]> = {
  stufe: [150, 400, 1100, 2800],
  posten: [80, 160, 250, 350, 450, 600, 900, 1300, 1800],
  band: [200, 800, 2500],
  maschine: [200, 800, 2500],
  frontTempo: [300, 900, 2000, 4000],
  tunnel: [100, 400, 1200],
  eingang: [40, 80, 140, 220, 320, 450, 600, 800],
};
/**
 * Eingänge des Vortex in der Reihenfolge, in der FORSCHUNG.eingang sie freischaltet: [Seite, Randfeld 0..2 im
 * Uhrzeigersinn], für Seite 0 (Seite 0 = Osten, also zur Front).
 */
export const VORTEX_PLAETZE = [[0, 1], [3, 1], [1, 1], [2, 1], [0, 0], [0, 2], [3, 2], [1, 0], [2, 0]] as const;
/**
 * Ticks je verbrauchter Form am Frontposten, je Forschungsschritt (FORSCHUNG.frontTempo): 20, 30, 43, 60, 80 je Minute.
 * Schneller verbrauchen heißt entsprechend mehr Druck. Ein Grundband bringt 60 je Minute: ab Schritt 4 begrenzt es.
 */
export const FRONTPOSTEN_TAKT = [60, 40, 28, 20, 15] as const;
/** ab dieser Stufe darf das Gebäude gebaut werden */
export const AB_STUFE: Partial<Record<keyof typeof GEBAEUDE, number>> = { stapler: 2, faerber: 3 };

/**
 * Übungsgegner: feste Frontposten, die nach Zeitplan dazukommen und stärker werden.
 * Lagen wie für Seite 0 angegeben und um 180° gedreht. Ein Posten entsteht nur auf Gebiet, das dem Gegner gehört.
 */
export const UEBUNG = [
  { minute: 2, stufe: 1, neu: [{ x: 18, y: 39 }] },
  { minute: 7, stufe: 1, neu: [{ x: 17, y: 30 }, { x: 17, y: 48 }] },
  { minute: 11, stufe: 2, neu: [] },
  { minute: 14, stufe: 2, neu: [{ x: 27, y: 39 }] },
  { minute: 19, stufe: 3, neu: [{ x: 26, y: 27 }, { x: 26, y: 51 }] },
  { minute: 25, stufe: 4, neu: [{ x: 35, y: 39 }] },
  { minute: 31, stufe: 5, neu: [{ x: 34, y: 27 }, { x: 34, y: 51 }] },
] as const;

/** so viele zusätzliche Vortex-Eingänge erforscht die KI außer der Reihe, wenn ihre Linien keinen Platz finden */
export const KI_EINGAENGE = 5;
/** KI-Profile. linien: höchstens so viele Fertigungslinien; vortexLinien: so viele davon liefern in den Vortex; angriffAb: erst ab dieser Stufe drängt sie über die Mitte hinaus */
export const KI_PROFILE = {
  normal: { name: 'Normal', linien: 6, vortexLinien: 6, angriffAb: 5, reihenfolge: ['posten', 'stufe', 'eingang', 'tunnel', 'posten', 'stufe', 'posten', 'posten', 'stufe', 'maschine', 'eingang', 'stufe', 'posten', 'maschine', 'eingang', 'posten', 'frontTempo'] },
  aggressiv: { name: 'Aggressiv', linien: 6, vortexLinien: 6, angriffAb: 4, reihenfolge: ['posten', 'posten', 'stufe', 'eingang', 'tunnel', 'posten', 'stufe', 'posten', 'posten', 'stufe', 'maschine', 'eingang', 'stufe', 'frontTempo', 'posten', 'frontTempo'] },
  oekonom: { name: 'Ökonom', linien: 7, vortexLinien: 7, angriffAb: 5, reihenfolge: ['posten', 'eingang', 'tunnel', 'stufe', 'stufe', 'posten', 'stufe', 'maschine', 'eingang', 'stufe', 'posten', 'band', 'posten', 'band', 'posten'] },
} as const;
export type Profil = keyof typeof KI_PROFILE;
