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
} as const;

/** längster Weg eines Untergrunds in Feldern, ohne die beiden Schächte */
export const UNTERGRUND_MAX = 40;

/**
 * Karte. Alles gilt für Seite 0; Seite 1 ist um 180° gedreht.
 * Der Vortex liegt genau auf einer Gebietszone (Vielfache von 3).
 */
export const KARTE = {
  breite: 96,
  hoehe: 60,
  vortex: { x: 9, y: 27 },
  vorkommen: [
    { ware: 'CuCuCuCu', x: 10, y: 21, r: 2.3 }, // an der Basis
    { ware: 'RuRuRuRu', x: 10, y: 36, r: 2.3 },
    { ware: 'rot', x: 24, y: 14, r: 2.5 }, // eigene Hälfte, außerhalb des Startgebiets
    { ware: 'blau', x: 43, y: 10, r: 2.5 }, // nahe der Mittellinie
    { ware: 'SuSuSuSu', x: 44, y: 26, r: 2.3 }, // Kartenmitte
    { ware: 'gruen', x: 44, y: 34, r: 2.3 },
  ],
} as const;
