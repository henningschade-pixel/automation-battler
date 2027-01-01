// Alle Spielwerte des neuen Spiels. Außerhalb dieser Datei stehen keine Zahlen zum Spielgleichgewicht.

/**
 * Farben als Ware und als Anstrich eines Viertels (0 = ungefärbt), siehe sim/formen.ts.
 * Rot, Blau und Gelb sind Grundfarben aus Vorkommen, färben direkt und mischen subtraktiv wie im Malkasten (Henning, 25.12.2026).
 */
export const FARBE = { ohne: 0, rot: 1, blau: 2, gelb: 3, violett: 4, orange: 5, gruen: 6 } as const;
/** Mischer: diese zwei Grundfarben ergeben die dritte Zahl; zweimal dieselbe Farbe bleibt, wie sie ist */
export const MISCHUNGEN = [
  [FARBE.rot, FARBE.blau, FARBE.violett],
  [FARBE.rot, FARBE.gelb, FARBE.orange],
  [FARBE.blau, FARBE.gelb, FARBE.gruen],
] as const;

/**
 * Die fünf Zielformen. Jede entsteht aus der vorigen (ab Stufe 3 enthält sie diese vollständig). Stufe n steht an Index n - 1.
 * wert: Forschungspunkte im Vortex und zugleich die Durchsetzung am Frontposten (Henning). Das Eroberungstempo hängt nicht davon ab.
 */
export const STUFEN = [
  { form: 'CuCuCuCu', wert: 1 },
  { form: 'CuCu----', wert: 2 },
  { form: 'CuCuRuRu', wert: 4 },
  { form: 'CrCrRrRr', wert: 8 },
  { form: 'CrCrRrRr:SoSoSoSo', wert: 16 },
] as const;

export const TICKS_PRO_SEKUNDE = 20;

/** Ticks je Feld auf dem Band, je Tempostufe: 60, 75, 100, 120, 150 Stück je Minute */
export const BAND_TICKS = [20, 16, 12, 10, 8] as const;
/** Maschinentempo: so viel Prozent schneller je Forschungsschritt */
export const MASCHINEN_PLUS = 25;
/** Extraktoren haben ein eigenes Upgrade: nur so ändert sich das Verhältnis Extraktor zu Maschine (Henning) */
export const FOERDER_PLUS = 25;

/**
 * Gebäude: breit = Felder quer zur Blickrichtung (bzw. Kantenlänge beim Vortex), takt in Ticks.
 * Maschinen sind langsamer als das Band (60 je Minute) und verschieden schnell. Henning: unten passen die Raten
 * einfach (1 Extraktor versorgt 2 Zerschneider, 2 Zerschneider 1 Rotor), oben 3:2 (2 Zerschneider auf 3 Stapler-Eingänge).
 * Je Minute, und wie viele ein volles Band braucht: Extraktor 30 (2), Zerschneider 15 (4), Rotor 30 (2),
 * Stapler 10 (6), Färber 10 (6), Mischer 30 (2).
 */
export const GEBAEUDE = {
  extraktor: { breit: 1, takt: 40 },
  band: { breit: 1, takt: 0 },
  verteiler: { breit: 1, takt: 0 },
  untergrund: { breit: 1, takt: 0 },
  muell: { breit: 1, takt: 0 },
  zerschneider: { breit: 2, takt: 80 },
  rotor: { breit: 1, takt: 40 },
  stapler: { breit: 2, takt: 120 },
  faerber: { breit: 2, takt: 120 },
  vortex: { breit: 3, takt: 0 },
  posten: { breit: 3, takt: 0 },
  filter: { breit: 1, takt: 0 },
  mischer: { breit: 2, takt: 40 }, // 30/min: einer versorgt anderthalb Färber (3:2). Neue Gebäude hinten anhängen: die Reihenfolge geht in die Prüfsumme ein
} as const;

/**
 * Spieloption Raten (Stück je Minute bei Grundtempo, für alle Seiten gleich): „Zufällig“ zieht je Partie einen Wert je
 * Art, bei „Manuell“ wählt man ihn selbst aus derselben Liste. Alle sind Vielfache von 5 und teilen die 60 eines Bandes, damit die Verhältnisse rechenbar bleiben
 * (Henning: gemeinsame Teile). farbe: so viele Stücke Farbe braucht der Färber je Form.
 */
export const ZUFALLSRATEN = {
  extraktor: [15, 20, 30],
  zerschneider: [10, 15, 20, 30],
  rotor: [15, 20, 30],
  stapler: [10, 15, 20],
  faerber: [10, 15],
  mischer: [20, 30],
  farbe: [1, 2, 3],
} as const;

/** so viele Stücke je Takt braucht ein Eingang (links, rechts), wenn nicht 1: der Färber braucht 2 Farbe je Form (Henning: ungleiche Raten) */
export const EINGANG_MENGE: Partial<Record<keyof typeof GEBAEUDE, readonly number[]>> = { faerber: [1, 2] };

/** längster Weg eines Untergrunds in Feldern, ohne die beiden Schächte, je Ausbauschritt (FORSCHUNG.tunnel) */
export const UNTERGRUND_LAENGE = [0, 1, 2, 3, 4] as const; // 0: am Anfang gibt es keine Brücken (Henning)

/** Ringgraben aus Löchern um ein Quadrat von innen × innen Feldern mit der Mitte (x, y): nur eine Brücke über graben Felder kommt hinein */
function graben(x: number, y: number, innen: number, breit: number) {
  const a = (innen - 1) / 2 + breit, aussen = 2 * a + 1;
  return [
    { x: x - a, y: y - a, b: aussen, h: breit }, { x: x - a, y: y + a - breit + 1, b: aussen, h: breit },
    { x: x - a, y: y - a + breit, b: breit, h: innen }, { x: x + a - breit + 1, y: y - a + breit, b: breit, h: innen },
  ];
}

/**
 * Karte. Alles gilt für Seite 0; Seite 1 ist um 180° gedreht.
 * Der Vortex liegt genau auf einer Gebietszone (Vielfache von 3).
 */
export const KARTE = {
  breite: 192,
  hoehe: 120,
  vortex: { x: 24, y: 57 },
  // Die Vorkommen bilden eine Pyramide (Henning: auf hohen Stufen soll sich mehr als ein Ausgang rechnerisch nicht
  // lohnen, ohne feste Obergrenze). Jedes Stück braucht seinen Rohstoff, und auf ein Vorkommen passen höchstens so
  // viele Extraktoren: Grundformen gut 30 (8 Bänder), nahe Farbe 13 (3 Bänder), Farbe an der Mittellinie 10
  // (2 Bänder), Kartenmitte 4 (1 Band: genau ein Ausgang für Stufe 5, solange man dem Gegner keines abnimmt).
  vorkommen: [
    // Nur die erste Grundform liegt rein und im Startgebiet, sonst gibt es Mischformen (sim/misch.ts)
    // viele kleine Mischfelder: verschiedene Formen, verschiedene Wege zum Zuschneiden (Henning, 26.12.2026).
    // Sie liegen weit verteilt außerhalb des Startgebiets: wer sie will, muss expandieren (Henning, 27.12.2026)
    { ware: 'CuCuCuCu', x: 14.5, y: 47.5, r: 1 }, // genau 4 Felder (Henning, 27.12.2026)
    // Weitere reine Grundform zwischen Start und Mitte: wer sich ausdehnt, fördert mehr (Henning, 01.01.2027; Lage von Claude)
    { ware: 'CuCuCuCu', x: 42, y: 40, r: 1.5 },
    { ware: 'CuCuCuCu', x: 70, y: 92, r: 1.5 },
    { ware: 'misch1', x: 25, y: 29, r: 2 },
    { ware: 'misch2', x: 4, y: 78, r: 2 },
    { ware: 'misch3', x: 44, y: 81, r: 2 },
    { ware: 'misch4', x: 65, y: 37, r: 2 },
    { ware: 'misch5', x: 70, y: 66, r: 2 },
    { ware: 'misch6', x: 25, y: 104, r: 2 },
    { ware: 'rot', x: 58, y: 31, r: 2.5 }, // eigene Hälfte, schon an der Front: wer Stufe 3 will, muss hinaus
    { ware: 'blau', x: 84, y: 20, r: 2 }, // nahe der Mittellinie
    { ware: 'SuSuSuSu', x: 89, y: 52, r: 1 }, // Kartenmitte
    { ware: 'gelb', x: 89, y: 68, r: 1 },
    // Inseln (Henning): ein zweites, lohnendes Vorkommen, das erst ausgebaute Brücken erschließen
    { ware: 'rot', x: 46, y: 102, r: 2.5 },
    { ware: 'blau', x: 80, y: 102, r: 2.5 },
  ],
  // Türme (linke obere Ecke einer Zone): auf der Mittellinie, von beiden Basen gleich weit
  tuerme: [{ x: 93, y: 30 }],
  // Siegpunkte (linke obere Ecke einer Zone), nur im Modus Capture
  punkte: [{ x: 63, y: 57 }, { x: 93, y: 9 }, { x: 93, y: 57 }],
  // Unbebaubare Löcher (Rechtecke der Hälfte von Seite 0, b/h = Breite/Höhe). Zwei Felder und mehr:
  // erst eine ausgebaute Brücke kommt hinüber. Um die beiden Riegel geht es außen herum, um die Gräben der Inseln nicht.
  loecher: [
    { x: 54, y: 42, b: 2, h: 36 }, // vor der Basis, kürzt den Weg in die Mitte
    { x: 72, y: 6, b: 2, h: 27 }, // vor dem blauen Vorkommen
    ...graben(46, 102, 9, 2), // Insel mit der nahen Farbe: ein Brücken-Ausbau
    ...graben(80, 102, 9, 3), // Insel mit der zweiten Farbe: zwei Ausbauten
  ],
} as const;

/** höchstens so viele Spieler in einer Partie */
export const MAX_SPIELER = 4;

/**
 * Karte für drei und vier Spieler. Alles gilt für Platz 0 (links oben); Platz 1, 2 und 3 sind um je 90° im
 * Uhrzeigersinn weitergedreht. vortex.front: Richtung, in die der erste Eingang zeigt.
 */
export const KARTE4 = {
  breite: 180,
  hoehe: 180,
  vortex: { x: 33, y: 36, front: 0 },
  vorkommen: [
    { ware: 'CuCuCuCu', x: 20.5, y: 36.5, r: 1 }, // genau 4 Felder
    { ware: 'CuCuCuCu', x: 52, y: 24, r: 1.5 }, // weitere reine Grundform wie in der Karte für zwei
    { ware: 'CuCuCuCu', x: 62, y: 48, r: 1.5 },
    { ware: 'misch1', x: 4, y: 50, r: 2 },
    { ware: 'misch2', x: 34, y: 4, r: 2 },
    { ware: 'misch3', x: 4, y: 17, r: 2 },
    { ware: 'misch4', x: 67, y: 6, r: 2 },
    { ware: 'misch5', x: 42, y: 82, r: 2 },
    { ware: 'misch6', x: 80, y: 37, r: 2 },
    { ware: 'rot', x: 66, y: 20, r: 2.5 },
    { ware: 'blau', x: 84, y: 45, r: 2 }, // an der Grenze zum Nachbarn
    { ware: 'SuSuSuSu', x: 76, y: 76, r: 1 }, // zur Kartenmitte hin
    { ware: 'gelb', x: 81, y: 66, r: 1 },
    { ware: 'rot', x: 22, y: 74, r: 2.5 }, // Inseln wie in der Karte für zwei
    { ware: 'blau', x: 56, y: 84, r: 2.5 },
  ],
  tuerme: [{ x: 87, y: 33 }], // zwischen je zwei Nachbarn
  punkte: [{ x: 87, y: 57 }], // nur im Modus Capture
  loecher: [
    { x: 58, y: 58, b: 2, h: 20 }, // vor der Basis, Richtung Mitte
    { x: 60, y: 58, b: 18, h: 2 },
    ...graben(22, 74, 9, 2),
    ...graben(56, 84, 9, 3),
  ],
} as const;

/** Grenzen für eigene Karten aus dem Map-Designer, Maße in Feldern (Vielfache von GEBIET.zone) */
export const KARTEN_GRENZEN = {
  breite: { von: 48, bis: 240 },
  hoehe: { von: 36, bis: 180 },
  vortexRand: 3, // so viel Platz bleibt zwischen Vortex und Kartenrand
  vortexAbstand: 30, // Felder zwischen den Vortex-Mitten, sonst überlappen die Startgebiete
  tuerme: 8, // höchstens so viele Türme je Karte
  punkte: 13, // höchstens so viele Siegpunkte je Karte
} as const;

/** Gebiet in Zonen zu zone × zone Feldern; Besitzwert von -max (Seite 1) bis +max (Seite 0) */
export const GEBIET = {
  zone: 3,
  max: 1000,
  kritisch: 600, // ab diesem Wert wechselt eine Zone den Besitzer
  startRadius: 18, // um den Vortex, in Feldern (Henning, 27.12.2026: enger)
  alle: 5, // Ticks zwischen zwei Verrechnungen
  // Besitzwert je Verrechnung für den im Vorteil: eine freie Zone fällt nach 15 s, eine gegnerische nach 40 s (Wert von Claude)
  tempo: 10,
  // % des eigenen Drucks, der im eigenen Gebiet zählt. Unter 100 wechselte eine gleich stark bedrängte Zone ständig hin und her
  verteidigung: 100,
} as const;

/**
 * Türme stehen neutral auf der Karte und füllen eine Zone. Wem die Zone gehört, dem gehört der Turm: er schwächt den
 * Druck aller Gegner im Umkreis, drückt selbst nicht und trägt keine Gebäude. radius: Felder um die Turmmitte;
 * rest: % des gegnerischen Drucks, die dort bleiben (mehrere Türme zählen nicht doppelt).
 */
export const TURM = { radius: 18, rest: 70 } as const;

/**
 * Feste Gebäude der Karte (Türme, Siegpunkte) wechseln nicht sofort mit dem Gebiet: wem die Zone gehört, der muss sie
 * so lange halten, bis das Gebäude übernommen ist (Henning, 26.12.2026; Dauer von Claude). Verliert er die Zone
 * vorher, läuft der Fortschritt im selben Tempo zurück.
 */
export const UEBERNAHME = { dauer: 30 * TICKS_PRO_SEKUNDE } as const;

/**
 * zerstoerung: nur der gefallene Vortex; zeit: nach wert Minuten entscheidet das Gebiet; gebiet: wer wert % der Karte hält;
 * capture: wer wert Siegpunkte hält (0 = mehr als die Hälfte der Punkte auf der Karte)
 */
export interface Sieg { art: 'zerstoerung' | 'zeit' | 'gebiet' | 'capture'; wert: number }
export const SIEG: Sieg = { art: 'zeit', wert: 40 };

/**
 * Die Front (Henning, 01.01.2027): wer in einer Zone im Druckvorteil ist (Stückzahl × Stufenwert), nimmt sie ein,
 * immer im selben Tempo (GEBIET.tempo), egal wie groß der Vorsprung ist; siehe sim/gebiet.ts.
 * staerke: Druck bei einer Form alle `takt` Ticks (20 je Minute), ein volles Band also 96 Punkte (Wert von Claude).
 * halbwert: Felder, nach denen er halb so stark ist; nach außen fällt er invers-quadratisch, halbwert² / (halbwert² + Abstand²).
 * Der Posten nimmt wie der Vortex alles an und hat keinen Wirkradius (Henning, 29.12.2026).
 * mittel: über so viele Ticks wird die Anlieferung geglättet.
 */
export const FRONTPOSTEN = { staerke: 32, halbwert: 7, takt: 3 * TICKS_PRO_SEKUNDE, mittel: 15 * TICKS_PRO_SEKUNDE, aufbau: 45 * TICKS_PRO_SEKUNDE } as const;
/** zählt für Tempo und Durchsetzung gleich; mit den Posten verdoppelt (Wert von Claude) */
export const VORTEX_DRUCK = { staerke: 10, halbwert: 4 } as const;
/** Übungsgegner: so viele Formen je takt bringt ein Posten je Stufe (Stufe 1: eine halbe, Stufe 5: zweieinhalb) */
export const UEBUNG_MENGE = 0.5;

export type Forschung = 'stufe' | 'posten' | 'band' | 'foerderung' | 'maschine' | 'tunnel';
/**
 * Kosten je Schritt in Forschungspunkten. Jeder Pfad hat wie die Formen fünf Stufen: Start und vier Käufe (Henning); nur posten steigt einzeln und beginnt bei 0.
 * stufe: Schritt 1 schaltet Stufe 2 frei; posten: je Schritt ein Frontposten mehr, siehe POSTEN_MAX (Henning, 27.12.2026; Preise von Claude)
 */
export const FORSCHUNG: Record<Forschung, readonly number[]> = {
  stufe: [50, 150, 400, 800],
  posten: [10, 25, 50, 150, 200, 250, 300, 400, 600, 950],
  band: [100, 250, 500, 1000],
  foerderung: [100, 250, 500, 1000],
  maschine: [100, 250, 500, 1000],
  tunnel: [25, 50, 200, 600],
};
/**
 * Nachweis je Schritt zusätzlich zu den Punkten (Henning, 01.01.2027: höhere Forschung praktisch nur mit höheren
 * Formen): so viele Stück der Stufe (oder höher) muss man insgesamt in den Vortex geliefert haben. Sie werden nicht
 * verbraucht. null = nur Punkte. Werte von Claude.
 */
export type Nachweis = readonly [stufe: number, stueck: number] | null;
const TEMPO_NACHWEIS: readonly Nachweis[] = [null, [2, 50], [3, 50], [4, 50]];
export const NACHWEIS: Record<Forschung, readonly Nachweis[]> = {
  stufe: [null, [2, 100], [3, 150], [4, 200]],
  posten: [null, null, null, [2, 50], [2, 50], [3, 50], [3, 50], [4, 50], [4, 50], [5, 50]],
  band: TEMPO_NACHWEIS,
  foerderung: TEMPO_NACHWEIS,
  maschine: TEMPO_NACHWEIS,
  tunnel: TEMPO_NACHWEIS,
};
/** so viele Frontposten darf eine Seite je Forschungsschritt haben */
export const POSTEN_MAX = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
/**
 * Die vier Eingänge des Vortex, je Seite einer in der Mitte, alle von Anfang an offen (Henning):
 * [Seite, Randfeld 0..2 im Uhrzeigersinn], für Seite 0 (Seite 0 = Osten, also zur Front). Der erste zeigt zur Front.
 */
export const VORTEX_PLAETZE = [[0, 1], [3, 1], [1, 1], [2, 1]] as const;
/** Je Stufe ein neues Gerät (Henning): ab welcher Stufe es gebaut werden kann. Ohne Eintrag (Rotor, Henning 31.12.2026): von Anfang an */
export const AB_STUFE: Partial<Record<keyof typeof GEBAEUDE, number>> = { zerschneider: 2, stapler: 3, faerber: 4, mischer: 5 };
/**
 * Übungsgegner: feste Frontposten, die nach Zeitplan dazukommen und stärker werden.
 * Lagen wie für Seite 0 angegeben und um 180° gedreht. Ein Posten entsteht nur auf Gebiet, das dem Gegner gehört.
 */
export const UEBUNG = [
  { minute: 2, stufe: 1, neu: [{ x: 38, y: 57 }] },
  { minute: 7, stufe: 1, neu: [{ x: 34, y: 45 }, { x: 34, y: 69 }] },
  { minute: 11, stufe: 2, neu: [] },
  { minute: 14, stufe: 2, neu: [{ x: 50, y: 57 }] },
  { minute: 19, stufe: 3, neu: [{ x: 45, y: 36 }, { x: 45, y: 78 }] },
  { minute: 25, stufe: 4, neu: [{ x: 62, y: 57 }] },
  { minute: 31, stufe: 5, neu: [{ x: 60, y: 39 }, { x: 60, y: 75 }] },
] as const;

/**
 * Missionen (Henning, 25./26.12.2026): fünf befristete Wettrennen um Formen außerhalb der Stufenfolge, jede in genau
 * 4 Schritten. Erst wenn alle den Stapler haben; welche Geräte sie braucht, richtet sich nach der niedrigsten Stufe,
 * die ein Spieler erforscht hat. Alle Missionen gelten gleich.
 * erste: frühester Start; laufzeit: so lange ist eine offen; pause: Ticks bis zur nächsten, nachdem eine verfallen ist
 * oder der Boost des Siegers endet (Henning: nie während des Boosts); stueck: so viele an den Vortex; boost: Prozent
 * schneller für Extraktoren, Bänder und Maschinen des Siegerteams, dauer: so lange
 */
export const MISSION = {
  anzahl: 5,
  erste: 4 * 60 * TICKS_PRO_SEKUNDE,
  stufen: { min: 3, max: 5 },
  laufzeit: 8 * 60 * TICKS_PRO_SEKUNDE,
  pause: 60 * TICKS_PRO_SEKUNDE,
  stueck: 25,
  boost: 50,
  dauer: 60 * TICKS_PRO_SEKUNDE,
} as const;

/** so viele gleiche Maschinen stellt die KI nebeneinander, der erste passende Wert zählt, aber nie mehr, als ein Band trägt */
export const KI_BREITEN = [4, 2, 1] as const;
/** KI-Profile. linien: höchstens so viele Fertigungslinien; vortexLinien: so viele davon liefern zuerst in den Vortex, die nächsten an Frontposten; angriffAb: erst ab dieser Stufe drängt sie über die Mitte hinaus */
export const KI_PROFILE = {
  normal: { name: 'Normal', linien: 3, vortexLinien: 1, angriffAb: 5, reihenfolge: ['posten', 'posten', 'posten', 'tunnel', 'stufe', 'stufe', 'posten', 'posten', 'maschine', 'posten', 'posten', 'stufe', 'stufe', 'posten', 'posten', 'posten', 'foerderung', 'foerderung', 'maschine'] },
  aggressiv: { name: 'Aggressiv', linien: 3, vortexLinien: 1, angriffAb: 4, reihenfolge: ['posten', 'posten', 'posten', 'tunnel', 'stufe', 'stufe', 'posten', 'posten', 'maschine', 'posten', 'posten', 'stufe', 'stufe', 'posten', 'posten', 'posten', 'foerderung'] },
  oekonom: { name: 'Ökonom', linien: 3, vortexLinien: 2, angriffAb: 5, reihenfolge: ['posten', 'posten', 'posten', 'tunnel', 'stufe', 'stufe', 'posten', 'posten', 'maschine', 'posten', 'posten', 'stufe', 'stufe', 'foerderung', 'band', 'posten', 'posten', 'posten', 'band'] },
} as const;
export type Profil = keyof typeof KI_PROFILE;
