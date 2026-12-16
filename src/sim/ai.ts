import { AIConfig, aiConfig, Bl, capOf, CONFIG, G, ITEM, ITEMS, Kind, PRESSURE, R, RECIPES, size, techCost } from '../config';
import { AQ, AR, centroidU, dirTo, fromQ, hexDist, opp, SHAPES, step, toQ, ux, uy } from '../hex';
import type { B, Cmd, Sim } from './sim';
import { rng } from './rng';

// Die KI liest den Zustand und gibt nur Befehle zurueck: dieselbe API wie der Spieler.

interface Pos {
  x: number;
  y: number;
  kind: Kind;
}
interface Node extends Pos {
  belts: number[]; // Kachelindizes der Zuleitung
}
interface Chain {
  src: Pos;
  nodes: Node[];
  purpose: 'front' | 'hq' | 'feed'; // feed: Schmelze, die nur einen Hochofen mit Barren versorgt
  kern?: boolean;
}

export class AI {
  p: number;
  rand: () => number;
  chains: Chain[] = [];
  clusters: Pos[] = [];
  mixers = 0;
  prisms = 0;
  hqNext = false; // nächstes Nest liefert ins Haupthaus
  res = new Set<number>();
  sim!: Sim;
  cfg: AIConfig;
  profile: string;

  constructor(p: number, seed: number, profile = 'normal') {
    this.p = p;
    this.profile = profile;
    this.cfg = aiConfig(profile);
    this.rand = rng(seed);
  }

  think(sim: Sim): Cmd[] {
    this.sim = sim;
    this.res.clear();
    const cmds: Cmd[] = [];
    const minutes = sim.tick / (60 * CONFIG.ticksPerSecond);

    this.validate();

    // Forschung im Haupthaus: dieselbe Wahl wie beim Menschen. Zuerst Stufe 2; Gebäude-Limits, sobald sie voll sind;
    // ab prismMinute Stufe 3; sonst Band- und Bohrertempo, wenn das Lager sie schon bezahlen kann.
    const ps = sim.players[this.p];
    const value = ITEMS.reduce((a, it, k) => a + it.fuel * ps.store[k], 0); // Lager in Edelstein-Punkten
    const outOf = (c: Chain) => RECIPES[c.src.kind]?.output[0] ?? 0;
    // Kann die KI diese Ware ins Haupthaus bringen? Einzelsteine immer (eigenes Nest), Misch-/Prismasteine nur aus einem Werk
    const supplies = (item: number) => !!AI.REF[ITEMS[item].mask] || this.chains.some((c) => outOf(c) === item && this.bAt(c.src));
    const costOk = (t: string) => {
      if (this.cfg.skip?.includes(t)) return false;
      const c = techCost(t, ps.tech[t]);
      if (!c || sim.gated(this.p, t)) return false;
      return Object.keys(c).every((k) => +k === 0 || supplies(+k));
    };
    const full = (k: Kind) => sim.count(this.p, k) >= capOf(k, ps.tech);
    if (!ps.research) {
      const ok = (t: string) => {
        if (!costOk(t)) return false;
        const c = techCost(t, ps.tech[t])!;
        return c[0] === undefined || value + ps.fill[t][0] >= c[0];
      };
      const transLow = sim.count(this.p, 'belt') + 80 >= capOf('belt', ps.tech);
      const pick = transLow && costOk('transCap')
        ? 'transCap'
        : !ps.tech.tier2
        ? 'tier2'
        : full('outpost') && costOk('outCap')
          ? 'outCap'
          : full('tower') && costOk('towerCap')
            ? 'towerCap'
            : !ps.tech.tier3 && minutes >= this.cfg.prismMinute && ok('tier3')
              ? 'tier3'
              : ps.tech.tier3 && ok('feed') && ps.tech.feed <= ps.tech.power
                ? 'feed'
                : ok('power') && ps.tech.power <= Math.min(ps.tech.belt, ps.tech.miner) + 1
                ? 'power'
                : ['belt', 'miner'].filter(ok).sort((a, b) => ps.tech[a] - ps.tech[b])[0];
      if (pick) cmds.push({ t: 'research', p: this.p, tech: pick });
    }
    // Ware, die die laufende Forschung noch braucht (0 = jeder Edelstein)
    let needItem = 0;
    const cur = ps.research;
    if (cur) {
      const c = techCost(cur, ps.tech[cur]);
      if (c) for (const k in c) if (+k && ps.fill[cur][+k] + ps.store[+k] < c[k]) needItem = +k;
    }
    // Die erste Kette liefert ins Haupthaus, bis Stufe 2 und je eine Stufe Band und Bohrer bezahlt sind; dann geht sie an die Front.
    // Später liefert wieder eine Kette dorthin: für Stufe 3 und für Limit-Stufen (dann in der verlangten Farbe).
    const wantTier3 = minutes >= this.cfg.prismMinute && !ps.tech.tier3;
    const needHq = !ps.tech.tier2 || wantTier3 || !!needItem;
    const hc = this.chains.find((c) => c.purpose === 'hq');
    const toFront = (c: Chain) => {
      for (const n of c.nodes)
        for (const t of n.belts) cmds.push({ t: 'remove', p: this.p, x: t % sim.w, y: Math.floor(t / sim.w) });
      c.nodes = [];
      c.purpose = 'front';
    };
    if (hc && (!needHq || (needItem && outOf(hc) !== needItem && ps.tech.tier2))) {
      toFront(hc);
      return cmds;
    }
    if (needHq && !hc && ps.tech.tier2) {
      const own = this.hq(this.p);
      const mixOk = needItem && !AI.REF[ITEMS[needItem].mask];
      const c = this.chains
        .filter(
          (c) =>
            c.purpose === 'front' &&
            this.bAt(c.src) &&
            RECIPES[c.src.kind] &&
            (!needItem || outOf(c) === needItem) &&
            (mixOk || (!c.src.kind.startsWith('mix') && !c.nodes.some((n) => n.kind.startsWith('mix')) && !this.touches(c.src.kind, c.src.x, c.src.y, (b) => b.kind.startsWith('mix')))),
        )
        .sort((a, b) => (own ? hexDist(a.src.x, a.src.y, own.x, own.y) - hexDist(b.src.x, b.src.y, own.x, own.y) : 0))[0];
      if (c) {
        for (const n of c.nodes)
          for (const t of n.belts) cmds.push({ t: 'remove', p: this.p, x: t % sim.w, y: Math.floor(t / sim.w) });
        c.nodes = [];
        c.purpose = 'hq';
        return cmds;
      }
      // keine freie Kette: ein neues Nest liefert ins Haupthaus (in der verlangten Farbe)
      const cols = needItem ? (AI.REF[ITEMS[needItem].mask] ? [ITEMS[needItem].mask] : []) : this.colorOrder();
      this.hqNext = true;
      for (const col of cols) if (this.buildCluster(cmds, col)) return cmds;
      this.hqNext = false;
    }

    // Druckgebäude im Kernland verpuffen: abbauen, damit die Zuleitung frei wird und die Kette an der Front neu verlängert
    if (this.dropWaste(cmds)) return cmds;

    // nach dem Plan weiter wachsen: Produktionsnester in der Farbe, die den Druck des Gegners schlägt
    const cm = this.cfg.clusterMinutes;
    const last = cm[cm.length - 1];
    const want = Math.min(20, cm.filter((m) => minutes >= m).length + (minutes > last ? Math.floor((minutes - last) / 3) : 0));
    if (this.clusters.length < want) for (const col of this.colorOrder()) if (this.buildCluster(cmds, col)) return cmds;
    // Mischwerke: zwei Farben zugleich, doppelter Grunddruck
    if (ps.tech.tier2 && minutes >= this.cfg.mixMinute && this.mixers < Math.floor((minutes - this.cfg.mixMinute) / 6) + 1 && this.mixers < 4 && this.buildMixer(cmds)) return cmds;

    // Prismenwerke (Stufe 3): alle drei Farben zugleich
    if (ps.tech.tier3 && this.prisms < Math.min(3, Math.floor((minutes - this.cfg.prismMinute) / 6) + 1) && this.buildPrism(cmds)) return cmds;

    const open = this.chains
      .filter((c) => (c.purpose === 'hq' ? c.nodes.length < 1 : c.nodes.length < this.cfg.maxChainNodes))
      .sort((a, b) => a.nodes.length - b.nodes.length);
    for (const c of open) if (this.extend(c, cmds)) return cmds;
    // Nichts anderes moeglich: vorhandene Ketten weiter verlaengern
    if (minutes >= 8)
      for (const c of this.chains)
        if (c.purpose === 'front' && c.nodes.length < this.cfg.maxChainNodes * 2 && this.extend(c, cmds)) return cmds;
    return cmds;
  }

  // ---------- Farbwahl ----------
  /** Druck des Gegners nach Grundfarbe (Mischfarben zählen für beide) */
  foeColors(): Record<number, number> {
    const out: Record<number, number> = { [R]: 0, [G]: 0, [Bl]: 0 };
    for (const b of this.sim.buildings.values()) {
      if (b.p === this.p || !PRESSURE[b.kind] || !b.burnA) continue;
      const m = ITEMS[b.burnA].mask;
      for (const c of [R, G, Bl]) if (m & c) out[c] += PRESSURE[b.kind].strength;
    }
    return out;
  }
  /** Reihenfolge der Farben für das nächste Nest: zuerst die Farbe, die die stärkste Gegnerfarbe schlägt */
  colorOrder(): number[] {
    const beat: Record<number, number> = { [R]: Bl, [G]: R, [Bl]: G }; // Farbe, die c schlägt
    const all = this.cfg.palette ?? [R, G, Bl];
    if (this.cfg.counter) {
      const fc = this.foeColors();
      const top = [...all].sort((a, b) => fc[b] - fc[a] || a - b)[0];
      if (fc[top] > 0) return [beat[top], ...all.filter((c) => c !== beat[top])];
    }
    const k = this.clusters.length % 3;
    return [...all.slice(k), ...all.slice(0, k)];
  }

  wasteSince = new Map<number, number>();
  dropWaste(cmds: Cmd[]): boolean {
    const s = this.sim;
    const W = CONFIG.waste;
    const dt = this.cfg.thinkInterval;
    let drop: [Chain, number] | null = null;
    for (const c of this.chains) {
      if (c.purpose !== 'front') continue;
      for (let i = 0; i < c.nodes.length; i++) {
        const b = this.bAt(c.nodes[i]);
        if (!b || !PRESSURE[b.kind] || b.eff < 0) continue;
        // Leckender Zähler: Zeit unter der Schwelle zählt voll, Zeit darüber baut ihn halb so schnell ab,
        // damit Schwanken um die Schwelle die Uhr nicht zurücksetzt
        const cnt = Math.max(0, (this.wasteSince.get(b.id) ?? 0) + (b.eff < W.below ? dt : -dt / 2));
        this.wasteSince.set(b.id, cnt);
        if (!drop && cnt >= W.ticks) drop = [c, i];
      }
    }
    if (!drop) return false;
    const [c, i] = drop;
    const n = c.nodes[i];
    const b = this.bAt(n)!;
    this.wasteSince.delete(b.id);
    cmds.push({ t: 'remove', p: this.p, x: b.x, y: b.y });
    for (const t of n.belts) cmds.push({ t: 'remove', p: this.p, x: t % s.w, y: Math.floor(t / s.w) });
    c.nodes.splice(i, 1);
    return true;
  }

  // ---------- Hilfen ----------
  get me() {
    return this.p + 1;
  }
  bAt(pos: Pos): B | undefined {
    const b = this.sim.at(pos.x, pos.y);
    return b && b.kind === pos.kind && b.p === this.p && b.x === pos.x && b.y === pos.y ? b : undefined;
  }
  free(x: number, y: number) {
    const s = this.sim;
    if (!s.inb(x, y)) return false;
    const i = s.idx(x, y);
    return !s.bAt[i] && s.owner[i] === this.me && !this.res.has(i);
  }
  fits(kind: Kind, x: number, y: number, avoidDeposit = true) {
    const s = this.sim;
    const fp = s.footprint(kind, x, y);
    if (!fp) return false;
    for (const i of fp) {
      if (s.bAt[i] || s.owner[i] !== this.me || this.res.has(i)) return false;
      if (avoidDeposit && s.deposit[i]) return false;
    }
    return true;
  }
  reserve(kind: Kind, x: number, y: number) {
    for (const i of this.footprint(kind, x, y)) this.res.add(i);
  }
  /** Ankerstellen, an denen ein Gebäude dieser Art an die Kacheln tiles grenzt (ohne sie zu überdecken) */
  anchorsAround(kind: Kind, tiles: number[]): [number, number][] {
    const s = this.sim;
    const out: [number, number][] = [];
    const seen = new Set<number>();
    const shape = SHAPES[size(kind)];
    for (const t of s.around(tiles)) {
      const tx = t % s.w,
        ty = (t - tx) / s.w;
      const tq = toQ(tx, ty);
      for (const [dq, dr] of shape) {
        const ay = ty - dr,
          ax = fromQ(tq - dq, ay);
        if (!s.inb(ax, ay)) continue;
        const k = s.idx(ax, ay);
        if (seen.has(k)) continue;
        seen.add(k);
        const fp = s.footprint(kind, ax, ay);
        if (!fp || fp.some((i) => tiles.includes(i))) continue;
        out.push([ax, ay]);
      }
    }
    return out;
  }
  place(cmds: Cmd[], kind: Kind, x: number, y: number, dir = 0) {
    cmds.push({ t: 'place', p: this.p, kind, x, y, dir });
    this.reserve(kind, x, y);
  }
  hq(p: number) {
    return this.sim.buildings.get(this.sim.hqId[p]);
  }

  validate() {
    const s = this.sim;
    this.clusters = this.clusters.filter((c) => this.bAt(c));
    this.chains = this.chains.filter((c) => this.bAt(c.src));
    for (const c of this.chains) {
      for (let i = 0; i < c.nodes.length; i++) {
        const n = c.nodes[i];
        const ok =
          (n.kind === 'hq' ? !!this.hq(this.p) : !!this.bAt(n)) &&
          n.belts.every((t) => {
            const b = s.buildings.get(s.bAt[t]);
            return b && b.p === this.p && (b.kind === 'belt' || b.kind === 'tunnel');
          });
        if (!ok) {
          c.nodes.length = i;
          break;
        }
      }
    }
  }

  // ---------- Produktionsnest: Bohrer + Schleiferei einer Farbe ----------
  static REF: Record<number, [Kind, number]> = { [R]: ['refR', ITEM.rubyOre], [G]: ['refG', ITEM.emeraldOre], [Bl]: ['refB', ITEM.sapphireOre] };
  buildCluster(cmds: Cmd[], color: number): boolean {
    const s = this.sim;
    const hq = this.hq(this.p)!;
    const [kind, ore] = AI.REF[color];
    // die ersten Nester nahe dem Haupthaus, spätere möglichst nah am Gegner: kurze Wege zur Front
    const foe = this.hq(1 - this.p);
    const ores: [number, number, number][] = [];
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++)
        if (s.deposit[s.idx(x, y)] === ore && this.free(x, y))
          ores.push([this.clusters.length >= 3 && foe ? hexDist(x, y, foe.x, foe.y) : hexDist(x, y, hq.x, hq.y), x, y]);
    ores.sort((a, b) => a[0] - b[0]);
    for (const [, x, y] of ores.slice(0, 20)) {
      const spot = this.adjacentSpot(kind, x, y);
      if (!spot) continue;
      // nicht neben ein anderes Werk: das bekäme die Ware direkt statt über das Band zur Front
      if (this.touches(kind, spot[0], spot[1], (b) => !!RECIPES[b.kind])) continue;
      this.place(cmds, 'miner', x, y);
      this.place(cmds, kind, spot[0], spot[1]);
      this.addMiners(cmds, spot[0], spot[1], kind, ore, 2);
      const pos = { x: spot[0], y: spot[1], kind };
      this.clusters.push(pos);
      this.chains.push({ src: pos, nodes: [], purpose: this.clusters.length === 1 || this.hqNext ? 'hq' : 'front' });
      this.hqNext = false;
      return true;
    }
    return false;
  }

  /** Mischwerk direkt neben eine Schleiferei (bekommt deren Ware ohne Band), die zweite Farbe per Band von einem anderen Nest */
  buildMixer(cmds: Cmd[]): boolean {
    const s = this.sim;
    const colorOf = (k: Kind) => (k === 'refR' ? R : k === 'refG' ? G : k === 'refB' ? Bl : 0);
    const order = this.colorOrder();
    const mixKind = (a: number, b: number): Kind => ((a | b) === (R | G) ? 'mixRG' : (a | b) === (R | Bl) ? 'mixRB' : 'mixGB');
    const foe = this.hq(1 - this.p);
    const near = [...this.clusters].sort((a, b) => (foe ? hexDist(a.x, a.y, foe.x, foe.y) - hexDist(b.x, b.y, foe.x, foe.y) : 0));
    for (const a of near) {
      const ca = colorOf(a.kind);
      if (!ca || this.chains.some((c) => c.purpose === 'hq' && c.src.x === a.x && c.src.y === a.y)) continue; // Haupthaus-Lieferant bleibt frei
      for (const cb of order) {
        if (cb === ca) continue;
        const kind = mixKind(ca, cb);
        const spot = this.spotAround(kind, a.kind, a.x, a.y);
        if (!spot) continue;
        if (this.touches(kind, spot[0], spot[1], (b) => !!RECIPES[b.kind] && !(b.x === a.x && b.y === a.y))) continue;
        const pos = { x: spot[0], y: spot[1], kind };
        this.reserve(kind, spot[0], spot[1]);
        const srcs = this.clusters.filter((c) => colorOf(c.kind) === cb).sort((p, q) => hexDist(p.x, p.y, a.x, a.y) - hexDist(q.x, q.y, a.x, a.y));
        for (const src of srcs.slice(0, 3)) {
          const sb = this.bAt(src);
          if (!sb || this.chains.some((c) => c.purpose === 'hq' && c.src.x === src.x && c.src.y === src.y)) continue;
          const r = this.route(sb, pos, Math.round(this.cfg.maxRoute * 1.5));
          if (!r || !this.beltRoom(r.length)) continue;
          this.place(cmds, kind, spot[0], spot[1]);
          this.emitRoute(cmds, r, pos);
          // die Zuleitung hängt an der Kette der zweiten Farbe (wird mit ihr geprüft)
          const sc = this.chains.find((c) => c.src.x === src.x && c.src.y === src.y);
          if (sc) sc.nodes.unshift({ ...pos, belts: r });
          this.chains.push({ src: pos, nodes: [], purpose: 'front' });
          this.mixers++;
          return true;
        }
        for (const t of this.footprint(kind, spot[0], spot[1])) this.res.delete(t);
      }
    }
    return false;
  }

  /** Prismenwerk neben eine Schleiferei, die beiden anderen Farben per Band von je einem Nest */
  buildPrism(cmds: Cmd[]): boolean {
    const kind: Kind = 'mixRGB';
    const colorOf = (k: Kind) => (k === 'refR' ? R : k === 'refG' ? G : k === 'refB' ? Bl : 0);
    const foe = this.hq(1 - this.p);
    const near = [...this.clusters].sort((a, b) => (foe ? hexDist(a.x, a.y, foe.x, foe.y) - hexDist(b.x, b.y, foe.x, foe.y) : 0));
    for (const a of near) {
      const ca = colorOf(a.kind);
      if (!ca || this.chains.some((c) => c.purpose === 'hq' && c.src.x === a.x && c.src.y === a.y)) continue; // Haupthaus-Lieferant bleibt frei
      const spot = this.spotAround(kind, a.kind, a.x, a.y);
      if (!spot) continue;
      if (this.touches(kind, spot[0], spot[1], (b) => !!RECIPES[b.kind] && !(b.x === a.x && b.y === a.y))) continue;
      const pos = { x: spot[0], y: spot[1], kind };
      this.reserve(kind, spot[0], spot[1]);
      const plan: { src: { x: number; y: number }; r: number[] }[] = [];
      for (const cb of [R, G, Bl].filter((c) => c !== ca)) {
        const srcs = this.clusters.filter((c) => colorOf(c.kind) === cb).sort((p, q) => hexDist(p.x, p.y, a.x, a.y) - hexDist(q.x, q.y, a.x, a.y));
        for (const src of srcs.slice(0, 3)) {
          const sb = this.bAt(src);
          if (!sb || this.chains.some((c) => c.purpose === 'hq' && c.src.x === src.x && c.src.y === src.y)) continue;
          const r = this.route(sb, pos, Math.round(this.cfg.maxRoute * 1.5));
          if (!r) continue;
          plan.push({ src, r });
          for (const t of r) this.res.add(t); // zweite Leitung darf die erste nicht kreuzen
          break;
        }
      }
      for (const pl of plan) for (const t of pl.r) this.res.delete(t);
      if (plan.length === 2 && this.beltRoom(plan[0].r.length + plan[1].r.length)) {
        this.place(cmds, kind, spot[0], spot[1]);
        for (const pl of plan) {
          this.emitRoute(cmds, pl.r, pos);
          const sc = this.chains.find((c) => c.src.x === pl.src.x && c.src.y === pl.src.y);
          if (sc) sc.nodes.unshift({ ...pos, belts: pl.r });
        }
        this.chains.push({ src: pos, nodes: [], purpose: 'front' });
        this.prisms++;
        return true;
      }
      for (const t of this.footprint(kind, spot[0], spot[1])) this.res.delete(t);
    }
    return false;
  }

  adjacentSpot(kind: Kind, x: number, y: number, allowDeposit = false): [number, number] | null {
    const opts = this.anchorsAround(kind, [this.sim.idx(x, y)]);
    for (const [ox, oy] of opts) if (this.fits(kind, ox, oy)) return [ox, oy];
    if (allowDeposit) for (const [ox, oy] of opts) if (this.fits(kind, ox, oy, false)) return [ox, oy];
    return null;
  }

  addMiners(cmds: Cmd[], x: number, y: number, kind: Kind, dep: number, max: number) {
    const s = this.sim;
    let n = 0;
    for (const i of s.around(this.footprint(kind, x, y))) {
      if (n >= max) break;
      const xx = i % s.w,
        yy = (i - xx) / s.w;
      if (!this.free(xx, yy) || s.deposit[i] !== dep) continue;
      this.place(cmds, 'miner', xx, yy);
      n++;
    }
  }

  // Freier Platz für ein Gebäude, das an ein anderes (Art und Anker) grenzt
  spotAround(kind: Kind, okind: Kind, ox0: number, oy0: number): [number, number] | null {
    const opts = this.anchorsAround(kind, this.footprint(okind, ox0, oy0));
    for (const [ox, oy] of opts) if (this.fits(kind, ox, oy)) return [ox, oy];
    for (const [ox, oy] of opts) if (this.fits(kind, ox, oy, false)) return [ox, oy];
    return null;
  }

  // ---------- Kette um ein Druckgebaeude verlaengern ----------
  extend(c: Chain, cmds: Cmd[], target?: [number, number]): boolean {
    const s = this.sim;
    // Neue Druckgebäude wachsen vom frontnächsten Knoten der Kette aus, nicht vom zuletzt gebauten (der kann nach einem Abbau im Kernland liegen)
    let tailPos: Pos = c.nodes.length ? c.nodes[c.nodes.length - 1] : c.src;
    const foe = this.hq(1 - this.p);
    // Ziel: gegnerisches Haupthaus, beim Erschliessen das Vorkommen im Hinterland
    const goal = target ? { x: target[0], y: target[1] } : foe;
    if (target) tailPos = c.src;
    if (goal && c.purpose === 'front') {
      let best = target ? hexDist(c.src.x, c.src.y, goal.x, goal.y) : Infinity;
      for (const n of c.nodes) {
        if (n.kind === 'hq' || !this.bAt(n)) continue;
        const d = hexDist(n.x, n.y, goal.x, goal.y);
        if (d < best) {
          best = d;
          tailPos = n;
        }
      }
    }
    const tail = tailPos.kind === 'hq' ? this.hq(this.p) : this.bAt(tailPos);
    // Druckgebäude sind Endpunkte: jedes bekommt eine eigene Zuleitung vom Produzenten der Kette
    const feed = this.bAt(c.src);
    if (!tail || !feed) return false;
    if (c.purpose === 'hq') {
      const hq = this.hq(this.p)!;
      const r = this.route(feed, { x: hq.x, y: hq.y, kind: 'hq' });
      if (!r || !this.beltRoom(r.length)) return false;
      this.emitRoute(cmds, r, { x: hq.x, y: hq.y, kind: 'hq' });
      c.nodes.push({ x: hq.x, y: hq.y, kind: 'hq', belts: r });
      return true;
    }
    const enemy = this.hq(1 - this.p);
    const ex = target ? ux(target[0], target[1]) : enemy ? ux(enemy.x, enemy.y) : s.w / 2,
      ey = target ? uy(target[1]) : enemy ? uy(enemy.y) : uy(s.h) / 2;
    const [tcx, tcy] = centroidU(tail.n, tail.x, tail.y);
    const cands: [number, number, number, Kind][] = [];
    const tch = s.players[this.p].tech;
    const room: Record<string, boolean> = { outpost: s.count(this.p, 'outpost') < capOf('outpost', tch), tower: s.count(this.p, 'tower') < capOf('tower', tch) };
    if (!room.outpost && !(room.tower && tch.tier2)) return false;
    const enemyP = this.p === 1 ? s.pp : s.pa;
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        const px = ux(x, y),
          py = uy(y);
        const d = Math.sqrt((px - tcx) * (px - tcx) + (py - tcy) * (py - tcy));
        if (d < 4 || d > 10) continue;
        const i = s.idx(x, y);
        let kind: Kind = target || !s.players[this.p].tech.tier2
          ? 'outpost'
          : enemyP[i] > this.cfg.towerThreshold || (c.nodes.length % 2 === 1 && this.rand() < 0.5) ? 'tower' : 'outpost';
        // Gebäude-Limit: auf die andere Art ausweichen, sonst hier nichts bauen
        if (!room[kind]) kind = kind === 'outpost' ? 'tower' : 'outpost';
        if (!room[kind] || !s.canPlaceTech(this.p, kind)) continue;
        if (!this.fits(kind, x, y)) continue;
        let border = 0;
        for (let yy = y - 3; yy <= y + 3; yy++)
          for (let xx = x - 3; xx <= x + 3; xx++) if (s.inb(xx, yy) && s.owner[s.idx(xx, yy)] !== this.me) border++;
        let crystal = 0;
        for (let yy = y - 5; yy <= y + 5; yy++)
          for (let xx = x - 5; xx <= x + 5; xx++)
            if (s.inb(xx, yy) && s.deposit[s.idx(xx, yy)] > 0 && s.owner[s.idx(xx, yy)] !== this.me)
              crystal++;
        const score = -Math.sqrt((px - ex) * (px - ex) + (py - ey) * (py - ey)) * 1.5 + border * 1.2 + crystal * 0.8 + this.rand() * 4;
        cands.push([score, x, y, kind]);
      }
    cands.sort((a, b) => b[0] - a[0]);
    for (const [, x, y, kind] of cands.slice(0, 15)) {
      const pos = { x, y, kind };
      this.reserve(kind, x, y);
      // Stahl kommt aus dem Hinterland: längere Nachschubwege nach vorn erlaubt
      const r = this.route(feed, pos, this.cfg.maxRoute);
      if (!r || !this.beltRoom(r.length)) {
        for (const t of this.footprint(kind, x, y)) this.res.delete(t);
        continue;
      }
      this.place(cmds, kind, x, y);
      this.emitRoute(cmds, r, pos);
      c.nodes.push({ ...pos, belts: r });
      return true;
    }
    return false;
  }

  /** Passt eine Strecke dieser Länge noch ins Transport-Limit? */
  beltRoom(n: number) {
    return this.sim.count(this.p, 'belt') + n <= capOf('belt', this.sim.players[this.p].tech);
  }

  footprint(kind: Kind, x: number, y: number): number[] {
    return this.sim.footprint(kind, x, y) ?? [];
  }

  // Breitensuche ueber freie eigene Kacheln von einem Gebaeude zu einer Kachel neben dem Ziel
  route(from: Pos, to: Pos, maxLen = this.cfg.maxRoute): number[] | null {
    const s = this.sim;
    const fromT = new Set(this.footprint(from.kind, from.x, from.y));
    const toT = new Set(this.footprint(to.kind, to.x, to.y));
    const toAdj = new Set(s.around([...toT]));
    const prev = new Int32Array(s.w * s.h).fill(-2);
    // Kürzester Weg nach Kosten (Dijkstra mit Eimern, deterministisch): ein Bandschritt kostet 1, ein Tunnel
    // seine Länge plus TUNNEL_COST. Früher zählte ein Tunnel wie ein einziger Schritt; dadurch waren Tunnel
    // Abkürzungen und die KI hat die Karte mit Hunderten davon gepflastert.
    const TUNNEL_COST = 8;
    const dist = new Int32Array(s.w * s.h).fill(0x3fffffff);
    const buckets: number[][] = [];
    const push = (i: number, c: number) => (buckets[c] ??= []).push(i);
    const fromB = s.at(from.x, from.y),
      toB = s.at(to.x, to.y);
    // Kein Band direkt neben fremden Erzeugern (Bohrer, Verarbeitung): die legen sonst ihre Ware darauf und verstopfen die Leitung
    const nearProducer = (x: number, y: number) => {
      for (let d = 0; d < 6; d++) {
        const b = s.at(...step(x, y, d));
        if (b && b.p === this.p && b !== fromB && b !== toB && (b.kind === 'miner' || RECIPES[b.kind])) return true;
      }
      return false;
    };
    for (const i of s.around([...fromT])) {
      const x = i % s.w,
        y = (i - x) / s.w;
      if (this.free(x, y) && s.deposit[i] <= 99 && !nearProducer(x, y)) {
        prev[i] = -1;
        dist[i] = 0;
        push(i, 0);
      }
    }
    const done = new Uint8Array(s.w * s.h);
    const limit = maxLen * 3 + 20;
    for (let c = 0; c < buckets.length && c <= limit; c++) {
      const bucket = buckets[c];
      if (!bucket) continue;
      for (let bi = 0; bi < bucket.length; bi++) {
        const i = bucket[bi];
        if (done[i] || dist[i] !== c) continue;
        done[i] = 1;
        const x = i % s.w,
          y = (i - x) / s.w;
        if (toAdj.has(i)) {
          const path: number[] = [];
          for (let q = i; q !== -1; q = prev[q]) path.push(q);
          path.reverse();
          return path.length <= maxLen ? path : null;
        }
        for (let d = 0; d < 6; d++) {
          const [nx, ny] = step(x, y, d);
          if (!this.free(nx, ny)) {
            // Hindernis (z. B. fremdes Band): mit einem Tunnel darunter durch. Eingang hier, Ausgang k Kacheln weiter,
            // danach geht es geradeaus weiter. So bleiben Haupthaus und Hinterland erreichbar, auch wenn Bänder sie umschließen.
            if (prev[i] === -2 || (prev[i] >= 0 && !this.tunnelOk(prev[i], i))) continue;
            if (s.inb(nx, ny) && fromT.has(s.idx(nx, ny))) continue; // zeigt in die Quelle
            if (this.tunnelClash(x, y, d)) continue;
            for (let k = 2; k <= CONFIG.tunnel.range; k++) {
              const [jx, jy] = step(x, y, d, k);
              if (!s.inb(jx, jy)) break;
              const mid = s.at(...step(x, y, d, k - 1));
              if (mid && mid.kind === 'tunnel' && mid.p === this.p && mid.dir === d) break; // fremder Tunnel gleicher Richtung fängt ab
              const [ax, ay] = step(jx, jy, d);
              const j = s.idx(jx, jy);
              let under = true; // Weg unter der Erde muss frei sein
              for (let q = 1; q < k; q++) {
                const u = s.idx(...step(x, y, d, q));
                if (s.uAt[u] || s.isShaft(u)) under = false;
              }
              if (!under) continue;
              const cj = c + k + TUNNEL_COST;
              if (!this.free(jx, jy) || s.deposit[j] > 99 || done[j] || dist[j] <= cj || this.tunnelClash(jx, jy, d, k) || nearProducer(jx, jy)) continue;
              const intoTarget = s.inb(ax, ay) && toT.has(s.idx(ax, ay));
              if (!intoTarget && toAdj.has(j)) continue; // Ausgang liefe am Ziel vorbei: Ziel würde darauf abladen
              if (intoTarget) {
                // Ausgang mündet direkt ins Ziel
                prev[j] = i;
                dist[j] = cj;
                push(j, cj);
                break;
              }
              const a = s.idx(ax, ay);
              if (!this.free(ax, ay) || s.deposit[a] > 99 || done[a] || dist[a] <= cj + 1 || nearProducer(ax, ay)) continue;
              // Der Ausgang wird nur über diesen Tunnel erreicht (als erledigt markiert), damit seine Richtung feststeht
              prev[j] = i;
              dist[j] = cj;
              done[j] = 1;
              prev[a] = j;
              dist[a] = cj + 1;
              push(a, cj + 1);
              break;
            }
            continue;
          }
          const ni = s.idx(nx, ny);
          if (done[ni] || dist[ni] <= c + 1 || s.deposit[ni] > 99 || nearProducer(nx, ny)) continue;
          prev[ni] = i;
          dist[ni] = c + 1;
          push(ni, c + 1);
        }
      }
    }
    return null;
  }

  /** Grenzt ein eigenes Gebäude, das cond erfüllt, an das Gebäude (Art, Anker)? */
  touches(kind: Kind, x: number, y: number, cond: (b: B) => boolean) {
    const s = this.sim;
    for (const i of s.around(this.footprint(kind, x, y))) {
      const b = s.buildings.get(s.bAt[i]);
      if (b && b.p === this.p && cond(b)) return true;
    }
    return false;
  }

  /** Läge ein neuer Tunnel (Richtung d) zwischen einem eigenen Tunneleingang gleicher Richtung und dessen Ausgang?
   *  Dann würde er dessen Ware abfangen. skip: so viele Kacheln dahinter liegt der eigene Eingang (wird nicht geprüft). */
  tunnelClash(x: number, y: number, d: number, skip = 0) {
    const s = this.sim;
    for (let k = 1; k <= CONFIG.tunnel.range; k++) {
      if (k === skip) continue;
      const t = s.at(...step(x, y, opp(d), k));
      if (t && t.kind === 'tunnel' && t.p === this.p && t.dir === d) return true;
    }
    return false;
  }

  /** Ist a -> b ein normaler Bandschritt (benachbart)? Ein Tunnelausgang darf nicht gleich wieder Eingang sein. */
  tunnelOk(a: number, b: number) {
    const w = this.sim.w;
    return dirTo(a % w, Math.floor(a / w), b % w, Math.floor(b / w)) >= 0;
  }

  /** Richtung einer geraden Linie von a nach b (auch über mehrere Kacheln, für Tunnel) */
  lineDir(a: number, b: number) {
    const w = this.sim.w;
    const ax = a % w,
      ay = Math.floor(a / w),
      bx = b % w,
      by = Math.floor(b / w);
    const dq = toQ(bx, by) - toQ(ax, ay),
      dr = by - ay;
    const k = hexDist(ax, ay, bx, by);
    for (let d = 0; d < 6; d++) if (AQ[d] * k === dq && AR[d] * k === dr) return d;
    return 0;
  }

  emitRoute(cmds: Cmd[], path: number[], to: Pos) {
    const s = this.sim;
    const toT = this.footprint(to.kind, to.x, to.y);
    const jump = (a: number, b: number) => (b === undefined ? -1 : this.tunnelOk(a, b) ? 0 : 1); // 0 Band, 1 Untergrund
    const dirAt = (k: number) => {
      const x = path[k] % s.w,
        y = (path[k] - x) / s.w;
      if (k < path.length - 1) return jump(path[k], path[k + 1]) === 1 ? this.lineDir(path[k], path[k + 1]) : this.lineDir(path[k], path[k + 1]);
      if (k > 0 && jump(path[k - 1], path[k]) === 1) return this.lineDir(path[k - 1], path[k]); // Ausstieg behält die Richtung
      let dir = 0;
      for (let d = 0; d < 6; d++) {
        const [nx, ny] = step(x, y, d);
        if (s.inb(nx, ny) && toT.includes(s.idx(nx, ny))) dir = d;
      }
      return dir;
    };
    for (let k = 0; k < path.length; k++) {
      const x = path[k] % s.w,
        y = (path[k] - x) / s.w;
      if (k < path.length - 1 && jump(path[k], path[k + 1]) === 1) {
        // Einstieg hier, Ausstieg auf dem nächsten Feld des Weges: unter der Erde verbunden
        const x1 = path[k + 1] % s.w,
          y1 = (path[k + 1] - x1) / s.w;
        cmds.push({ t: 'dig', p: this.p, x0: x, y0: y, x1, y1, dir: dirAt(k + 1) });
        this.reserve('belt', x, y);
        this.reserve('belt', x1, y1);
        k++;
        continue;
      }
      this.place(cmds, 'belt', x, y, dirAt(k));
    }
  }

}
