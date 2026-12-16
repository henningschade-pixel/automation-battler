import { BELTLIKE, BRENNWERT, CONFIG, FILTER_ITEMS, capGroup, capOf, FRONT_TECHS, HQ_TECHS, maskFactor, ITEM, ITEMS, Kind, MINING, N_ITEMS, PRESSURE, RECIPES, size, techCost, techFor } from '../config';
import { AI } from './ai';
import { cells, centroidN, d2x4, dirTo, opp, step, toQ, ux, uy } from '../hex';
import { rng } from './rng';
export { rng };

export type Cmd =
  | { t: 'place'; p: number; kind: Kind; x: number; y: number; dir: number; tap?: number }
  | { t: 'dig'; p: number; x0: number; y0: number; x1: number; y1: number; dir: number } // Untergrund: Einstieg (x0,y0) -> Ausstieg (x1,y1), Ausgang in dir
  | { t: 'remove'; p: number; x: number; y: number }
  | { t: 'research'; p: number; tech: string }
  | { t: 'alloc'; p: number; tech: string; v: number }; // Regler einer Upgrade-Kategorie in %

export interface B {
  id: number;
  kind: Kind;
  p: number; // 0 = Spieler, 1 = KI
  x: number; // Ankerkachel (Spalte)
  y: number; // Ankerkachel (Zeile)
  n: number; // Zahl der Kacheln (Form: hex.ts SHAPES)
  dir: number; // 0..5, siehe hex.ts
  item: number; // Band: transportiertes Item
  prog: number; // Band: Fortschritt 0..1000
  ft: boolean; // Tunnel: Item kam durch den Tunnel
  mv: number; // Tick der letzten Bewegung
  inv: number[];
  outq: number[];
  timer: number;
  fuel: number;
  mult: number; // Grunddruck der Ware, die gerade brennt (0 = nichts)
  burnA: number; // Ware, die gerade brennt (bestimmt die Farbe des Drucks)
  build: number; // Aufbau-Fortschritt in Ticks (Druckgebäude)
  eff: number; // Wirkung in % (Druckgebäude): Anteil des Drucks, der nicht im eigenen Kernland verpufft; -1 = brennt nicht
  rr: number;
  tap: number; // Band: Richtung zum Band, von dem es abzweigt (-1 = keins)
  link: number; // Untergrund: Gegenstück (Ein- bzw. Ausstieg), 0 = keins
  uin: boolean; // Untergrund: true = Einstieg
  upath: number[]; // Untergrund (nur Einstieg): Felder des Weges unter der Erde, ohne Ein- und Ausstieg
  uq: number[]; // Untergrund (nur Einstieg): Waren unterwegs, je zwei Einträge [Ware, Ankunftstick]
  dep: number;
  perim: number[] | null;
  tiles: number[]; // Kachelindizes des Gebäudes
  // Messung über ein Fenster von CONFIG.statWindow Ticks: Verbrauch, Erzeugung, Auslastung
  use: number[]; // verbraucht im laufenden Fenster, je Stoff
  made: number[]; // erzeugt im laufenden Fenster, je Stoff
  busyT: number; // Ticks mit Arbeit im laufenden Fenster
  useRate: number[]; // letztes Fenster, hochgerechnet je Minute
  madeRate: number[];
  busy: number; // Auslastung im letzten Fenster in Prozent
}

/** Statistik je Seite für die Auswertung nach der Partie. Wird nur gezählt, beeinflusst die Partie nicht. */
export interface SideStats {
  burned: number[]; // verbrannte Stücke je Stoff
  trashed: number[]; // im Müllschlucker vernichtet, je Stoff
  diverted: number[]; // an Druckgebäuden in Upgrades abgezweigte Stücke je Stoff
  toHq: number[]; // ins Haupthaus geliefert je Stoff
  divertedBy: Record<string, number>; // abgezweigte Stücke je Kategorie
  pressure: number; // erzeugter Druck aller Druckgebäude, Summe über die Zeit (Druck x Ticks)
  techGain: number; // davon durch Druckstärke-Stufen (Druck x Ticks)
  forgone: number; // Druck, den die abgezweigten Stücke beim Verbrennen gemacht hätten (Druck x Ticks)
  levels: [string, number, number][]; // [Kategorie, Stufe, Tick]
  maxTerr: number;
  wallBlocked: number; // gegnerischer Druck, den das eigene Bollwerk aufgehoben hat (Druck x Ticks)
  lostToWall: number; // eigener Druck, den das gegnerische Bollwerk aufgehoben hat
  breachRestored: number; // eigener Druck, den Durchbruch gegen das gegnerische Bollwerk zurückgeholt hat
}
export interface StatSample {
  tick: number;
  terr: [number, number];
  press: [number, number]; // aktueller Gesamtdruck je Seite
  alloc: [Record<string, number>, Record<string, number>];
  tech: [Record<string, number>, Record<string, number>];
}

export interface PlayerState {
  tech: Record<string, number>;
  store: number[];
  alloc: Record<string, number>; // Front-Regler je Kategorie in %, Summe <= 100; der Rest geht in Druck
  research: string; // laufende Forschung im Haupthaus ('' = keine); bezahlt aus dem Lager
  fill: Record<string, number[]>; // schon eingezahlt für die laufende Stufe, je Stoff
  cred: Record<string, number>; // Verteilzähler (gewichtetes Rundlaufverfahren, ganzzahlig und deterministisch)
}

/** Faktor (Promille) von Farbmaske m gegen Farbmaske n; Maske 0 (Haupthaus) ist farblos und wirkt immer 1:1 */
const FACTOR = Array.from({ length: 8 }, (_, m) => Array.from({ length: 8 }, (_, n) => (m && n ? maskFactor(m, n) : 1000)));

/** Abfalltabelle exp(-d/reach) in Q16 je Zehntelkachel. Nur IEEE-Multiplikation (deterministisch auf allen Rechnern):
 *  der Faktor je Zehntelkachel wird einmal auf 24 Bit gerundet, danach nur noch potenziert. */
const FALLOFF = new Map<number, Int32Array>();
export function falloff(reach: number): Int32Array {
  let t = FALLOFF.get(reach);
  if (t) return t;
  const q = Math.round(Math.exp(-1 / (10 * reach)) * 16777216) / 16777216;
  const vals: number[] = [];
  let f = 1;
  // bis der Wert unter 1/65536 faellt; mehr als die Kartendiagonale wird nie gebraucht
  while (vals.length < 4000) {
    const v = Math.round(f * 65536);
    if (v <= 0) break;
    vals.push(v);
    f *= q;
  }
  t = Int32Array.from(vals);
  FALLOFF.set(reach, t);
  return t;
}

/** Überproportionaler Druck: P * sqrt(P / 100), ganzzahlig */
function boost(P: number) {
  return P > 0 ? Math.trunc((P * isqrt(P * 100)) / 100) : 0;
}

function isqrt(n: number) {
  if (n <= 0) return 0;
  let x = Math.floor(Math.sqrt(n));
  while (x * x > n) x--;
  while ((x + 1) * (x + 1) <= n) x++;
  return x;
}


export class Sim {
  w = CONFIG.map.w;
  h = CONFIG.map.h;
  tick = 0;
  rand: () => number;
  deposit: Uint8Array;
  v: Int16Array;
  owner: Uint8Array; // 0 neutral, 1 Spieler, 2 KI
  // Gebietszonen: Blumen aus 7 Sechsecken. zoneOf je Kachel, je Zone Mittelpunkt in doppelten Koordinaten (X2 = 2q + r, Y = r)
  zoneOf!: Int32Array;
  zX2!: Int32Array;
  zY!: Int32Array;
  zTiles: number[][] = [];
  bAt: Int32Array;
  uAt: Int32Array; // Untergrund-Ebene: Einstieg-ID, deren Weg hier verläuft (0 = frei)
  pp: Int32Array; // Druck Spieler (x10)
  pa: Int32Array; // Druck KI (x10)
  ep: Int32Array; // vorherrschende Farbe (Maske) des Drucks von Blau je Kachel (Anzeige)
  ea: Int32Array; // vorherrschende Farbe des Drucks von Rot je Kachel
  buildings = new Map<number, B>();
  nextId = 1;
  version = 0;
  queue: Cmd[] = [];
  players: PlayerState[] = [];
  hqId = [0, 0];
  winner = -1; // 0 Spieler, 1 KI, 2 Unentschieden
  endReason = '';
  ais: (AI | null)[]; // KI je Seite; Seite 0 ist null, wenn ein Mensch spielt
  get ai() {
    return this.ais[1]!;
  }
  events: string[] = [];

  timeLimit: number; // Minuten, 0 = ohne Zeitlimit
  stats: SideStats[] = [0, 1].map(() => ({ burned: new Array(N_ITEMS).fill(0), trashed: new Array(N_ITEMS).fill(0), diverted: new Array(N_ITEMS).fill(0), toHq: new Array(N_ITEMS).fill(0), divertedBy: {}, pressure: 0, techGain: 0, forgone: 0, levels: [], maxTerr: 0, wallBlocked: 0, lostToWall: 0, breachRestored: 0 }));
  samples: StatSample[] = [];
  pressNow = [0, 0];
  static SAMPLE = 600; // alle 30 s ein Messpunkt

  constructor(seed = CONFIG.seed, profiles: (string | null)[] = [null, 'normal'], timeLimit = CONFIG.matchMinutes) {
    this.timeLimit = timeLimit;
    const n = this.w * this.h;
    this.rand = rng(seed);
    this.deposit = new Uint8Array(n);
    this.v = new Int16Array(n);
    this.owner = new Uint8Array(n);
    this.bAt = new Int32Array(n);
    this.uAt = new Int32Array(n);
    this.pp = new Int32Array(n);
    this.pa = new Int32Array(n);
    this.ep = new Int32Array(n);
    this.ea = new Int32Array(n);
    const techs = Object.keys(CONFIG.tech);
    for (let p = 0; p < 2; p++)
      this.players.push({
        tech: Object.fromEntries(techs.map((t) => [t, 0])),
        store: new Array(N_ITEMS).fill(0),
        alloc: Object.fromEntries(FRONT_TECHS.map((t) => [t, CONFIG.alloc.start[t] ?? 0])),
        research: '',
        fill: Object.fromEntries(techs.map((t) => [t, new Array(N_ITEMS).fill(0)])),
        cred: Object.fromEntries([...FRONT_TECHS, 'druck'].map((t) => [t, 0])),
      });
    this.genMap();
    this.ais = [0, 1].map((p) => (profiles[p] ? new AI(p, seed ^ (p ? 0x5bd1e995 : 0x2c1b3c6d), profiles[p]!) : null));
  }

  idx(x: number, y: number) {
    return y * this.w + x;
  }
  inb(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  at(x: number, y: number): B | undefined {
    if (!this.inb(x, y)) return undefined;
    const id = this.bAt[this.idx(x, y)];
    return id ? this.buildings.get(id) : undefined;
  }

  // ---------- Karte ----------
  genMap() {
    const { w, h } = this;
    // Mittellinie der Drehsymmetrie (in Kachelbreiten): Kachel (x, y) entspricht (w-1-x, h-1-y)
    const mid = (w - 0.5) / 2;
    const blob = (cx: number, cy: number, r: number, type: number) => {
      for (let y = 0; y < h; y++) {
        const yy = uy(y);
        if (yy < cy - r - 1 || yy > cy + r + 1) continue;
        for (let x = Math.max(0, Math.floor(cx - r - 1)); x <= Math.min(w - 1, cx + r + 1); x++) {
          const xx = ux(x, y);
          if (xx >= mid) continue;
          const d = Math.sqrt((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy)); // sqrt ist in allen Browsern bitgleich, hypot nicht
          if (d <= r && (d < r - 1 || this.rand() < 0.6)) this.deposit[this.idx(x, y)] = type;
        }
      }
    };
    // Haupthaus: Mitte in Zeile h/2-1, Spalte so, dass seine Blume genau eine Gebietszone ist und die gedrehte Seite auch
    const r0 = h / 2 - 1;
    const A = w - 1 - (h - 2) / 2, // q + q' bei halber Drehung
      B = h - 1; // r + r'
    let x0 = 7;
    while (((A + 3 * B - 2 * (toQ(x0, r0) + 3 * r0)) % 7 + 7) % 7 !== 0) x0++;
    const K = ((-(toQ(x0, r0) + 3 * r0)) % 7 + 7) % 7;
    this.makeZones(K);
    const cx0 = ux(x0, r0),
      midY = uy(r0);
    // Lage der Vorkommen in Kachelbreiten relativ zum eigenen Haupthaus (linke Hälfte, die rechte ist gedreht).
    // Zwischen Basis, Mitte und Front liegt viel Platz, damit Ketten und ihre Bänder als eigene Systeme erkennbar bleiben.
    const X = (dx: number) => cx0 + dx;
    // Farbfelder. Jede Basis hat kleine Felder aller drei Farben (Rot oben, Grün vorn, Blau unten), damit jede Seite
    // von Anfang an jede Farbe raffinieren kann. Die großen Felder liegen dazwischen und sind umkämpft:
    // Wer mehr von einer Farbe braucht, muss Gebiet dorthin schieben.
    const OR = ITEM.rubyOre,
      OG = ITEM.emeraldOre,
      OB = ITEM.sapphireOre;
    blob(X(2), midY - 8, 2.0, OR);
    blob(X(7), midY, 1.6, OG);
    blob(X(2), midY + 7.5, 2.0, OB); // Saphir ein halbes Feld näher am Haupthaus (0.31 ein ganzes Feld: Blau wurde zu stark, 0.32 halb zurück)
    // Mittelfeld der eigenen Hälfte: je ein mittleres Feld
    blob(X(18), midY - 18, 2.4, OG);
    blob(X(18), midY + 18, 2.4, OR);
    blob(X(24), midY, 2.2, OB);
    // umkämpft: große Felder nahe der Mittellinie (die gedrehte Hälfte liefert jeweils das Gegenstück)
    blob(mid - 9, midY - 26, 3.2, OB);
    blob(mid - 9, midY + 26, 3.2, OG);
    blob(mid - 6, midY, 3.0, OR);
    // halbe Drehung
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) if (ux(x, y) > mid) this.deposit[this.idx(x, y)] = this.deposit[this.idx(w - 1 - x, h - 1 - y)];

    // Haupthäuser
    const pos = [
      [x0, r0],
      [w - 1 - x0, h - 1 - r0],
    ];
    for (let p = 0; p < 2; p++) {
      const [x, y] = pos[p];
      for (const [xx, yy] of cells(CONFIG.hq.n, x, y)) this.deposit[this.idx(xx, yy)] = 0;
      const R = CONFIG.territory.startRadius;
      const hX2 = 2 * toQ(x, y) + y;
      const lim = 4 * (R + 0.3) * (R + 0.3);
      for (let z = 0; z < this.zTiles.length; z++)
        if (d2x4(this.zX2[z] - hX2, this.zY[z] - y) <= lim)
          for (const i of this.zTiles[z]) {
            this.v[i] = p === 0 ? CONFIG.territory.max : -CONFIG.territory.max;
            this.owner[i] = p + 1;
          }
      this.hqId[p] = this.addBuilding('hq', p, x, y, 0).id;
    }
  }

  /** Gebietszonen: jede Kachel gehört zur Blume um die Nachbarkachel (oder sich selbst) mit Farbe 0, Farbe = (q + 3r + K) mod 7.
   *  Die sieben Kacheln einer Blume haben alle verschiedene Farben, also ist das eindeutig. */
  makeZones(K: number) {
    const { w, h } = this;
    // Farbe -> axialer Schritt zur Mitte
    const toC: [number, number][] = [[0, 0], [-1, 0], [1, -1], [0, -1], [0, 1], [-1, 1], [1, 0]];
    this.zoneOf = new Int32Array(w * h);
    const key = new Map<number, number>();
    const zx: number[] = [],
      zy: number[] = [];
    this.zTiles = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const q = toQ(x, y);
        const c = (((q + 3 * y + K) % 7) + 7) % 7;
        const cq = q + toC[c][0],
          cr = y + toC[c][1];
        const k = (cr + 10) * 100000 + (cq + 10000);
        let z = key.get(k);
        if (z === undefined) {
          z = zx.length;
          key.set(k, z);
          zx.push(2 * cq + cr);
          zy.push(cr);
          this.zTiles.push([]);
        }
        this.zoneOf[this.idx(x, y)] = z;
        this.zTiles[z].push(this.idx(x, y));
      }
    this.zX2 = Int32Array.from(zx);
    this.zY = Int32Array.from(zy);
  }

  // ---------- Gebäude ----------
  /** Kachelindizes eines Gebäudes; null, wenn eine Kachel außerhalb der Karte läge */
  footprint(kind: Kind, x: number, y: number): number[] | null {
    const out: number[] = [];
    for (const [xx, yy] of cells(size(kind), x, y)) {
      if (!this.inb(xx, yy)) return null;
      out.push(this.idx(xx, yy));
    }
    return out;
  }

  addBuilding(kind: Kind, p: number, x: number, y: number, dir: number): B {
    const n = size(kind);
    const tiles = this.footprint(kind, x, y)!;
    const b: B = {
      id: this.nextId++,
      kind,
      p,
      x,
      y,
      n,
      dir,
      item: 0,
      prog: 0,
      ft: false,
      mv: -1,
      inv: new Array(N_ITEMS).fill(0),
      outq: [],
      timer: 0,
      fuel: 0,
      mult: 0,
      burnA: 0,
      build: 0,
      eff: -1,
      rr: 0,
      tap: -1,
      link: 0,
      uin: false,
      upath: [],
      uq: [],
      dep: kind === 'miner' ? this.deposit[this.idx(x, y)] : 0,
      perim: null,
      tiles,
      use: new Array(N_ITEMS).fill(0),
      made: new Array(N_ITEMS).fill(0),
      busyT: 0,
      useRate: new Array(N_ITEMS).fill(0),
      madeRate: new Array(N_ITEMS).fill(0),
      busy: 0,
    };
    this.buildings.set(b.id, b);
    for (const i of tiles) this.bAt[i] = b.id;
    this.version++;
    return b;
  }

  removeBuilding(b: B) {
    this.buildings.delete(b.id);
    for (const i of b.tiles) this.bAt[i] = 0;
    if (b.kind === 'tunnel' && b.link) {
      // Ein- und Ausstieg gehören zusammen: beide verschwinden, der Weg unter der Erde wird frei
      const o = this.buildings.get(b.link);
      const ent = b.uin ? b : o;
      if (ent) for (const i of ent.upath) if (this.uAt[i] === ent.id) this.uAt[i] = 0;
      if (o && o.link === b.id) {
        o.link = 0;
        this.removeBuilding(o);
      }
    }
    this.version++;
  }

  /** Untergrundweg zwischen zwei Feldern (ohne die Endpunkte), kürzester freier Weg auf der Untergrund-Ebene, oder null */
  underPath(a: number, b: number, maxLen = CONFIG.tunnel.maxLen): number[] | null {
    if (a === b) return null;
    const prev = new Map<number, number>([[a, -1]]);
    let front = [a];
    for (let d = 0; d <= maxLen && front.length; d++) {
      const next: number[] = [];
      for (const i of front) {
        const x = i % this.w,
          y = (i - x) / this.w;
        for (let k = 0; k < 6; k++) {
          const [nx, ny] = step(x, y, k);
          if (!this.inb(nx, ny)) continue;
          const j = this.idx(nx, ny);
          if (prev.has(j)) continue;
          if (j === b) {
            const path: number[] = [];
            for (let q = i; q !== a; q = prev.get(q)!) path.push(q);
            return path.reverse();
          }
          if (this.uAt[j] || this.isShaft(j)) continue;
          prev.set(j, i);
          next.push(j);
        }
      }
      front = next;
    }
    return null;
  }
  /** Steht hier ein Ein- oder Ausstieg? (Schächte blockieren den Untergrund) */
  isShaft(i: number) {
    const b = this.buildings.get(this.bAt[i]);
    return !!b && b.kind === 'tunnel';
  }
  /** Untergrundlänge einer Seite (zählt zum Transport-Limit) */
  underLen(p: number) {
    let n = 0;
    for (const b of this.buildings.values()) if (b.p === p && b.kind === 'tunnel' && b.uin) n += b.upath.length;
    return n;
  }

  /** Untergrund graben: Einstieg und Ausstieg setzen und verbinden. Liefert true bei Erfolg. */
  dig(p: number, x0: number, y0: number, x1: number, y1: number, dir: number): boolean {
    if (!this.inb(x0, y0) || !this.inb(x1, y1)) return false;
    const a = this.idx(x0, y0),
      e = this.idx(x1, y1);
    if (a === e || this.bAt[a] || this.bAt[e] || this.uAt[a] || this.uAt[e]) return false;
    if (this.owner[a] !== p + 1 || this.owner[e] !== p + 1) return false;
    const path = this.underPath(a, e);
    if (!path) return false;
    if (this.count(p, 'tunnel') + 2 + path.length > capOf('tunnel', this.players[p].tech)) return false;
    const d = (((dir | 0) % 6) + 6) % 6;
    const first = path.length ? path[0] : e;
    const inDir = dirTo(x0, y0, first % this.w, Math.floor(first / this.w));
    const ent = this.addBuilding('tunnel', p, x0, y0, inDir);
    const ex = this.addBuilding('tunnel', p, x1, y1, d);
    ent.uin = true;
    ent.link = ex.id;
    ex.link = ent.id;
    ent.upath = path;
    for (const i of path) this.uAt[i] = ent.id;
    return true;
  }

  /** Nachbarkacheln eines Gebäudes (rundherum, jede einmal). Enthält nur Koordinaten, keine IDs: bleibt gültig. */
  perimeter(b: B): number[] {
    if (b.perim) return b.perim;
    b.perim = this.around(b.tiles);
    return b.perim;
  }
  around(tiles: number[]): number[] {
    const out: number[] = [];
    for (const i of tiles) {
      const x = i % this.w,
        y = (i - x) / this.w;
      for (let d = 0; d < 6; d++) {
        const [nx, ny] = step(x, y, d);
        if (!this.inb(nx, ny)) continue;
        const j = this.idx(nx, ny);
        if (!tiles.includes(j) && !out.includes(j)) out.push(j);
      }
    }
    return out;
  }

  /** Ist die nötige Forschung für diese Gebäudeart da? */
  canPlaceTech(p: number, kind: Kind) {
    const need = techFor(kind);
    return !need || !!this.players[p].tech[need];
  }

  /** Zahl der eigenen Gebäude einer Art */
  count(p: number, kind: Kind) {
    const g = capGroup(kind);
    let n = 0;
    for (const b of this.buildings.values()) if (b.p === p && capGroup(b.kind) === g) n += 1 + (b.uin ? b.upath.length : 0);
    return n;
  }

  canPlace(p: number, kind: Kind, x: number, y: number): boolean {
    if (kind === 'hq') return false;
    const need = techFor(kind);
    if (need && !this.players[p].tech[need]) return false;
    if (this.count(p, kind) >= capOf(kind, this.players[p].tech)) return false; // Gebäude-Limit
    const fp = this.footprint(kind, x, y);
    if (!fp) return false;
    for (const i of fp) {
      if (this.bAt[i]) return false;
      if (this.owner[i] !== p + 1) return false;
    }
    if (kind === 'miner') {
      const dep = this.deposit[this.idx(x, y)];
      if (!dep) return false;
      const t = MINING[dep].tech;
      if (t && !this.players[p].tech[t]) return false;
    }
    return true;
  }

  // ---------- Befehle (gemeinsame API fuer Spieler und KI) ----------
  apply(c: Cmd) {
    if (c.t === 'dig') {
      this.dig(c.p, c.x0, c.y0, c.x1, c.y1, c.dir);
      return;
    }
    if (c.t === 'place') {
      if (c.kind === 'tunnel') {
        // nur die Laufrichtung eines Ausstiegs lässt sich per place drehen; neue Schächte entstehen über dig
        const ex = this.at(c.x, c.y);
        if (ex && ex.p === c.p && ex.kind === 'tunnel' && !ex.uin) (ex.dir = (((c.dir | 0) % 6) + 6) % 6), this.version++;
        return;
      }
      const ex = this.at(c.x, c.y);
      if (ex && ex.p === c.p && ex.kind === c.kind && BELTLIKE(c.kind)) {
        ex.dir = c.dir;
        if (c.kind === 'belt') this.setTap(ex, c.tap);
        this.version++;
        return;
      }
      // Verteiler direkt auf ein eigenes Band setzen: das Band wird an dieser Stelle ersetzt, die Ware darauf bleibt erhalten.
      // Zu- und Ablauf bleiben, weil Bänder, die hineinzeigen, liefern und wegführende Bänder beliefert werden.
      // Filter: erneut anklicken wechselt die Ware, die geradeaus durchgelassen wird
      if (ex && c.kind === 'filter' && ex.kind === 'filter' && ex.p === c.p) {
        const i = FILTER_ITEMS.indexOf(ex.dep);
        ex.dep = FILTER_ITEMS[(i + 1) % FILTER_ITEMS.length];
        this.version++;
        return;
      }
      if (ex && (c.kind === 'splitter' || c.kind === 'filter') && ex.kind === 'belt' && ex.p === c.p && ex.x === c.x && ex.y === c.y) {
        if (this.owner[this.idx(c.x, c.y)] !== c.p + 1) return;
        const item = ex.item;
        this.removeBuilding(ex);
        const sp = this.addBuilding(c.kind, c.p, c.x, c.y, c.kind === 'filter' ? ex.dir : (((c.dir | 0) % 6) + 6) % 6);
        if (c.kind === 'filter') sp.dep = FILTER_ITEMS[0];
        if (item) sp.outq.push(item);
        return;
      }
      if (!this.canPlace(c.p, c.kind, c.x, c.y)) return;
      const nb = this.addBuilding(c.kind, c.p, c.x, c.y, (((c.dir | 0) % 6) + 6) % 6);
      if (c.kind === 'filter') nb.dep = FILTER_ITEMS[0];
      if (c.kind === 'belt') this.setTap(nb, c.tap);
    } else if (c.t === 'remove') {
      const b = this.at(c.x, c.y);
      if (b && b.p === c.p && b.kind !== 'hq') this.removeBuilding(b);
    } else if (c.t === 'alloc') {
      const ps = this.players[c.p];
      if (!(c.tech in ps.alloc)) return;
      const st = CONFIG.alloc.step;
      let v = Math.max(0, Math.min(100, Math.round((+c.v || 0) / st) * st));
      let others = 0;
      for (const t in ps.alloc) if (t !== c.tech) others += ps.alloc[t];
      ps.alloc[c.tech] = Math.min(v, 100 - others);
    } else if (c.t === 'research') {
      // Forschung im Haupthaus wählen ('' oder dieselbe noch einmal = abbrechen; schon Eingezahltes bleibt erhalten)
      const ps = this.players[c.p];
      if (!c.tech || c.tech === ps.research) {
        ps.research = '';
        return;
      }
      if (!HQ_TECHS.includes(c.tech)) return;
      const cost = techCost(c.tech, ps.tech[c.tech] ?? 0);
      if (!cost || this.gated(c.p, c.tech)) return;
      ps.research = c.tech;
      this.pullTech(c.p, c.tech);
    }
  }

  // ---------- Upgrades (laufen über die Regler automatisch voll) ----------
  /** Abzweig: Das Band nimmt Waren vom angrenzenden eigenen Band in Richtung tap (nicht von einem, das hineinzeigt) */
  setTap(b: B, tap: number | undefined) {
    b.tap = -1;
    if (tap === undefined || tap === null || !(tap >= 0 && tap < 6)) return;
    const t = (tap | 0) === tap ? tap : -1;
    if (t < 0 || t === b.dir) return;
    const src = this.at(...step(b.x, b.y, t));
    if (src && src.p === b.p && BELTLIKE(src.kind)) b.tap = t;
  }

  gated(p: number, tech: string) {
    const need = CONFIG.tech[tech]?.needs;
    return !!need && !this.players[p].tech[need];
  }

  /** Wie viel von item der laufenden Stufe noch fehlt */
  need(p: number, tech: string, item: number) {
    const ps = this.players[p];
    if (this.gated(p, tech)) return 0;
    const cost = techCost(tech, ps.tech[tech]);
    if (!cost) return 0;
    // Brennwert-Kosten: jeder Brennstoff passt, gemessen in Punkten
    if (cost[BRENNWERT]) return ITEMS[item].fuel > 0 ? Math.max(0, cost[BRENNWERT] - ps.fill[tech][BRENNWERT]) : 0;
    if (!cost[item]) return 0;
    return Math.max(0, cost[item] - ps.fill[tech][item]);
  }

  /** n Stück item in die laufende Stufe einzahlen (bei Brennwert-Kosten mit dem Druckfaktor) */
  pay(p: number, tech: string, item: number, n: number) {
    const ps = this.players[p];
    const cost = techCost(tech, ps.tech[tech]);
    if (cost && cost[BRENNWERT]) ps.fill[tech][BRENNWERT] += n * ITEMS[item].fuel;
    else ps.fill[tech][item] += n;
  }

  /** Stufe fertig, sobald alles eingezahlt ist; die nächste beginnt sofort */
  levelUp(p: number, tech: string) {
    const ps = this.players[p];
    const def = CONFIG.tech[tech];
    for (;;) {
      const cost = techCost(tech, ps.tech[tech]);
      if (!cost || this.gated(p, tech)) return;
      for (const k in cost) if (ps.fill[tech][+k] < cost[k]) return;
      for (const k in cost) ps.fill[tech][+k] -= cost[k];
      const lvl = ++ps.tech[tech];
      this.stats[p].levels.push([tech, lvl, this.tick]);
      const multi = def.costs.length > 1 || !!def.endless;
      if (p === 0 && !this.ais[0] && this.ais[1]) this.events.push(multi ? `${def.name} Stufe ${lvl} erforscht` : `${def.name} erforscht`);
      else this.events.push(`${this.named() ? (p ? 'Rot' : 'Blau') : 'KI'} erforscht ${def.name} ${lvl}`);
    }
  }

  /** Ein Stück, das an einem Druckgebäude ankommt: Kategorie, in die es abgezweigt wird, oder '' für Druck.
   *  Gewichtet nach den Reglern der Kategorien, die das Stück gerade brauchen; der Rest (100 - Summe) ist Druck. */
  divert(p: number, item: number): string {
    const ps = this.players[p];
    let sum = 0;
    const el: string[] = [];
    for (const t in ps.alloc)
      if (ps.alloc[t] > 0 && this.need(p, t, item) > 0) {
        el.push(t);
        sum += ps.alloc[t];
      }
    if (!sum) return '';
    for (const t of el) ps.cred[t] += ps.alloc[t];
    ps.cred.druck += 100 - sum;
    let best = 'druck';
    for (const t of el) if (ps.cred[t] > ps.cred[best]) best = t;
    ps.cred[best] -= 100;
    return best === 'druck' ? '' : best;
  }

  /** Die gewählte Forschung holt sich aus dem Haupthaus-Lager, was ihr fehlt. Ist die Stufe fertig, endet die Forschung:
   *  die nächste wählt der Spieler bewusst (die Front-Regler bedienen sich nicht am Lager). */
  pullStore(p: number) {
    const ps = this.players[p];
    if (ps.research) this.pullTech(p, ps.research);
  }

  /** Aus dem Lager einzahlen, was der laufenden Stufe fehlt */
  pullTech(p: number, t: string) {
    const ps = this.players[p];
    const cost = techCost(t, ps.tech[t]);
    if (!cost || this.gated(p, t)) return;
    let moved = false;
    // bei Brennwert-Kosten zählt jeder Brennstoff; wertvollere zuerst, damit wenige Stücke reichen
    const keys = cost[BRENNWERT] ? ITEMS.map((_, k) => k).filter((k) => ITEMS[k].fuel > 0).sort((a, b) => ITEMS[b].fuel - ITEMS[a].fuel || a - b) : Object.keys(cost).map(Number);
    for (const k of keys) {
      const need = this.need(p, t, k);
      if (need <= 0) continue;
      const n = Math.min(ps.store[k], cost[BRENNWERT] ? Math.ceil(need / ITEMS[k].fuel) : need);
      if (n > 0) {
        ps.store[k] -= n;
        this.pay(p, t, k, n);
        moved = true;
      }
    }
    if (!moved) return;
    const before = ps.tech[t];
    this.levelUp(p, t);
    if (ps.tech[t] !== before && ps.research === t) ps.research = '';
  }

  /** Seiten heißen Blau/Rot statt Du/KI: KI gegen KI oder Mensch gegen Mensch */
  named() {
    return !!this.ais[0] || !this.ais[1];
  }

  /** Prüfsumme des Spielstands (FNV-1a). Beide Rechner im Mehrspieler müssen beim selben Tick denselben Wert haben. */
  hash() {
    let h = 2166136261;
    const add = (n: number) => {
      h ^= n | 0;
      h = Math.imul(h, 16777619);
    };
    add(this.tick);
    add(this.winner);
    for (let i = 0; i < this.v.length; i++) {
      add(this.v[i]);
      add(this.owner[i]);
    }
    for (const b of this.buildings.values()) {
      add(b.id); add(b.x); add(b.y); add(b.dir); add(b.item); add(b.prog); add(b.timer); add(b.fuel); add(b.mult); add(b.burnA); add(b.build); add(b.eff); add(b.tap); if (b.kind === 'belt') add(b.rr); if (b.kind === 'filter') add(b.dep); if (b.kind === 'tunnel') { add(b.link); add(b.upath.length); for (const v of b.uq) add(v); }
      for (const n of b.inv) add(n);
      add(b.outq.length);
    }
    for (const p of this.players) {
      for (const n of p.store) add(n);
      for (const k in p.tech) add(p.tech[k]);
      for (const k in p.alloc) add(p.alloc[k]);
      for (const k in p.fill) for (const n of p.fill[k]) add(n);
      for (const k in p.cred) add(p.cred[k]);
      add(HQ_TECHS.indexOf(p.research) + 1);
    }
    return h >>> 0;
  }

  // ---------- Simulation ----------
  step() {
    if (this.winner >= 0) return;
    const was = this.winner;
    for (const ai of this.ais) if (ai && this.tick % ai.cfg.thinkInterval === 0) for (const c of ai.think(this)) this.queue.push(c);
    const q = this.queue;
    this.queue = [];
    for (const c of q) this.apply(c);

    for (const b of this.buildings.values()) this.updateBuilding(b);
    for (const b of this.buildings.values()) if (BELTLIKE(b.kind)) this.updateBelt(b);
    if (this.tick % CONFIG.territory.updateEvery === 0) {
      this.pullStore(0);
      this.pullStore(1);
      this.updateTerritory();
    }

    this.tick++;
    if (this.tick % Sim.SAMPLE === 0) this.sample();
    if (this.winner < 0 && this.timeLimit > 0 && this.tick >= this.timeLimit * 60 * CONFIG.ticksPerSecond) {
      const [a, b] = this.territoryCount();
      this.winner = a > b ? 0 : b > a ? 1 : 2;
      this.endReason = 'Zeit abgelaufen: Gebietsanteil entscheidet';
    }
    if (was < 0 && this.winner >= 0 && this.tick % Sim.SAMPLE !== 0) this.sample(); // Schlusspunkt
  }

  canEverAccept(kind: Kind, item: number) {
    if (RECIPES[kind]) return !!RECIPES[kind].input[item];
    if (PRESSURE[kind]) return PRESSURE[kind].fuels.includes(item);
    if (kind === 'hq') return !ITEMS[item].raw;
    return false;
  }

  accept(b: B, item: number): boolean {
    const r = RECIPES[b.kind];
    if (r) {
      const q = r.input[item];
      if (q && b.inv[item] < q * 2 + 2) {
        b.inv[item]++;
        return true;
      }
      return false;
    }
    const pr = PRESSURE[b.kind];
    if (pr) {
      if (!pr.fuels.includes(item)) return false;
      let held = 0;
      for (const f of pr.fuels) held += b.inv[f];
      if (held < pr.cap) {
        // Regler: ein Teil der Lieferungen läuft in die Upgrades statt ins Feuer
        const t = this.divert(b.p, item);
        if (t) {
          const st = this.stats[b.p];
          st.diverted[item]++;
          st.divertedBy[t] = (st.divertedBy[t] ?? 0) + 1;
          // was das Stück verbrannt an Druck gebracht hätte (volle Aufbaustufe, aktuelle Druckstärke)
          st.forgone += pr.strength * ITEMS[item].fuel * pr.burnTicks;
          this.pay(b.p, t, item, 1);
          b.made[item]++; // als "abgezweigt" gezählt (Druckgebäude erzeugen sonst nichts)
          this.levelUp(b.p, t);
        } else b.inv[item]++;
        return true;
      }
      return false; // Druckgebäude sind Endpunkte: voll heißt, das Band staut sich
    }
    if (b.kind === 'hq') {
      // Haupthaus nimmt alle veredelten Stoffe für die Forschung an
      if (ITEMS[item].raw) return false;
      this.players[b.p].store[item]++;
      this.stats[b.p].toHq[item]++;
      b.use[item]++;
      return true;
    }
    if (b.kind === 'trash') {
      // Müllschlucker: nimmt alles an und vernichtet es
      b.use[item]++;
      this.stats[b.p].trashed[item]++;
      return true;
    }
    if (b.kind === 'filter' && b.outq.length < 1) {
      b.outq.push(item);
      return true;
    }
    if (b.kind === 'splitter' && b.outq.length < 2) {
      b.outq.push(item);
      return true;
    }
    return false;
  }

  updateBuilding(b: B) {
    const ps = this.players[b.p];
    const r = RECIPES[b.kind];
    const pr = PRESSURE[b.kind];
    if (b.kind === 'miner') {
      const base = MINING[b.dep]?.time ?? 40;
      const interval = Math.max(5, Math.trunc((base * 100) / (100 + CONFIG.minerTechBonus * ps.tech.miner)));
      if (b.outq.length < 3) {
        b.busyT++;
        b.timer++;
        if (b.timer >= interval) {
          b.timer = 0;
          b.outq.push(b.dep);
          b.made[b.dep]++;
        }
      }
    } else if (r) {
      const [out, qty] = r.output;
      if (b.timer > 0) {
        b.busyT++;
        b.timer++;
        if (b.timer >= r.time) {
          b.timer = 0;
          for (let k = 0; k < qty; k++) b.outq.push(out);
          b.made[out] += qty;
        }
      } else if (b.outq.length <= qty) {
        let ok = true;
        for (const k in r.input) if (b.inv[+k] < r.input[k]) ok = false;
        if (ok) {
          for (const k in r.input) {
            b.inv[+k] -= r.input[k];
            b.use[+k] += r.input[k];
          }
          b.timer = 1;
        }
      }
    } else if (pr) {
      if (b.fuel > 0) b.fuel--;
      if (b.fuel === 0) {
        // bester vorhandener Brennstoff zuerst
        let best = 0;
        for (const f of pr.fuels) if (b.inv[f] > 0 && (!best || ITEMS[f].fuel > ITEMS[best].fuel)) best = f;
        if (best) {
          b.inv[best]--;
          b.use[best]++;
          this.stats[b.p].burned[best]++;
          b.fuel = Math.trunc((pr.burnTicks * (100 + CONFIG.feedTechBonus * (this.players[b.p].tech.feed ?? 0))) / 100);
          b.mult = ITEMS[best].fuel;
          b.burnA = best;
        } else (b.mult = 0), (b.burnA = 0);
      }
      if (b.mult > 0 && b.build < pr.buildTicks) b.build++;
      if (b.mult > 0) b.busyT++;
    }
    if (!BELTLIKE(b.kind) && b.kind !== 'splitter') this.rollStats(b);
    if (b.outq.length) this.tryOutput(b);
  }

  rollStats(b: B) {
    const win = CONFIG.statWindow;
    if ((this.tick + b.id) % win !== 0) return;
    const f = (60 * CONFIG.ticksPerSecond) / win;
    for (let k = 0; k < N_ITEMS; k++) {
      b.useRate[k] = b.use[k] * f;
      b.madeRate[k] = b.made[k] * f;
      b.use[k] = 0;
      b.made[k] = 0;
    }
    b.busy = Math.trunc((b.busyT * 100) / win);
    b.busyT = 0;
  }

  tryOutput(b: B) {
    const item = b.outq[0];
    if (b.kind === 'filter') return this.filterOut(b, item);
    const per = this.perimeter(b);
    const n = per.length;
    const producer = b.kind === 'miner' || !!RECIPES[b.kind];
    // Produzenten liefern direkt an angrenzende Verarbeitung, die den Stoff braucht; sonst auf Bänder
    if (producer) {
      let hasDirect = false;
      for (let k = 0; k < n; k++) {
        const t = this.buildings.get(this.bAt[per[(b.rr + k) % n]]);
        if (t && t.p === b.p && t !== b && RECIPES[t.kind] && this.canEverAccept(t.kind, item)) {
          hasDirect = true;
          if (this.accept(t, item)) {
            b.outq.shift();
            b.rr = (b.rr + k + 1) % n;
            return;
          }
        }
      }
      if (hasDirect) return;
    }
    for (let k = 0; k < n; k++) {
      const ti = per[(b.rr + k) % n];
      const t = this.buildings.get(this.bAt[ti]);
      if (!t || t.p !== b.p || !BELTLIKE(t.kind) || t.item) continue;
      const [nx, ny] = step(t.x, t.y, t.dir);
      if (this.inb(nx, ny) && this.bAt[this.idx(nx, ny)] === b.id) continue; // zeigt hinein
      t.item = item;
      t.prog = 0;
      t.ft = false;
      t.mv = this.tick;
      b.outq.shift();
      b.rr = (b.rr + k + 1) % n;
      return;
    }
  }

  /** Filter: die eingestellte Ware läuft geradeaus weiter, alles andere zur Seite (Müllschlucker zuerst, sonst wegführende Bänder) */
  filterOut(b: B, item: number) {
    const put = (t: B | null | undefined, fwd: boolean) => {
      if (!t || t.p !== b.p || t === b) return false;
      if (BELTLIKE(t.kind)) {
        if (t.item) return false;
        const [nx, ny] = step(t.x, t.y, t.dir);
        if (this.inb(nx, ny) && this.bAt[this.idx(nx, ny)] === b.id) return false; // zeigt hinein
        t.item = item;
        t.prog = 0;
        t.ft = false;
        t.mv = this.tick;
        return true;
      }
      if (!fwd && t.kind !== 'trash') return false;
      return this.accept(t, item);
    };
    if (item === b.dep || !b.dep) {
      if (put(this.at(...step(b.x, b.y, b.dir)), true)) b.outq.shift();
      return;
    }
    const sides: B[] = [];
    for (let d = 0; d < 6; d++) {
      if (d === b.dir) continue;
      const t = this.at(...step(b.x, b.y, d));
      if (t && t.p === b.p) sides.push(t);
    }
    sides.sort((a, c) => (a.kind === 'trash' ? 0 : 1) - (c.kind === 'trash' ? 0 : 1));
    for (const t of sides)
      if (put(t, false)) {
        b.outq.shift();
        return;
      }
  }

  updateBelt(b: B) {
    // Ausstieg holt die vorderste Ware aus dem Untergrund, sobald sie angekommen ist
    if (b.kind === 'tunnel' && !b.uin && b.link && !b.item) {
      const e = this.buildings.get(b.link);
      if (e && e.uq.length && e.uq[1] <= this.tick) {
        b.item = e.uq[0];
        e.uq.splice(0, 2);
        b.prog = 0;
        b.ft = true;
        b.mv = this.tick;
      }
    }
    if (!b.item || b.mv === this.tick) return;
    const speed = CONFIG.belt.speed + CONFIG.belt.speedPerTech * this.players[b.p].tech.belt;
    if (b.prog < 1000) b.prog = Math.min(1000, b.prog + speed);
    if (b.prog < 1000) return;
    if (b.kind === 'tunnel') {
      // Einstieg: Ware geht unter die Erde und braucht für den Weg so lange wie auf einem Band derselben Länge
      if (!b.uin) {
        if (!b.link) return; // Ausstieg ohne Einstieg
      } else {
        if (!b.link) return;
        const len = b.upath.length + 1;
        if (b.uq.length / 2 >= len) return; // Untergrund voll
        b.uq.push(b.item, this.tick + Math.ceil((len * 1000) / speed));
        b.item = 0;
        return;
      }
    }
    // Ziele: das Feld in Laufrichtung und jedes Band, das hier abzweigt. Gibt es Abzweige, wechseln sich die Ziele
    // reihum ab (wie ein Verteiler); ist ein Ziel voll, bekommt das nächste die Ware.
    const fwd = this.at(...step(b.x, b.y, b.dir));
    const outs: B[] = [];
    if (fwd && fwd.p === b.p) outs.push(fwd);
    if (b.kind === 'belt')
      for (let d = 0; d < 6; d++) {
        if (d === b.dir) continue;
        const c = this.at(...step(b.x, b.y, d));
        if (c && c.kind === 'belt' && c.p === b.p && c.tap === opp(d) && c !== fwd) outs.push(c);
      }
    const n = outs.length;
    if (!n) return;
    const start = n > 1 ? b.rr % n : 0;
    for (let k = 0; k < n; k++) {
      const i = (start + k) % n;
      if (this.give(b, outs[i], outs[i] === fwd)) {
        if (n > 1) b.rr = (i + 1) % n;
        return;
      }
    }
  }

  /** Ware von Band b an t weitergeben (fwd: t liegt in Laufrichtung) */
  give(b: B, t: B, fwd: boolean): boolean {
    if (BELTLIKE(t.kind)) {
      if (t.item || (fwd && t.dir === opp(b.dir))) return false;
      t.item = b.item;
      t.prog = 0;
      t.ft = false;
      t.mv = this.tick;
      b.item = 0;
      return true;
    }
    if (!fwd) return false;
    if (this.accept(t, b.item)) {
      b.item = 0;
      return true;
    }
    return false;
  }

  pressureOf(b: B): [number, number] {
    if (b.kind === 'hq') return [CONFIG.hq.strength * 10, CONFIG.hq.reach];
    const def = PRESSURE[b.kind];
    if (def && b.mult > 0) {
      const ramp = Math.min(b.build, def.buildTicks);
      const pw = 100 + CONFIG.powerTechBonus * (this.players[b.p].tech.power ?? 0);
      const S = Math.trunc((Math.trunc((def.strength * 10 * b.mult * ramp) / def.buildTicks) * pw) / 100);
      return [S, def.reach];
    }
    return [0, 0];
  }

  updateTerritory() {
    const { pp, pa, v, owner, zX2, zY, zTiles } = this;
    const NZ = zTiles.length;
    const zp = new Int32Array(NZ),
      za = new Int32Array(NZ);
    // Druck je Seite und Farbe (Maske 0 = farblos: Haupthaus; 1..6 Grund- und Mischfarben)
    const col = [0, 1].map(() => Array.from({ length: 8 }, () => new Int32Array(NZ)));
    // Druck eines Gebäudes auf alle Zonen verteilen: S * exp(-d / reach) (Tabelle in Q16).
    // d = Abstand vom Schwerpunkt des Gebäudes zum Mittelpunkt der Zone in Kachelbreiten, ganzzahlig gerechnet in Zehnteln.
    const spread = (b: B, S: number, R: number, fn: (z: number, add: number) => void) => {
      const [sx, sy] = centroidN(b.n, b.x, b.y);
      const nn = b.n * b.n;
      const tab = falloff(R);
      const n = tab.length;
      for (let z = 0; z < NZ; z++) {
        const q = d2x4(b.n * zX2[z] - sx, b.n * zY[z] - sy); // 4 * n^2 * d^2
        const d10 = isqrt(Math.trunc((25 * q) / nn));
        if (d10 >= n) continue;
        const add = Math.trunc((S * tab[d10]) / 65536);
        if (add) fn(z, add);
      }
    };
    const act: [B, number, number][] = [];
    const press = [0, 0];
    for (const b of this.buildings.values()) {
      const [S, R] = this.pressureOf(b);
      if (!S) {
        // brennt nicht: Wirkung trotzdem mit Nennstärke messen (was es bewirken würde), sonst setzt Brennstoffmangel die Bewertung zurück
        const def = PRESSURE[b.kind];
        if (def) act.push([b, def.strength * 10, def.reach]);
        continue; // trägt nichts zum Gebiet bei
      }
      act.push([b, S, R]);
      if (PRESSURE[b.kind]) {
        this.stats[b.p].pressure += S * CONFIG.territory.updateEvery;
        press[b.p] += S;
      }
      const arr = b.p === 0 ? zp : za;
      const ca = col[b.p][b.kind === 'hq' ? 0 : ITEMS[b.burnA].mask];
      spread(b, S, R, (z, add) => {
        arr[z] += add;
        ca[z] += add;
      });
    }
    this.pressNow = press;
    // Wirkung je Druckgebäude: Anteil seines Drucks, der etwas bewegt. Auf einer Zone, die schon voll eigen ist,
    // zählt nur der Teil, der gegnerischen Druck aufhebt; der Rest verpufft (altes Gebäude im Kernland).
    {
      const max = CONFIG.territory.max;
      for (const [b, S, R] of act) {
        if (!PRESSURE[b.kind]) continue;
        const own = b.p === 0 ? zp : za,
          en = b.p === 0 ? za : zp;
        const sg = b.p === 0 ? 1 : -1;
        let tot = 0,
          use = 0;
        spread(b, S, R, (z, add) => {
          tot += add;
          const vv = sg * v[zTiles[z][0]];
          const u = vv < max ? 1000 : own[z] > 0 ? Math.min(1000, Math.trunc((en[z] * 1000) / own[z])) : en[z] > 0 ? 1000 : 0;
          use += Math.trunc((add * u) / 1000);
        });
        b.eff = tot ? Math.trunc((use * 100) / tot) : 0;
      }
    }
    const max = CONFIG.territory.max,
      crit = CONFIG.territory.critical,
      gain = CONFIG.territory.gain;
    let changed = false;
    // Farbkreislauf, Druck gegen Druck: Jede Farbe einer Seite wirkt mit dem Faktor gegen den Farbmix des Gegners in
    // derselben Zone (gewichtet nach dessen Anteilen). Ohne Gegendruck zählt sie einfach.
    const F = FACTOR;
    const eff = (a: number, z: number, tot: number, foeTot: number) => {
      if (!foeTot || !tot) return tot;
      const ca = col[a],
        cb = col[1 - a];
      let sum = 0;
      for (let m = 0; m < 8; m++) {
        const P = ca[m][z];
        if (!P) continue;
        let f = 0;
        for (let n = 0; n < 8; n++) if (cb[n][z]) f += cb[n][z] * F[m][n];
        sum += Math.trunc((P * Math.trunc(f / foeTot)) / 1000);
      }
      return sum;
    };
    for (let z = 0; z < NZ; z++) {
      const i0 = zTiles[z][0];
      // Druck wirkt überproportional (P^1,5): Konzentration setzt sich gegen gleich viel, aber verteilten Gegendruck durch.
      // Verteidigung im eigenen Gebiet zählt nur zu defense % (Angriff hat Vorteil, Fronten bleiben in Bewegung)
      const o0 = owner[i0];
      const D = CONFIG.territory.defense;
      const dp = eff(0, z, zp[z], za[z]),
        da = eff(1, z, za[z], zp[z]);
      const net = boost(o0 === 1 ? Math.trunc((dp * D) / 100) : dp) - boost(o0 === 2 ? Math.trunc((da * D) / 100) : da);
      let nv = v[i0];
      if (net !== 0) {
        nv += Math.trunc((net * gain) / 10);
        if (nv > max) nv = max;
        if (nv < -max) nv = -max;
      }
      let o = owner[i0];
      if (nv >= crit && o !== 1) {
        o = 1;
        changed = true;
      } else if (nv <= -crit && o !== 2) {
        o = 2;
        changed = true;
      }
      // vorherrschende Farbe je Seite (für die Anzeige)
      let m0 = 0,
        m1 = 0;
      for (let m = 1; m < 8; m++) {
        if (col[0][m][z] > col[0][m0][z]) m0 = m;
        if (col[1][m][z] > col[1][m1][z]) m1 = m;
      }
      for (const i of zTiles[z]) {
        v[i] = nv;
        owner[i] = o;
        pp[i] = zp[z];
        pa[i] = za[z];
        this.ep[i] = m0;
        this.ea[i] = m1;
      }
    }
    if (!changed) return;
    // Gebäude auf verlorenem Gebiet gehen verloren
    const lost: B[] = [];
    for (const b of this.buildings.values()) if (b.tiles.some((i) => owner[i] !== b.p + 1)) lost.push(b);
    for (const b of lost) {
      this.removeBuilding(b);
      if (b.kind === 'hq') {
        this.winner = 1 - b.p;
        this.endReason = this.named() ? `Das Haupthaus von ${b.p ? 'Rot' : 'Blau'} ist übernommen` : b.p === 0 ? 'Dein Haupthaus wurde übernommen' : 'Das Haupthaus der KI ist übernommen';
      }
    }
  }

  sample() {
    const terr = this.territoryCount();
    for (const p of [0, 1]) if (terr[p] > this.stats[p].maxTerr) this.stats[p].maxTerr = terr[p];
    this.samples.push({
      tick: this.tick,
      terr,
      press: [Math.trunc(this.pressNow[0] / 10), Math.trunc(this.pressNow[1] / 10)],
      alloc: [{ ...this.players[0].alloc }, { ...this.players[1].alloc }],
      tech: [{ ...this.players[0].tech }, { ...this.players[1].tech }],
    });
  }

  territoryCount(): [number, number] {
    let a = 0,
      b = 0;
    for (let i = 0; i < this.owner.length; i++) {
      if (this.owner[i] === 1) a++;
      else if (this.owner[i] === 2) b++;
    }
    return [a, b];
  }

  // Wie sicher das Haupthaus ist: kleinster eigener Besitzanteil seiner Kacheln (positiv = gehalten)
  hqValue(p: number) {
    const hq = this.buildings.get(this.hqId[p]);
    if (!hq) return -CONFIG.territory.max;
    let m = CONFIG.territory.max;
    for (const i of hq.tiles) {
      const val = this.v[i] * (p === 0 ? 1 : -1);
      if (val < m) m = val;
    }
    return m;
  }
}
