// Alle Spielwerte an einem Ort. Zum Balancing hier ändern, dann neu bauen.
// Zeiten in Ticks (20 Ticks = 1 Sekunde).

export const CONFIG = {
  seed: 20261213,
  ticksPerSecond: 20,
  matchMinutes: 30, // danach entscheidet der Gebietsanteil (Fallback)

  map: {
    w: 72, // Vielfaches von territory.cell
    h: 42,
  },

  territory: {
    max: 1000, // Besitzanteil einer Kachel laeuft von -max (KI) bis +max (Spieler)
    critical: 600, // ab diesem Wert wechselt eine Kachel den Besitzer
    cell: 3, // Gebiet wird in Zonen von cell x cell Kacheln verrechnet (1 = jede Kachel einzeln)
    startRadius: 7, // Startgebiet um das Haupthaus (Kacheln)
    updateEvery: 5, // Druck wird alle N Ticks verrechnet
    gain: 1, // Besitzanteil pro Druckpunkt und Verrechnung (kleiner = traeger)
  },

  // Druckquellen: strength = Druck in der Mitte, faellt linear bis radius+1 auf 0
  hq: { w: 3, h: 3, strength: 10, radius: 8 },

  belt: {
    speed: 60, // Fortschritt pro Tick, 1000 = eine Kachel
    speedPerTech: 30,
  },
  tunnel: { range: 5 }, // max. Abstand zwischen Tunnel-Eingang und -Ausgang

  miner: { interval: 40, intervalTechBonus: 25 }, // Bonus in % pro Tech-Stufe
  smelter: { w: 2, h: 2, time: 20, input: { 1: 1 } as Record<number, number>, output: 3 },
  factory: { w: 2, h: 2, time: 50, input: { 3: 1, 2: 1 } as Record<number, number>, output: 4 },

  // Druckgebäude: hoher Druck auf kleiner Fläche vs. wenig Druck auf großer Fläche
  tower: { w: 1, h: 1, strength: 30, radius: 4, burnTicks: 40, cap: 4, buildTicks: 600 },
  outpost: { w: 2, h: 2, strength: 8, radius: 9, burnTicks: 60, cap: 4, buildTicks: 900 },
  // buildTicks: Aufbauzeit, in der der Druck von 0 auf voll hochfährt. Läuft nur, solange Brennstoff brennt.

  // Druck-Multiplikator je Brennstoff (3 = Barren, 4 = Kern)
  fuelMult: { 3: 1, 4: 3 } as Record<number, number>,
  pressureTechBonus: 25, // % pro Tech-Stufe

  // Tech-Pfade am Haupthaus: Kosten je Stufe in [Barren, Kern]
  tech: {
    tier2: { name: 'Stufe 2: Fabrik & Turm', costs: [[20, 0]] },
    // höhere Stufen verlangen veredelte Elemente (Kern)
    belt: { name: 'Bandtempo', costs: [[15, 0], [20, 10], [30, 25]] },
    miner: { name: 'Bohrertempo', costs: [[20, 0], [25, 10], [40, 25]] },
    pressure: { name: 'Druckstärke', costs: [[10, 10], [15, 25], [20, 45]] },
  } as Record<string, { name: string; costs: number[][] }>,

  // Gebäude, die erst eine Tech-Stufe brauchen (alles andere ist ab Start baubar)
  unlock: { factory: 'tier2', tower: 'tier2' } as Record<string, string>,

  ai: {
    thinkInterval: 40, // KI entscheidet alle N Ticks
    clusterMinutes: [0, 1, 3, 5, 7, 9, 12, 15, 18, 22], // ab wann die KI ein weiteres Produktionsnest baut
    kernMinute: 7, // ab wann die KI Kristall/Kern nutzt
    maxChainNodes: 3,
    towerThreshold: 60, // ab diesem Gegnerdruck baut die KI eher Türme
  },
};

export type Kind =
  | 'hq'
  | 'belt'
  | 'tunnel'
  | 'miner'
  | 'smelter'
  | 'factory'
  | 'splitter'
  | 'tower'
  | 'outpost';

export const SIZE: Record<Kind, [number, number]> = {
  hq: [CONFIG.hq.w, CONFIG.hq.h],
  belt: [1, 1],
  tunnel: [1, 1],
  miner: [1, 1],
  smelter: [CONFIG.smelter.w, CONFIG.smelter.h],
  factory: [CONFIG.factory.w, CONFIG.factory.h],
  splitter: [1, 1],
  tower: [CONFIG.tower.w, CONFIG.tower.h],
  outpost: [CONFIG.outpost.w, CONFIG.outpost.h],
};

export const ITEM = { none: 0, ore: 1, crystal: 2, barren: 3, kern: 4 } as const;
export const ITEM_NAME = ['', 'Erz', 'Kristall', 'Barren', 'Kern'];
export const DX = [1, 0, -1, 0];
export const DY = [0, 1, 0, -1];
