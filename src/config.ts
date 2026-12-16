// Alle Spielwerte an einem Ort. Zum Balancing hier ändern, dann neu bauen.
// Zeiten in Ticks (20 Ticks = 1 Sekunde). Kette nach dem Kettenplaner-Beispiel "Vier-Stoff-Kette".

const s = (sec: number) => Math.round(sec * 20); // Sekunden -> Ticks

// ---------- Stoffe ----------
// Drei Grundfarben im Überlegenheitskreislauf: Blau schlägt Rot, Rot schlägt Grün, Grün schlägt Blau.
// mask: Farben der Ware (R=1, G=2, B=4). Mischwaren tragen beide Farben.
// fuel: Grunddruck, wenn die Ware in einem Druckgebäude verbrannt wird (0 = kein Brennstoff). Mischwaren zählen doppelt.
export const R = 1,
  G = 2,
  Bl = 4;
export const ITEMS = [
  { key: 'none', name: '', color: 0x000000, fuel: 0, raw: false, mask: 0 },
  { key: 'rubyOre', name: 'Rubinerz', color: 0xa8524a, fuel: 0, raw: true, mask: 0 }, // 1
  { key: 'emeraldOre', name: 'Smaragderz', color: 0x4f9a5c, fuel: 0, raw: true, mask: 0 }, // 2
  { key: 'sapphireOre', name: 'Saphirerz', color: 0x4f74b8, fuel: 0, raw: true, mask: 0 }, // 3
  { key: 'ruby', name: 'Rubin', color: 0xff4a4a, fuel: 1, raw: false, mask: R }, // 4
  { key: 'emerald', name: 'Smaragd', color: 0x3ee06c, fuel: 1, raw: false, mask: G }, // 5
  { key: 'sapphire', name: 'Saphir', color: 0x4a8dff, fuel: 1, raw: false, mask: Bl }, // 6
  { key: 'amber', name: 'Bernstein', color: 0xffd23f, fuel: 2, raw: false, mask: R | G }, // 7 (Rot + Grün)
  { key: 'amethyst', name: 'Amethyst', color: 0xc070ff, fuel: 2, raw: false, mask: R | Bl }, // 8 (Rot + Blau)
  { key: 'turquoise', name: 'Türkis', color: 0x2fe6d6, fuel: 2, raw: false, mask: G | Bl }, // 9 (Grün + Blau)
  { key: 'prism', name: 'Prisma', color: 0xf4f0ff, fuel: 3, raw: false, mask: R | G | Bl }, // 10 (alle drei Farben, Stufe 3)
];
export const ITEM = Object.fromEntries(ITEMS.map((it, i) => [it.key, i])) as Record<string, number>;
export const ITEM_NAME = ITEMS.map((it) => it.name);
export const N_ITEMS = ITEMS.length;
/** Farbkreislauf: Faktor in Promille, mit dem Druck der Farbe x gegen Druck der Farbe y wirkt */
// Henning 2026-12-16: Die unterlegene Farbe zählt gegen die überlegene gar nicht, gleiche Farben stehen 50:50.
export const COLOR_ADV = { win: 1000, lose: 0 };
const BEATS: Record<number, number> = { [Bl]: R, [R]: G, [G]: Bl }; // x schlägt BEATS[x]
export function colorFactor(x: number, y: number) {
  if (BEATS[x] === y) return COLOR_ADV.win;
  if (BEATS[y] === x) return COLOR_ADV.lose;
  return 1000;
}
const bits = (m: number) => [R, G, Bl].filter((c) => m & c);
/** Faktor einer (Misch-)Farbe m gegen eine (Misch-)Farbe n: der Angreifer nimmt seine beste Farbe,
 *  gegen eine Mischfarbe gilt deren beste Verteidigung (beide Farben zugleich). 0 = zählt gar nicht. */
export function maskFactor(m: number, n: number) {
  if (!m || !n || m === n) return 1000; // gleiche (Misch-)Farbe: 50:50
  // Prisma (alle Farben) lässt sich nicht auskontern, schaltet aber auch keine Farbe aus: gegen Prisma zählt jede Farbe voll
  if (n === (R | G | Bl)) return 1000;
  let best = -1;
  for (const x of bits(m)) {
    let worst = Infinity;
    for (const y of bits(n)) worst = Math.min(worst, colorFactor(x, y));
    if (worst > best) best = worst;
  }
  return best;
}
export const COLOR_NAME: Record<number, string> = { [R]: 'Rot', [G]: 'Grün', [Bl]: 'Blau', [R | G]: 'Gelb', [R | Bl]: 'Violett', [G | Bl]: 'Türkis', [R | G | Bl]: 'Alle' };

// ---------- Verarbeitung ----------
// time: Taktzeit; input/output: Menge je Takt; tech: nötige Forschung zum Bauen
export const RECIPES = {
  refR: { name: 'Rubinschleiferei', short: 'Rubin', n: 3, time: s(1), input: { [ITEM.rubyOre]: 1 }, output: [ITEM.ruby, 1], tech: '' },
  refG: { name: 'Smaragdschleiferei', short: 'Smaragd', n: 3, time: s(1), input: { [ITEM.emeraldOre]: 1 }, output: [ITEM.emerald, 1], tech: '' },
  refB: { name: 'Saphirschleiferei', short: 'Saphir', n: 3, time: s(1), input: { [ITEM.sapphireOre]: 1 }, output: [ITEM.sapphire, 1], tech: '' },
  mixRG: { name: 'Bernsteinwerk', short: 'Bernstein', n: 4, time: s(2), input: { [ITEM.ruby]: 1, [ITEM.emerald]: 1 }, output: [ITEM.amber, 1], tech: 'tier2' },
  mixRB: { name: 'Amethystwerk', short: 'Amethyst', n: 4, time: s(2), input: { [ITEM.ruby]: 1, [ITEM.sapphire]: 1 }, output: [ITEM.amethyst, 1], tech: 'tier2' },
  mixGB: { name: 'Türkiswerk', short: 'Türkis', n: 4, time: s(2), input: { [ITEM.emerald]: 1, [ITEM.sapphire]: 1 }, output: [ITEM.turquoise, 1], tech: 'tier2' },
  mixRGB: { name: 'Prismenwerk', short: 'Prisma', n: 4, time: s(3), input: { [ITEM.ruby]: 1, [ITEM.emerald]: 1, [ITEM.sapphire]: 1 }, output: [ITEM.prism, 1], tech: 'tier3' },
} as Record<string, { name: string; short: string; n: number; time: number; input: Record<number, number>; output: number[]; tech: string }>;

// ---------- Druckgebäude ----------
// Druckgebäude sind gleich stark, egal welche Farbe sie verbrennen; die Farbe entscheidet, wie stark ihr Druck gegen den
// Druck des Gegners in derselben Zone wirkt (Farbkreislauf). Mischwaren haben doppelten Grunddruck, Prisma (alle drei Farben) dreifachen.
// strength = Druck in der Mitte je Grunddruck. Er fällt mit der Entfernung d exponentiell ab: strength * exp(-d / reach).
// burnTicks: Brenndauer je Stück; buildTicks: Aufbauzeit, in der der Druck von 0 auf voll hochfährt (nur solange etwas brennt)
const GEMS = [ITEM.prism, ITEM.amber, ITEM.amethyst, ITEM.turquoise, ITEM.ruby, ITEM.emerald, ITEM.sapphire];
export const PRESSURE = {
  outpost: { name: 'Ausleger', n: 3, strength: 8, reach: 7, burnTicks: s(3), cap: 4, buildTicks: s(45), fuels: GEMS, tech: '' },
  tower: { name: 'Turm', n: 1, strength: 30, reach: 4, burnTicks: s(2), cap: 4, buildTicks: s(30), fuels: GEMS, tech: 'tier2' },
} as Record<string, { name: string; n: number; strength: number; reach: number; burnTicks: number; cap: number; buildTicks: number; fuels: number[]; tech: string; erode?: boolean }>;

// Bohrer: Taktzeit je Vorkommen (ein Bohrer fördert, was unter ihm liegt)
export const MINING: Record<number, { time: number; tech: string }> = {
  [ITEM.rubyOre]: { time: s(2), tech: '' },
  [ITEM.emeraldOre]: { time: s(2), tech: '' },
  [ITEM.sapphireOre]: { time: s(2), tech: '' },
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
  // Untergrund: Ein- und Ausstieg sind über eine eigene Ebene verbunden (Weg wird automatisch gesucht, kein Kreuzen).
  // range: Abstand, bis zu dem die KI gerade Strecken unterquert; maxLen: längster Untergrundweg in Feldern
  tunnel: { range: 5, maxLen: 40 },
  minerTechBonus: 25, // % schneller pro Tech-Stufe
  powerTechBonus: 20, // % mehr Grunddruck je Stufe Druckstärke
  feedTechBonus: 25, // % längere Brenndauer je angeliefertem Stein, je Stufe Eingangsmultiplikator

  // Upgrades. where 'hq': Forschung im Haupthaus, gezielt gewählt und aus dem Haupthaus-Lager bezahlt.
  // where 'front': Front-Regler, gespeist aus einem Anteil jeder Lieferung an Druckgebäude.
  // Kosten je Stufe als { Stoff: Menge }
  tech: {
    tier2: { where: 'hq', short: 'St. 2', name: 'Stufe 2: Mischwerke und Turm', costs: [{ 0: 20 }] },
    tier3: { where: 'hq', short: 'St. 3', name: 'Stufe 3: Prismenwerk (alle Farben)', costs: [{ 0: 60 }], needs: 'tier2' },
    // Henning 2026-12-16: Grundfarben erhöhen Gebäude-Limits, Mischsteine die Produktion, Prisma den Druck.
    // Gebäude-Limits, je Grundfarbe eine Linie: Ausleger (Rubin, ab 1), Türme (Saphir, ab 2),
    // Transport (Smaragd: Bänder, Tunnel, Verteiler, Filter, Müllschlucker zusammen, in großen Schritten)
    outCap: { where: 'hq', short: 'Ausl.', name: 'Ausleger-Limit', costs: [5, 15, 25, 40, 55, 70, 90, 110, 130, 160].map((n) => ({ [ITEM.ruby]: n })) /* 0.32: erste Stufe 8 -> 5, Rot hilft */ },
    towerCap: { where: 'hq', short: 'Turm', name: 'Turm-Limit', needs: 'tier2', costs: [20, 35, 50, 70, 90, 120].map((n) => ({ [ITEM.sapphire]: n })) },
    transCap: { where: 'hq', short: 'Transp.', name: 'Transport-Limit', costs: [10, 20, 35, 50, 70, 90, 115, 140, 170].map((n) => ({ [ITEM.emerald]: n })) },
    // Produktion: bezahlt mit Mischsteinen (ab Stufe 2)
    belt: { where: 'hq', short: 'Band', name: 'Bandtempo', needs: 'tier2', costs: [{ [ITEM.amber]: 5 }, { [ITEM.amethyst]: 10 }, { [ITEM.turquoise]: 20 }] },
    miner: { where: 'hq', short: 'Bohr.', name: 'Bohrertempo', needs: 'tier2', costs: [{ [ITEM.turquoise]: 5 }, { [ITEM.amber]: 10 }, { [ITEM.amethyst]: 20 }] },
    // Druckverbesserung: ebenfalls Stufe 2, bezahlt mit Mischsteinen, je Stufe +20 % Grunddruck
    power: { where: 'hq', short: 'Druck', name: 'Druckstärke', needs: 'tier2', costs: [5, 10, 20, 40, 80, 160].map((n, i) => ({ [[ITEM.amber, ITEM.amethyst, ITEM.turquoise][i % 3]]: n })) },
    // Prisma (Stufe 3): Eingangsmultiplikator, jeder angelieferte Stein brennt je Stufe 25 % länger (ohne Deckel)
    feed: { where: 'hq', short: 'Eing.', name: 'Eingangsmultiplikator', needs: 'tier3', costs: [], endless: { item: ITEM.prism, step: 5, grow: 100 } },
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
    maxChainNodes: 4,
    maxRoute: 70, // längste Bandstrecke, die die KI plant
    towerThreshold: 60, // ab diesem Gegnerdruck baut die KI eher Türme
    counter: 1, // 1 = die KI wählt für neue Nester die Farbe, die den Druck des Gegners schlägt; 0 = zufällige Farbe
    mixMinute: 8, // ab wann die KI Mischwerke baut (nach Stufe 2)
    prismMinute: 14, // ab wann die KI Stufe 3 erforscht und Prismenwerke baut
  },

  // KI-Verhaltensprofile: überschreiben einzelne Werte aus ai (für KI-gegen-KI und Balancing-Beobachtung)
  aiProfiles: {
    normal: { name: 'Normal' },
    aggressiv: { name: 'Aggressiv', clusterMinutes: [0, 1, 2, 4, 6, 8, 10, 13, 16, 20], maxChainNodes: 5, towerThreshold: 25 },
    oekonom: { name: 'Ökonom', clusterMinutes: [0, 1, 2, 3, 4, 6, 8, 10, 12, 14, 17, 20], maxChainNodes: 2, towerThreshold: 90, mixMinute: 5 },
    vorsichtig: { name: 'Vorsichtig', thinkInterval: 80, clusterMinutes: [0, 3, 7, 12, 18], maxChainNodes: 2 },
    farbblind: { name: 'Farbblind', counter: 0 },
    ohneMischung: { name: 'Ohne Mischwaren', mixMinute: 999, prismMinute: 999 },
    ohnePrisma: { name: 'Ohne Prisma', prismMinute: 999 },
    // Testprofile für Balancing-Serien: nur eine Farbe an der Front, bzw. eine Upgrade-Achse auslassen
    nurRot: { name: 'Nur Rot', palette: [R], counter: 0 },
    nurGruen: { name: 'Nur Grün', palette: [G], counter: 0 },
    nurBlau: { name: 'Nur Blau', palette: [Bl], counter: 0 },
    ohneDruck: { name: 'Ohne Druckstärke', skip: ['power'] },
    ohneTempo: { name: 'Ohne Band/Bohrer', skip: ['belt', 'miner'] },
    ohneEingang: { name: 'Ohne Eingang', skip: ['feed'] },
  } as Record<string, { name: string } & Partial<AIConfig>>,
};

export type AIConfig = { maxRoute: number; thinkInterval: number; clusterMinutes: number[]; maxChainNodes: number; towerThreshold: number; counter: number; mixMinute: number; prismMinute: number; palette?: number[]; skip?: string[] };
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
export const costName = (k: number) => (k === BRENNWERT ? 'Edelsteine' : ITEM_NAME[k]);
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
/** Höchstzahl je Druckgebäude: Stufe der Limit-Forschung -> erlaubte Anzahl (Index = Stufe) */
export const CAPS: Record<string, { tech: string; max: number[] }> = {
  outpost: { tech: 'outCap', max: [1, 3, 5, 7, 10, 13, 16, 20, 24, 28, 34] },
  tower: { tech: 'towerCap', max: [2, 4, 6, 9, 12, 15, 20] },
  transport: { tech: 'transCap', max: [250, 350, 500, 700, 950, 1250, 1600, 2000, 2500, 3100] },
};
/** Gebäudearten, die zum Transport-Limit zählen */
export const TRANSPORT = ['belt', 'tunnel', 'splitter', 'filter', 'trash'];
/** Limit-Gruppe einer Gebäudeart (Transportteile teilen sich ein Limit) */
export const capGroup = (kind: Kind) => (TRANSPORT.includes(kind) ? 'transport' : kind);
export function capOf(kind: Kind, tech: Record<string, number>): number {
  const c = CAPS[capGroup(kind)];
  if (!c) return Infinity;
  return c.max[Math.min(tech[c.tech] ?? 0, c.max.length - 1)];
}
export function techFor(kind: Kind): string {
  return RECIPES[kind]?.tech || PRESSURE[kind]?.tech || '';
}
/** Reihenfolge, in der ein Filter beim erneuten Anklicken seine Ware wechselt */
export const FILTER_ITEMS = ['ruby', 'emerald', 'sapphire', 'amber', 'amethyst', 'turquoise', 'prism', 'rubyOre', 'emeraldOre', 'sapphireOre'].map((k) => ITEM[k]);
export const KIND_NAME: Record<string, string> = {
  hq: 'Haupthaus',
  belt: 'Band',
  tunnel: 'Untergrund',
  splitter: 'Verteiler',
  filter: 'Filter',
  trash: 'Müllschlucker',
  miner: 'Bohrer',
  ...Object.fromEntries(Object.entries(RECIPES).map(([k, r]) => [k, r.name])),
  ...Object.fromEntries(Object.entries(PRESSURE).map(([k, r]) => [k, r.name])),
};

