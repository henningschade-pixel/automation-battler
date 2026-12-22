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
