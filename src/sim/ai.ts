import { AIConfig, aiConfig, CONFIG, DX, DY, ITEM, Kind, PRESSURE, RECIPES, size } from '../config';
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
  kernBuilt = 0;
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

    // Forschung: dieselben Regler wie beim Menschen. Vor Stufe 2 alles in Stufe 2, danach Band-/Bohrertempo und
    // Druckstärke (ohne Obergrenze). Stufe 3 nutzt die KI nicht.
    const ps = sim.players[this.p];
    const U = this.cfg.upgradeShare;
    const r5 = (v: number) => Math.round(v / 5) * 5;
    // Band- und Bohrertempo je 10 %, der Rest des Upgrade-Anteils in Druckstärke
    // Konter: Liegt der Gegner mit Druckstärke vor dem eigenen Bollwerk, geht ein Teil ins Bollwerk;
    // hat er mehr Bollwerk, als der eigene Durchbruch aufhebt, ein Teil in Durchbruch. Die Stufen des Gegners sind öffentlich.
    const op = sim.players[1 - this.p].tech;
    const rem = Math.max(0, U - 20);
    const needWall = op.pressure - ps.tech.wall >= this.cfg.counterGap;
    const needBreach = ps.tech.pressure > 0 && op.wall - ps.tech.breach >= this.cfg.counterGap;
    const wall = needWall ? r5(rem * 0.4) : 0,
      breach = needBreach ? r5(rem * 0.3) : 0;
    const alloc: Record<string, number> = ps.tech.tier2
      ? { tier2: 0, tier3: 0, pressure: rem - wall - breach, belt: 10, miner: 10, wall, breach }
      : { tier2: r5(Math.max(30, U)), tier3: 0, pressure: 0, belt: 0, miner: 0, wall: 0, breach: 0 };
    // erst senken, dann erhöhen, damit die Summe nie über 100 % läuft
    for (const up of [false, true])
      for (const t in alloc) if ((alloc[t] > ps.alloc[t]) === up && alloc[t] !== ps.alloc[t]) cmds.push({ t: "alloc", p: this.p, tech: t, v: alloc[t] });

    // Forschung fertig (ausser Kern-Tech): Haupthaus-Zuleitung wird zur Front-Kette
    // Barren-Leitung bleibt, solange Forschung Barren braucht; Kern-Leitung, solange Kern gebraucht wird
    // Die Barren-Leitung zum Haupthaus wird zur Front, sobald keine reine Barren-Forschung mehr offen ist
    const barrenOnly = Object.keys(CONFIG.tech).some((t) => {
      const cost = CONFIG.tech[t].costs[ps.tech[t]];
      return cost && Object.keys(cost).every((k) => +k === ITEM.barren);
    });
    // Stahl-Leitung zum Haupthaus bleibt, solange eine Forschung nur Stahl braucht
    const steelOnly = Object.keys(CONFIG.tech).some((t) => {
      const cost = CONFIG.tech[t].costs[ps.tech[t]];
      return cost && Object.keys(cost).every((k) => +k === ITEM.steel);
    });
    for (const c of this.chains)
      if (c.purpose === 'hq' && (c.kern ? !steelOnly : !barrenOnly)) {
        for (const n of c.nodes)
          for (const t of n.belts) cmds.push({ t: 'remove', p: this.p, x: t % sim.w, y: Math.floor(t / sim.w) });
        c.nodes = [];
        c.purpose = 'front';
        return cmds;
      }

    // Druckgebäude im Kernland verpuffen: abbauen, damit die Zuleitung frei wird und die Kette an der Front neu verlängert
    if (this.dropWaste(cmds)) return cmds;

    // nach dem Plan weiter wachsen: alle 3 Minuten ein Nest mehr (Obergrenze 20)
    const cm = this.cfg.clusterMinutes;
    const last = cm[cm.length - 1];
    const want = Math.min(20, cm.filter((m) => minutes >= m).length + (minutes > last ? Math.floor((minutes - last) / 3) : 0));
    if (this.clusters.length - this.chains.filter((c) => c.purpose === 'feed').length < want && this.buildCluster(cmds)) return cmds;
    // Kohle liegt im Hinterland: vor der Stahlzeit das eigene Vorkommen mit einem Ausleger ins Gebiet holen
    if (minutes >= this.cfg.steelMinute - 2 && this.kernBuilt < 2 && !this.hasFree(ITEM.coal) && this.claim(ITEM.coal, cmds)) return cmds;
    if (minutes >= this.cfg.steelMinute && ps.tech.tier2 && this.kernBuilt < 2) {
      // Hochofen braucht viele Barren: eine eigene Schmelze nur dafür, nah an der Kohle
      if (!this.chains.some((c) => c.purpose === 'feed' && !c.nodes.length)) {
        const coal = this.nearestDeposit(ITEM.coal, true);
        if (coal && this.buildCluster(cmds, coal)) return cmds;
      }
      if (this.buildSteel(cmds)) return cmds;
    }

    const open = this.chains
      .filter((c) => c.purpose !== 'feed' && (c.purpose === 'hq' ? c.nodes.length < 1 : c.nodes.length < this.cfg.maxChainNodes))
      .sort((a, b) => a.nodes.length - b.nodes.length);
    for (const c of open) if (this.extend(c, cmds)) return cmds;
    // Nichts anderes moeglich: vorhandene Ketten weiter verlaengern
    if (minutes >= 8)
    for (const c of this.chains)
      if (c.purpose === 'front' && c.nodes.length < this.cfg.maxChainNodes * 2 && this.extend(c, cmds)) return cmds;
    return cmds;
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

  // ---------- Hinterland erschliessen ----------
  claimAt = -1e9;
  /** Freies, eigenes Vorkommen dieses Stoffs vorhanden? */
  hasFree(dep: number) {
    const s = this.sim;
    for (let i = 0; i < s.deposit.length; i++) if (s.deposit[i] === dep && s.owner[i] === this.me && !s.bAt[i]) return true;
    return false;
  }
  nearestDeposit(dep: number, own: boolean): [number, number] | null {
    const s = this.sim;
    const hq = this.hq(this.p);
    if (!hq) return null;
    let best = Infinity,
      out: [number, number] | null = null;
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        const i = s.idx(x, y);
        if (s.deposit[i] !== dep || (own ? s.owner[i] !== this.me || s.bAt[i] : s.owner[i] === this.me)) continue;
        const d = Math.abs(x - hq.x - 1) + Math.abs(y - hq.y - 1);
        if (d < best) {
          best = d;
          out = [x, y];
        }
      }
    return out;
  }
  /** Einen Ausleger Richtung des nächsten nicht eigenen Vorkommens setzen (höchstens alle 90 s) */
  claim(dep: number, cmds: Cmd[]): boolean {
    const s = this.sim;
    if (s.tick - this.claimAt < 90 * CONFIG.ticksPerSecond) return false;
    const hq = this.hq(this.p);
    if (!hq) return false;
    let best = Infinity,
      tx = -1,
      ty = -1;
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        const i = s.idx(x, y);
        if (s.deposit[i] !== dep || s.owner[i] === this.me) continue;
        const d = Math.abs(x - hq.x - 1) + Math.abs(y - hq.y - 1);
        if (d < best) {
          best = d;
          tx = x;
          ty = y;
        }
      }
    if (tx < 0 || best > 40) return false; // nur eigenes Hinterland, nicht die Seite des Gegners
    const c = this.chains.find((c) => c.purpose === 'front' && !c.kern) ?? this.chains.find((c) => !c.kern);
    if (!c) return false;
    this.claimAt = s.tick;
    return this.extend(c, cmds, [tx, ty]);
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
    const [w, h] = size(kind);
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) {
        if (!this.free(xx, yy)) return false;
        if (avoidDeposit && this.sim.deposit[this.sim.idx(xx, yy)]) return false;
      }
    return true;
  }
  reserve(kind: Kind, x: number, y: number) {
    const [w, h] = size(kind);
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.res.add(this.sim.idx(xx, yy));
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

  // ---------- Produktionsnest: Bohrer + Schmelze ----------
  buildCluster(cmds: Cmd[], near?: [number, number]): boolean {
    const s = this.sim;
    const hq = this.hq(this.p)!;
    // die ersten Nester nahe dem Haupthaus, spätere möglichst nah am Gegner: kurze Wege zur Front
    const foe = this.hq(1 - this.p);
    const ores: [number, number, number][] = [];
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++)
        if (s.deposit[s.idx(x, y)] === ITEM.ore && this.free(x, y))
          ores.push([
            near ? Math.abs(x - near[0]) + Math.abs(y - near[1])
            : this.clusters.length >= 3 && foe ? Math.abs(x - foe.x - 1) + Math.abs(y - foe.y - 1) : Math.abs(x - hq.x - 1) + Math.abs(y - hq.y - 1),
            x,
            y,
          ]);
    ores.sort((a, b) => a[0] - b[0]);
    for (const [, x, y] of ores.slice(0, near ? 80 : 20)) {
      const spot = this.adjacentSpot('smelter', x, y);
      if (!spot) continue;
      this.place(cmds, 'miner', x, y);
      this.place(cmds, 'smelter', spot[0], spot[1]);
      this.addMiners(cmds, spot[0], spot[1], 'smelter', ITEM.ore, 2);
      const pos = { x: spot[0], y: spot[1], kind: 'smelter' as Kind };
      this.clusters.push(pos);
      this.chains.push({ src: pos, nodes: [], purpose: near ? 'feed' : this.clusters.length === 1 ? 'hq' : 'front' });
      return true;
    }
    return false;
  }

  adjacentSpot(kind: Kind, x: number, y: number, allowDeposit = false): [number, number] | null {
    const [w, h] = size(kind);
    const opts: [number, number][] = [];
    for (let k = 0; k < h; k++) opts.push([x + 1, y - k], [x - w, y - k]);
    for (let k = 0; k < w; k++) opts.push([x - k, y + 1], [x - k, y - h]);
    for (const [ox, oy] of opts) if (this.fits(kind, ox, oy)) return [ox, oy];
    if (allowDeposit) for (const [ox, oy] of opts) if (this.fits(kind, ox, oy, false)) return [ox, oy];
    return null;
  }

  addMiners(cmds: Cmd[], x: number, y: number, kind: Kind, dep: number, max: number) {
    const s = this.sim;
    const [w, h] = size(kind);
    let n = 0;
    for (let yy = y - 1; yy <= y + h && n < max; yy++)
      for (let xx = x - 1; xx <= x + w && n < max; xx++) {
        const edge = (yy === y - 1 || yy === y + h) !== (xx === x - 1 || xx === x + w);
        if (!edge || !this.free(xx, yy) || s.deposit[s.idx(xx, yy)] !== dep) continue;
        this.place(cmds, 'miner', xx, yy);
        n++;
      }
  }

  // Freier Platz für ein Gebäude, das an ein Rechteck grenzt
  spotAround(kind: Kind, rx: number, ry: number, rw: number, rh: number): [number, number] | null {
    const [w, h] = size(kind);
    const opts: [number, number][] = [];
    for (let x = rx - w + 1; x < rx + rw; x++) opts.push([x, ry - h], [x, ry + rh]);
    for (let y = ry - h + 1; y < ry + rh; y++) opts.push([rx - w, y], [rx + rw, y]);
    for (const [ox, oy] of opts) if (this.fits(kind, ox, oy)) return [ox, oy];
    for (const [ox, oy] of opts) if (this.fits(kind, ox, oy, false)) return [ox, oy];
    return null;
  }

  // ---------- Stahl: Kohle-Bohrer + Kokerei + Hochofen, Barren per Band ----------
  buildSteel(cmds: Cmd[]): boolean {
    const s = this.sim;
    if (!this.clusters.length) return false;
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        if (s.deposit[s.idx(x, y)] !== ITEM.coal || !this.free(x, y)) continue;
        const ck = this.adjacentSpot('coker', x, y, true);
        if (!ck) continue;
        this.reserve('miner', x, y);
        this.reserve('coker', ck[0], ck[1]);
        const fu = this.spotAround('furnace', ck[0], ck[1], 2, 2);
        if (!fu) {
          this.res.clear();
          continue;
        }
        const fur = { x: fu[0], y: fu[1], kind: 'furnace' as Kind };
        // nicht direkt neben eine Schmelze: die gäbe ihre Barren nur noch direkt hierher statt aufs Band zu ihrem eigenen Ziel
        if (this.touches(fu[0], fu[1], 3, 2, (b) => b.kind === 'smelter' || b.kind === 'furnace')) {
          this.res.clear();
          continue;
        }
        this.reserve('furnace', fu[0], fu[1]);
        let route: number[] | null = null;
        // Barren von der nächstgelegenen Schmelze oder einem Druckgebäude der Front (reicht Überschuss weiter)
        // zuerst direkt von einer Schmelze, sonst von einem Druckgebäude der Front (reicht Überschuss weiter)
        const dist = (a: Pos) => Math.abs(a.x - x) + Math.abs(a.y - y);
        const nodes: Pos[] = [];
        for (const c of this.chains) if (!c.kern) for (const n of c.nodes) if (n.kind !== 'hq') nodes.push(n);
        // Druckgebäude sind Endpunkte und geben nichts weiter: Barren nur direkt von einer Schmelze
        void nodes;
        const feeds = this.chains.filter((c) => c.purpose === 'feed' && !c.nodes.length).map((c) => c.src);
        const sources = (feeds.length ? feeds : [...this.clusters]).sort((a, b) => dist(a) - dist(b));
        let srcPos: Pos | null = null;
        for (const c of sources) {
          const src = this.bAt(c);
          if (!src) continue;
          route = this.route(src, fur);
          if (route) {
            srcPos = c;
            break;
          }
        }
        // Der Stahl muss auch wieder heraus: es muss einen Weg vom Hochofen zum Haupthaus geben
        const hq = this.hq(this.p)!;
        if (!route || !this.route(fur, { x: hq.x, y: hq.y, kind: 'hq' }, 400)) {
          this.res.clear();
          continue;
        }
        this.place(cmds, 'miner', x, y);
        this.place(cmds, 'coker', ck[0], ck[1]);
        this.place(cmds, 'furnace', fu[0], fu[1]);
        this.addMiners(cmds, ck[0], ck[1], 'coker', ITEM.coal, 2);
        this.emitRoute(cmds, route, fur);
        const fc = this.chains.find((c) => c.purpose === 'feed' && !c.nodes.length && c.src.x === srcPos!.x && c.src.y === srcPos!.y);
        if (fc) fc.nodes.push({ ...fur, belts: route });
        // erster Hochofen liefert Stahl ins Haupthaus (Druckforschung), weitere an die Front
        const toHq = !this.chains.some((c) => c.kern && c.purpose === 'hq') && this.kernBuilt === 0;
        this.chains.push({ src: fur, nodes: [], purpose: toHq ? 'hq' : 'front', kern: true });
        this.kernBuilt++;
        return true;
      }
    return false;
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
      let best = target ? Math.abs(c.src.x - goal.x) + Math.abs(c.src.y - goal.y) : Infinity;
      for (const n of c.nodes) {
        if (n.kind === 'hq' || !this.bAt(n)) continue;
        const d = Math.abs(n.x - goal.x) + Math.abs(n.y - goal.y);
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
      if (!r) return false;
      this.emitRoute(cmds, r, { x: hq.x, y: hq.y, kind: 'hq' });
      c.nodes.push({ x: hq.x, y: hq.y, kind: 'hq', belts: r });
      return true;
    }
    // Belagerer an Stahl-Ketten: direkt an die Front, Türme und Ausleger nehmen das zersetzte Gebiet danach ein
    const sieges = c.nodes.filter((n) => n.kind === 'siege').length;
    const others = c.nodes.filter((n) => n.kind !== 'siege' && n.kind !== 'hq').length;
    if (!target && c.kern && s.players[this.p].tech.tier2 && this.cfg.siegeRatio > 0 && sieges * this.cfg.siegeRatio <= others && this.placeSiege(c, feed, cmds))
      return true;
    const enemy = this.hq(1 - this.p);
    const ex = target ? target[0] : enemy ? enemy.x + 1 : s.w / 2,
      ey = target ? target[1] : enemy ? enemy.y + 1 : s.h / 2;
    const tcx = tail.x + tail.w / 2,
      tcy = tail.y + tail.h / 2;
    const cands: [number, number, number, Kind][] = [];
    const enemyP = this.p === 1 ? s.pp : s.pa;
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        const d = Math.hypot(x - tcx, y - tcy);
        if (d < 4 || d > 10) continue;
        const i = s.idx(x, y);
        const kind: Kind = target || !s.players[this.p].tech.tier2
          ? 'outpost'
          : enemyP[i] > this.cfg.towerThreshold || (c.nodes.length % 2 === 1 && this.rand() < 0.5) ? 'tower' : 'outpost';
        if (!this.fits(kind, x, y)) continue;
        let border = 0;
        for (let yy = y - 3; yy <= y + 3; yy++)
          for (let xx = x - 3; xx <= x + 3; xx++) if (s.inb(xx, yy) && s.owner[s.idx(xx, yy)] !== this.me) border++;
        let crystal = 0;
        for (let yy = y - 5; yy <= y + 5; yy++)
          for (let xx = x - 5; xx <= x + 5; xx++)
            if (s.inb(xx, yy) && s.deposit[s.idx(xx, yy)] > ITEM.ore && s.owner[s.idx(xx, yy)] !== this.me)
              crystal++;
        const score = -Math.hypot(x - ex, y - ey) * 1.5 + border * 1.2 + crystal * 0.8 + this.rand() * 4;
        cands.push([score, x, y, kind]);
      }
    cands.sort((a, b) => b[0] - a[0]);
    for (const [, x, y, kind] of cands.slice(0, 15)) {
      const pos = { x, y, kind };
      this.reserve(kind, x, y);
      // Stahl kommt aus dem Hinterland: längere Nachschubwege nach vorn erlaubt
      const r = this.route(feed, pos, c.kern ? Math.round(this.cfg.maxRoute * 1.6) : this.cfg.maxRoute);
      if (!r) {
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

  /** Belagerer an die Grenze setzen, wo viel gegnerisches, noch nicht zersetztes Gebiet in Reichweite liegt.
   *  Sucht im ganzen Nachschubradius der Kette, nicht nur beim letzten Knoten: Stahl kommt aus dem Hinterland. */
  placeSiege(c: Chain, feed: B, cmds: Cmd[]): boolean {
    const s = this.sim;
    const foeOwner = 2 - this.p;
    const ero = this.p === 0 ? s.ep : s.ea;
    const maxLen = Math.round(this.cfg.maxRoute * 1.6);
    const fx = feed.x + feed.w / 2,
      fy = feed.y + feed.h / 2;
    const cands: [number, number, number][] = [];
    for (let y = 0; y < s.h - 1; y++)
      for (let x = 0; x < s.w - 1; x++) {
        const dist = Math.abs(x - fx) + Math.abs(y - fy);
        if (dist > maxLen * 0.8 || dist < 6) continue;
        if (!this.fits('siege', x, y)) continue;
        let foeLand = 0;
        for (let yy = y - 6; yy <= y + 7; yy += 2)
          for (let xx = x - 6; xx <= x + 7; xx += 2) {
            if (!s.inb(xx, yy)) continue;
            const j = s.idx(xx, yy);
            if (s.owner[j] === foeOwner) foeLand += ero[j] > 0 ? 0.3 : 1;
          }
        if (foeLand < 4) continue;
        cands.push([foeLand - dist * 0.15 + this.rand() * 3, x, y]);
      }
    cands.sort((a, b) => b[0] - a[0]);
    for (const [, x, y] of cands.slice(0, 10)) {
      const pos = { x, y, kind: 'siege' as Kind };
      this.reserve('siege', x, y);
      const r = this.route(feed, pos, maxLen);
      if (!r) {
        for (const t of this.footprint('siege', x, y)) this.res.delete(t);
        continue;
      }
      this.place(cmds, 'siege', x, y);
      this.emitRoute(cmds, r, pos);
      c.nodes.push({ ...pos, belts: r });
      return true;
    }
    return false;
  }

  footprint(kind: Kind, x: number, y: number) {
    const [w, h] = size(kind);
    const out: number[] = [];
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) out.push(this.sim.idx(xx, yy));
    return out;
  }

  // Breitensuche ueber freie eigene Kacheln von einem Gebaeude zum Zielrechteck
  route(from: { x: number; y: number; w?: number; h?: number; kind: Kind }, to: Pos, maxLen = this.cfg.maxRoute): number[] | null {
    const s = this.sim;
    const [fw, fh] = size(from.kind);
    const [tw, th] = size(to.kind);
    const adj = (x: number, y: number, w: number, h: number, px: number, py: number) =>
      (px >= x && px < x + w && (py === y - 1 || py === y + h)) || (py >= y && py < y + h && (px === x - 1 || px === x + w));
    const prev = new Int32Array(s.w * s.h).fill(-2);
    const queue: number[] = [];
    const fromB = s.at(from.x, from.y),
      toB = s.at(to.x, to.y);
    // Kein Band direkt neben fremden Erzeugern (Bohrer, Verarbeitung): die legen sonst ihre Ware darauf und verstopfen die Leitung
    const nearProducer = (x: number, y: number) => {
      for (let d = 0; d < 4; d++) {
        const b = s.at(x + DX[d], y + DY[d]);
        if (b && b.p === this.p && b !== fromB && b !== toB && (b.kind === 'miner' || RECIPES[b.kind])) return true;
      }
      return false;
    };
    for (let y = from.y - 1; y <= from.y + fh; y++)
      for (let x = from.x - 1; x <= from.x + fw; x++)
        if (adj(from.x, from.y, fw, fh, x, y) && this.free(x, y) && s.deposit[s.idx(x, y)] <= ITEM.ore && !nearProducer(x, y)) {
          prev[s.idx(x, y)] = -1;
          queue.push(s.idx(x, y));
        }
    let head = 0;
    while (head < queue.length) {
      const i = queue[head++];
      const x = i % s.w,
        y = (i - x) / s.w;
      if (adj(to.x, to.y, tw, th, x, y)) {
        const path: number[] = [];
        for (let c = i; c !== -1; c = prev[c]) path.push(c);
        path.reverse();
        return path.length <= maxLen ? path : null;
      }
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d],
          ny = y + DY[d];
        if (!this.free(nx, ny)) {
          // Hindernis (z. B. fremdes Band): mit einem Tunnel darunter durch. Eingang hier, Ausgang k Kacheln weiter,
          // danach geht es geradeaus weiter. So bleiben Haupthaus und Hinterland erreichbar, auch wenn Bänder sie umschließen.
          if (prev[i] === -2 || (prev[i] >= 0 && !this.tunnelOk(prev[i], i))) continue;
          if (nx >= from.x && nx < from.x + fw && ny >= from.y && ny < from.y + fh) continue; // zeigt in die Quelle
          if (this.tunnelClash(x, y, d)) continue;
          for (let k = 2; k <= CONFIG.tunnel.range; k++) {
            const jx = x + DX[d] * k,
              jy = y + DY[d] * k;
            if (!s.inb(jx, jy)) break;
            const mid = s.at(jx - DX[d], jy - DY[d]);
            if (mid && mid.kind === 'tunnel' && mid.p === this.p && mid.dir === d) break; // fremder Tunnel gleicher Richtung fängt ab
            const ax = jx + DX[d],
              ay = jy + DY[d];
            const j = s.idx(jx, jy);
            if (!this.free(jx, jy) || s.deposit[j] > ITEM.ore || prev[j] !== -2 || this.tunnelClash(jx, jy, d, k) || nearProducer(jx, jy)) continue;
            const intoTarget = ax >= to.x && ax < to.x + tw && ay >= to.y && ay < to.y + th;
            if (!intoTarget && adj(to.x, to.y, tw, th, jx, jy)) continue; // Ausgang liefe am Ziel vorbei: Ziel würde darauf abladen
            if (intoTarget) {
              // Ausgang mündet direkt ins Ziel
              prev[j] = i;
              queue.push(j);
              break;
            }
            if (!this.free(ax, ay) || s.deposit[s.idx(ax, ay)] > ITEM.ore || prev[s.idx(ax, ay)] !== -2 || nearProducer(ax, ay)) continue;
            prev[j] = i;
            prev[s.idx(ax, ay)] = j;
            queue.push(s.idx(ax, ay));
            break;
          }
          continue;
        }
        const ni = s.idx(nx, ny);
        if (prev[ni] !== -2 || s.deposit[ni] > ITEM.ore || nearProducer(nx, ny)) continue;
        prev[ni] = i;
        queue.push(ni);
      }
    }
    return null;
  }

  /** Grenzt ein eigenes Gebäude, das cond erfüllt, an das Rechteck? */
  touches(x: number, y: number, w: number, h: number, cond: (b: B) => boolean) {
    const s = this.sim;
    for (let yy = y - 1; yy <= y + h; yy++)
      for (let xx = x - 1; xx <= x + w; xx++) {
        if ((yy === y - 1 || yy === y + h) === (xx === x - 1 || xx === x + w)) continue; // nur Kanten, keine Ecken
        const b = s.at(xx, yy);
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
      const t = s.at(x - DX[d] * k, y - DY[d] * k);
      if (t && t.kind === 'tunnel' && t.p === this.p && t.dir === d) return true;
    }
    return false;
  }

  /** Ist a -> b ein normaler Bandschritt (benachbart)? Ein Tunnelausgang darf nicht gleich wieder Eingang sein. */
  tunnelOk(a: number, b: number) {
    const w = this.sim.w;
    return Math.abs((a % w) - (b % w)) + Math.abs(Math.floor(a / w) - Math.floor(b / w)) === 1;
  }

  emitRoute(cmds: Cmd[], path: number[], to: Pos) {
    const s = this.sim;
    const [tw, th] = size(to.kind);
    const step = (a: number, b: number) => (b === undefined ? -1 : this.tunnelOk(a, b) ? 0 : 1); // 0 Band, 1 Tunnel
    for (let k = 0; k < path.length; k++) {
      const x = path[k] % s.w,
        y = (path[k] - x) / s.w;
      let dir = 0;
      // Tunnel: Eingang vor einem Sprung, Ausgang danach
      const tunnel = (k < path.length - 1 && step(path[k], path[k + 1]) === 1) || (k > 0 && step(path[k - 1], path[k]) === 1);
      if (k < path.length - 1) {
        const nx = path[k + 1] % s.w,
          ny = (path[k + 1] - nx) / s.w;
        dir = DX.findIndex((dx, d) => Math.sign(dx) === Math.sign(nx - x) && Math.sign(DY[d]) === Math.sign(ny - y));
      } else {
        for (let d = 0; d < 4; d++) {
          const nx = x + DX[d],
            ny = y + DY[d];
          if (nx >= to.x && nx < to.x + tw && ny >= to.y && ny < to.y + th) dir = d;
        }
      }
      this.place(cmds, tunnel ? 'tunnel' : 'belt', x, y, dir);
    }
  }
}
