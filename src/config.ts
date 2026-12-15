// Alle Spielwerte an einem Ort. Zum Balancing hier ändern, dann neu bauen.
// Zeiten in Ticks (20 Ticks = 1 Sekunde). Kette nach dem Kettenplaner-Beispiel "Vier-Stoff-Kette".

const s = (sec: number) => Math.round(sec * 20); // Sekunden -> Ticks

// ---------- Stoffe ----------
// fuel: Druckfaktor, wenn der Stoff in einem Druckgebäude verbrannt wird (0 = kein Brennstoff)
export const ITEMS = [
  { key: 'none', name: '', color: 0x000000, fuel: 0, raw: false },
  { key: 'ore', name: 'Erz', color: 0xa99a88, fuel: 0, raw: true }, // 1
  { key: 'crystal', name: 'Kristall', color: 0x6fd0ff, fuel: 0, raw: true }, // 2
  { key: 'coal', name: 'Kohle', color: 0x2e2e2e, fuel: 0, raw: true }, // 3
  { key: 'uranite', name: 'Uranit', color: 0x8ee04e, fuel: 0, raw: true }, // 4
  { key: 'barren', name: 'Barren', color: 0xe3a15a, fuel: 1, raw: false }, // 5
  { key: 'dust', name: 'Kristallstaub', color: 0xb7e6ff, fuel: 0, raw: false }, // 6
  { key: 'coke', name: 'Koks', color: 0x7a5a42, fuel: 0, raw: false }, // 7
  { key: 'steel', name: 'Stahl', color: 0x8ea3b5, fuel: 3, raw: false }, // 8
  { key: 'lens', name: 'Linse', color: 0x19c6c6, fuel: 0, raw: false }, // 9
  { key: 'rod', name: 'Brennstab', color: 0xf0c020, fuel: 6, raw: false }, // 10
  { key: 'focus', name: 'Fokuskern', color: 0xff4f6a, fuel: 16, raw: false }, // 11
];
export const ITEM = Object.fromEntries(ITEMS.map((it, i) => [it.key, i])) as Record<string, number>;
export const ITEM_NAME = ITEMS.map((it) => it.name);
export const N_ITEMS = ITEMS.length;

// ---------- Verarbeitung ----------
// time: Taktzeit; input/output: Menge je Takt; tech: nötige Forschung zum Bauen
export const RECIPES = {
  smelter: { name: 'Schmelze', short: 'Schmelze', n: 3, time: s(1), input: { [ITEM.ore]: 1 }, output: [ITEM.barren, 1], tech: '' },
  mill: { name: 'Mühle', short: 'Mühle', n: 2, time: s(2), input: { [ITEM.crystal]: 1 }, output: [ITEM.dust, 2], tech: '' },
  coker: { name: 'Kokerei', short: 'Kokerei', n: 3, time: s(2), input: { [ITEM.coal]: 2 }, output: [ITEM.coke, 1], tech: '' },
  furnace: { name: 'Hochofen', short: 'Hochofen', n: 4, time: s(3), input: { [ITEM.barren]: 2, [ITEM.coke]: 1 }, output: [ITEM.steel, 1], tech: 'tier2' },
  glassworks: { name: 'Glashütte', short: 'Glas', n: 3, time: s(3), input: { [ITEM.dust]: 3, [ITEM.coke]: 1 }, output: [ITEM.lens, 1], tech: 'tier2' },
  enricher: { name: 'Anreicherung', short: 'Anreich.', n: 4, time: s(4), input: { [ITEM.uranite]: 1, [ITEM.steel]: 1 }, output: [ITEM.rod, 1], tech: 'tier3' },
  reactor: { name: 'Reaktorwerk', short: 'Reaktor', n: 7, time: s(6), input: { [ITEM.lens]: 1, [ITEM.rod]: 1, [ITEM.barren]: 2 }, output: [ITEM.focus, 1], tech: 'tier3' },
} as Record<string, { name: string; short: string; n: number; time: number; input: Record<number, number>; output: number[]; tech: string }>;

// ---------- Druckgebäude ----------
// strength = Druck in der Mitte (mal Druckfaktor des Brennstoffs). Er fällt mit der Entfernung d exponentiell ab: strength * exp(-d / reach).
// reach = Kacheln, nach denen der Druck auf 37 % gesunken ist (nach 2*reach 14 %, nach 3*reach 5 %). Kein harter Rand mehr.
// burnTicks: Brenndauer je Stück; buildTicks: Aufbauzeit, in der der Druck von 0 auf voll hochfährt (nur solange Brennstoff brennt)
export const PRESSURE = {
  outpost: { name: 'Ausleger', n: 3, strength: 8, reach: 7, burnTicks: s(3), cap: 4, buildTicks: s(45), fuels: [ITEM.barren, ITEM.steel, ITEM.rod], tech: '' },
  tower: { name: 'Turm', n: 1, strength: 30, reach: 4, burnTicks: s(2), cap: 4, buildTicks: s(30), fuels: [ITEM.barren, ITEM.steel, ITEM.rod], tech: 'tier2' },
  beacon: { name: 'Leuchtfeuer', n: 7, strength: 8, reach: 9, burnTicks: s(6), cap: 2, buildTicks: s(60), fuels: [ITEM.focus], tech: 'tier3' },
  // Belagerer: zersetzt gegnerischen Besitzanteil bis auf null, nimmt aber nichts ein und schützt nichts.
  // Wirkt nur auf Zonen des Gegners: zieht dort den Besitzanteil unabhängig vom Gegendruck Richtung null und hebt
  // gegnerischen Verteidigungsdruck in Höhe seiner Stärke auf. Sparsam im Verbrauch, weil die Stahlversorgung knapp ist.
  siege: { name: 'Belagerer', n: 3, strength: 16, reach: 5, burnTicks: s(15), cap: 4, buildTicks: s(30), fuels: [ITEM.steel, ITEM.rod, ITEM.focus], tech: 'tier2', erode: true },
} as Record<string, { name: string; n: number; strength: number; reach: number; burnTicks: number; cap: number; buildTicks: number; fuels: number[]; tech: string; erode?: boolean }>;

// Bohrer: Taktzeit je Vorkommen (ein Bohrer fördert, was unter ihm liegt)
export const MINING: Record<number, { time: number; tech: string }> = {
  [ITEM.ore]: { time: s(2), tech: '' },
  [ITEM.crystal]: { time: s(2), tech: '' },
  [ITEM.coal]: { time: s(2), tech: '' },
  [ITEM.uranite]: { time: s(4), tech: 'tier3' },
};

export const CONFIG = {
  seed: 20261213,
  ticksPerSecond: 20,
  matchMinutes: 0, // Zeitlimit in Minuten, danach entscheidet der Gebietsanteil; 0 = aus (Sieg nur über das Haupthaus)
  timeLimitOptions: [0, 15, 30, 45, 60], // Auswahl im Menü

  // Sechseck-Karte: w Spalten, h Zeilen (Zeilenabstand 0,87 Kachelbreiten, also gleiche Fläche wie früher 132 x 78 Quadrate).
  // h muss gerade sein: dann ist die Karte bei einer halben Drehung exakt gleich (beide Seiten fair).
  map: {
    w: 132,
    h: 90,
  },

  territory: {
    max: 1000, // Besitzanteil einer Kachel läuft von -max (KI) bis +max (Spieler)
    critical: 600, // ab diesem Wert wechselt eine Zone den Besitzer
    // Gebiet wird in Zonen aus 7 Sechsecken verrechnet (eine Kachel mit ihren 6 Nachbarn, "Blume")
    startRadius: 11, // Startgebiet um das Haupthaus (Kachelbreiten)
    updateEvery: 5, // Druck wird alle N Ticks verrechnet
    defense: 75, // % des eigenen Drucks, der in eigenem Gebiet zählt (unter 100: Angriff im Vorteil, kein Dauer-Patt)
    gain: 1, // Besitzanteil pro Druckpunkt und Verrechnung (kleiner = träger)
  },

  hq: { n: 7, strength: 10, reach: 6 }, // n = Zahl der Kacheln (Blume aus 7 Sechsecken)

  belt: {
    speed: 60, // Fortschritt pro Tick, 1000 = eine Kachel
    speedPerTech: 30,
  },
  tunnel: { range: 5 }, // max. Abstand zwischen Tunnel-Eingang und -Ausgang
  minerTechBonus: 25, // % schneller pro Tech-Stufe
  pressureTechBonus: 25, // % mehr Druck pro Tech-Stufe

  // Upgrades. where 'hq': Forschung im Haupthaus, gezielt gewählt und aus dem Haupthaus-Lager bezahlt.
  // where 'front': Front-Regler, gespeist aus einem Anteil jeder Lieferung an Druckgebäude.
  // Kosten je Stufe als { Stoff: Menge }
  tech: {
    tier2: { where: 'hq', short: 'St. 2', name: 'Stufe 2: Hochofen, Glashütte, Turm', costs: [{ [ITEM.barren]: 20 }] },
    tier3: { where: 'hq', short: 'St. 3', name: 'Stufe 3: Uranit, Reaktor, Leuchtfeuer', costs: [{ [ITEM.barren]: 40, [ITEM.steel]: 30 }], needs: 'tier2' },
    belt: { where: 'hq', short: 'Band', name: 'Bandtempo', costs: [{ [ITEM.barren]: 15 }, { [ITEM.barren]: 40, [ITEM.steel]: 25 }, { [ITEM.steel]: 60, [ITEM.lens]: 20 }] },
    miner: { where: 'hq', short: 'Bohr.', name: 'Bohrertempo', costs: [{ [ITEM.barren]: 20 }, { [ITEM.barren]: 50, [ITEM.steel]: 25 }, { [ITEM.steel]: 70, [ITEM.lens]: 20 }] },
    // Druckstärke hat keine Obergrenze: Stufe n (ab 0 gezählt) kostet step, danach je Stufe grow % mehr (ganzzahlig gerechnet).
    // Jede Stufe bringt gleich viel (+pressureTechBonus % vom Grunddruck), wird aber immer teurer: Früh lohnt Sparen sehr,
    // später kaum noch. Den Regler zur richtigen Zeit zurückzudrehen ist Teil der Entscheidung.
    // item BRENNWERT (0): jeder Brennstoff zählt mit seinem Druckfaktor (Barren 1, Stahl 3, Brennstab 6, Fokuskern 16).
    // So zweigt der Regler auch Barren ab: Sparen kostet spürbar Druck an der Front, statt nur den Stahl-Überschuss zu nutzen.
    pressure: { where: 'front', short: 'Stärke', name: 'Druckstärke', costs: [], endless: { item: 0, step: 50, grow: 30 } },
    // Konter (Angriff > Durchbruch > Bollwerk > Angriff), Kosten wie Druckstärke:
    // Bollwerk: jede Stufe hebt in deinem Gebiet eine Druckstärke-Stufe des Gegners auf. Macht selbst keinen Druck.
    // Durchbruch: jede Stufe hebt eine Bollwerk-Stufe des Gegners auf. Nutzlos ohne eigene Druckstärke oder gegnerisches Bollwerk.
    wall: { where: 'front', short: 'Bollw.', name: 'Bollwerk', costs: [], endless: { item: 0, step: 50, grow: 30 } },
    breach: { where: 'front', short: 'Durchb.', name: 'Durchbruch', costs: [], endless: { item: 0, step: 50, grow: 30 } },
  } as Record<string, { where: 'hq' | 'front'; short: string; name: string; costs: Record<number, number>[]; needs?: string; endless?: { item: number; step: number; grow: number } }>,

  // Front-Regler (nur Kategorien mit where 'front'): Jede Seite stellt je Kategorie einen Anteil ein (0-100 %, zusammen
  // höchstens 100 %). Von jedem Stück, das an einem Druckgebäude ankommt, geht im Mittel dieser Anteil in die Kategorie
  // (sofern sie das Stück gerade braucht), der Rest wird verbrannt und macht Druck. Ist eine Stufe voll, beginnt die nächste.
  // Forschung im Haupthaus läuft getrennt davon: Lieferungen ans Haupthaus landen im Lager, die gewählte Forschung bezahlt daraus.
  alloc: {
    start: {} as Record<string, number>, // Startstellung der Regler
    step: 5, // Raster der Regler in %
  },

  // Verpuffender Druck: Ein Druckgebäude, dessen Wirkung (Anteil des Drucks, der Gebiet bewegt oder Gegnerdruck aufhebt)
  // unter below % liegt, wirkt nur noch im eigenen Kernland. Es wird markiert; die KI baut es nach ticks ab und versorgt neue Front.
  waste: { below: 8, ticks: s(45) },

  statWindow: 600, // Messfenster für Verbrauch und Auslastung in Ticks (30 s)

  ai: {
    thinkInterval: 40, // KI entscheidet alle N Ticks
    clusterMinutes: [0, 1, 3, 5, 7, 9, 12, 15, 18, 22], // ab wann die KI ein weiteres Produktionsnest baut
    steelMinute: 5, // ab wann die KI Kohle und Stahl nutzt
    maxChainNodes: 4,
    maxRoute: 70, // längste Bandstrecke, die die KI plant
    towerThreshold: 60, // ab diesem Gegnerdruck baut die KI eher Türme
    upgradeShare: 50, // Summe der Upgrade-Regler in % (Band und Bohrer je 10, Rest Druckstärke); der Rest jeder Lieferung macht Druck
    counterGap: 2, // ab so vielen Stufen Rückstand kontert die KI (Bollwerk gegen Druckstärke, Durchbruch gegen Bollwerk)
    siegeRatio: 1, // Stahl-Ketten: ein Belagerer je so viele andere Druckgebäude (0 = keine Belagerer)
  },

  // KI-Verhaltensprofile: überschreiben einzelne Werte aus ai (für KI-gegen-KI und Balancing-Beobachtung)
  aiProfiles: {
    normal: { name: 'Normal' },
    aggressiv: { name: 'Aggressiv', clusterMinutes: [0, 1, 2, 4, 6, 8, 10, 13, 16, 20], maxChainNodes: 5, towerThreshold: 25, steelMinute: 6, upgradeShare: 35 },
    oekonom: { name: 'Ökonom', clusterMinutes: [0, 1, 2, 3, 4, 6, 8, 10, 12, 14, 17, 20], maxChainNodes: 2, towerThreshold: 90, steelMinute: 3, upgradeShare: 70 },
    vorsichtig: { name: 'Vorsichtig', thinkInterval: 80, clusterMinutes: [0, 3, 7, 12, 18], maxChainNodes: 2, siegeRatio: 2 },
    ohneBelagerer: { name: 'Ohne Belagerer', siegeRatio: 0 },
    sparer: { name: 'Sparer', upgradeShare: 80 },
    druck: { name: 'Nur Druck', upgradeShare: 20 },
    stur: { name: 'Ohne Konter', counterGap: 99 },
  } as Record<string, { name: string } & Partial<AIConfig>>,
};

export type AIConfig = { maxRoute: number; thinkInterval: number; clusterMinutes: number[]; steelMinute: number; maxChainNodes: number; towerThreshold: number; siegeRatio: number; upgradeShare: number; counterGap: number };
export function aiConfig(profile: string): AIConfig {
  const { name: _n, ...o } = CONFIG.aiProfiles[profile] ?? { name: '' };
  return { ...CONFIG.ai, ...o };
}

export type Kind = string; // 'hq' | 'belt' | 'tunnel' | 'splitter' | 'miner' | Verarbeitung | Druckgebäude

export const isRecipe = (k: string) => k in RECIPES;
export const isPressure = (k: string) => k in PRESSURE;
export const BELTLIKE = (k: string) => k === 'belt' || k === 'tunnel';

/** Zahl der Kacheln eines Gebäudes (Form siehe hex.ts SHAPES) */
export function size(kind: Kind): number {
  if (kind === 'hq') return CONFIG.hq.n;
  if (RECIPES[kind]) return RECIPES[kind].n;
  if (PRESSURE[kind]) return PRESSURE[kind].n;
  return 1;
}
/** Kostenschlüssel 0 = Brennwert: jeder Brennstoff zählt mit seinem Druckfaktor */
export const BRENNWERT = 0;
export const costName = (k: number) => (k === BRENNWERT ? 'Brennwert' : ITEM_NAME[k]);
/** Kosten der Stufe lvl (ab 0) einer Upgrade-Kategorie; undefined = keine weitere Stufe */
export function techCost(tech: string, lvl: number): Record<number, number> | undefined {
  const def = CONFIG.tech[tech];
  if (!def) return undefined;
  if (lvl < def.costs.length) return def.costs[lvl];
  if (def.endless) {
    const n = lvl - def.costs.length;
    let c = def.endless.step * 1000; // ganzzahlig, damit alle Rechner exakt dasselbe ergeben
    for (let i = 0; i < n; i++) c = Math.trunc((c * (100 + def.endless.grow)) / 100);
    return { [def.endless.item]: Math.round(c / 1000) };
  }
  return undefined;
}
export const HQ_TECHS = Object.keys(CONFIG.tech).filter((t) => CONFIG.tech[t].where === 'hq');
export const FRONT_TECHS = Object.keys(CONFIG.tech).filter((t) => CONFIG.tech[t].where === 'front');
export function techFor(kind: Kind): string {
  return RECIPES[kind]?.tech || PRESSURE[kind]?.tech || '';
}
export const KIND_NAME: Record<string, string> = {
  hq: 'Haupthaus',
  belt: 'Band',
  tunnel: 'Tunnel',
  splitter: 'Verteiler',
  miner: 'Bohrer',
  ...Object.fromEntries(Object.entries(RECIPES).map(([k, r]) => [k, r.name])),
  ...Object.fromEntries(Object.entries(PRESSURE).map(([k, r]) => [k, r.name])),
};

