import { CONFIG, PRESSURE } from './config';
import { Sim, type Cmd } from './sim/sim';

let profiles: (string | null)[] = [null, 'normal']; // null = Mensch
let sim = new Sim(CONFIG.seed, profiles);
let speed = 1;
let paused = false;
let last = performance.now();
let owed = 0;

/* Mehrspieler (Lockstep, siehe src/net/mp.ts):
   solo  – wie bisher, ein Mensch (Seite 0) gegen KI.
   host  – Gastgeber: rechnet frei, versieht jeden Befehl mit dem Tick seiner Ausführung und meldet ihn als frames.
   guest – Gast: rechnet nur bis zum Tick, den der Gastgeber freigegeben hat (upTo), mit dessen Befehlen. */
let mode: 'solo' | 'host' | 'guest' = 'solo';
let me = 0; // eigene Seite
let gen = 0; // Partie-Nummer, damit späte Nachrichten einer alten Partie nichts durcheinanderbringen
let peerOn = true; // Gastgeber: Mitspieler verbunden? Sonst steht die Partie.
let pending: Cmd[] = []; // Gastgeber: Befehle für den nächsten Tick
let outCmds: [number, Cmd][] = [];
let outHashes: [number, number][] = [];
let upTo = 0; // Gast: bis zu diesem Tick darf gerechnet werden
const frames = new Map<number, Cmd[]>(); // Gast: Befehle je Tick
const hostHash = new Map<number, number>();
const myHash = new Map<number, number>();
let desyncAt = -1;
const HASH_EVERY = 100; // alle 5 s

function addFrames(list: [number, Cmd][]) {
  for (const [t, c] of list) {
    const a = frames.get(t);
    if (a) a.push(c);
    else frames.set(t, [c]);
  }
}
function compare(t: number) {
  const a = hostHash.get(t),
    b = myHash.get(t);
  if (a === undefined || b === undefined) return;
  hostHash.delete(t);
  myHash.delete(t);
  if (a !== b) {
    if (desyncAt < 0) {
      desyncAt = t;
      postMessage({ t: 'desync', tick: t, gen });
    }
  } else postMessage({ t: 'insync', tick: t, gen });
}
/** ein Simulationsschritt im jeweiligen Modus */
function stepOnce() {
  if (mode === 'host') {
    for (const c of pending) {
      sim.queue.push(c);
      outCmds.push([sim.tick, c]);
    }
    pending = [];
  } else if (mode === 'guest') {
    const a = frames.get(sim.tick);
    if (a) {
      for (const c of a) sim.queue.push(c);
      frames.delete(sim.tick);
    }
  }
  sim.step();
  if (mode !== 'solo' && sim.tick % HASH_EVERY === 0) {
    const h = sim.hash();
    if (mode === 'host') outHashes.push([sim.tick, h]);
    else {
      myHash.set(sim.tick, h);
      compare(sim.tick);
    }
  }
}
let limit = CONFIG.matchMinutes; // Zeitlimit der laufenden Partie
function newGame(seed: number, prof: (string | null)[], lim = limit) {
  profiles = prof;
  limit = lim;
  sim = new Sim(seed, profiles, limit);
  paused = false;
  owed = 0;
  pending = [];
  outCmds = [];
  outHashes = [];
  frames.clear();
  hostHash.clear();
  myHash.clear();
  desyncAt = -1;
  upTo = 0;
  init();
}

function snapshot() {
  const blds = [];
  for (const b of sim.buildings.values())
    blds.push({
      id: b.id,
      kind: b.kind,
      p: b.p,
      x: b.x,
      y: b.y,
      n: b.n,
      dir: b.dir,
      tap: b.tap,
      link: b.link,
      uin: b.uin,
      upath: b.kind === 'tunnel' && b.uin ? b.upath : undefined,
      dep: b.dep,
      item: b.item,
      prog: b.prog,
      mult: b.mult,
      burnA: b.burnA,
      eff: b.eff,
      build: PRESSURE[b.kind] ? b.build / PRESSURE[b.kind].buildTicks : 1,
      fuel: b.fuel,
      timer: b.timer,
      inv: b.inv.slice(),
      outq: b.outq.length,
      ...(b.kind === 'belt' || b.kind === 'tunnel' || b.kind === 'splitter' ? {} : { use: b.useRate.slice(), made: b.madeRate.slice(), busy: b.busy }),
    });
  const [ta, tb] = sim.territoryCount();
  const events = sim.events;
  sim.events = [];
  return {
    t: 'state',
    tick: sim.tick,
    v: sim.v.slice(),
    owner: sim.owner.slice(),
    pp: sim.pp.slice(),
    pa: sim.pa.slice(),
    ep: sim.ep.slice(),
    ea: sim.ea.slice(),
    blds,
    players: sim.players.map((p) => ({ store: p.store.slice(), tech: { ...p.tech }, alloc: { ...p.alloc }, research: p.research, fill: Object.fromEntries(Object.entries(p.fill).map(([k, v]) => [k, v.slice()])) })),
    terr: [ta, tb],
    hq: [sim.hqValue(0), sim.hqValue(1)],
    winner: sim.winner,
    endReason: sim.endReason,
    events,
    paused,
    speed,
    limit,
    watch: !!profiles[0],
    profiles,
    mode,
    me,
    netWait: mode === 'host' && !peerOn,
    behind: mode === 'guest' ? upTo - sim.tick : 0,
  };
}

function init() {
  postMessage({ t: 'init', w: sim.w, h: sim.h, deposit: sim.deposit.slice(), zoneOf: sim.zoneOf.slice() });
}

self.onmessage = (e: MessageEvent) => {
  const m = e.data;
  if (m.t === 'cmd' || m.t === 'remote') {
    const c = m.cmd as Cmd;
    if (mode === 'solo') {
      if (profiles[0]) return; // KI gegen KI: nur zuschauen
      c.p = 0; // der Mensch steuert Seite 0
      sim.queue.push(c);
    } else if (mode === 'host') {
      c.p = m.t === 'remote' ? 1 : 0; // die Seite bestimmt der Gastgeber, nie der Absender
      if (sim.winner < 0) pending.push(c);
    }
  } else if (m.t === 'stats') {
    // Auswertung: im Online-Spiel erst nach Spielende, sonst jederzeit
    if (mode !== 'solo' && sim.winner < 0) return;
    postMessage({ t: 'stats', stats: sim.stats, samples: sim.samples, tick: sim.tick, winner: sim.winner, endReason: sim.endReason, profiles });
  } else if (m.t === 'speed') {
    if (mode === 'guest') return;
    speed = m.v;
    paused = false;
  } else if (m.t === 'pause') {
    if (mode === 'guest') return;
    paused = !paused;
  } else if (m.t === 'restart') {
    if (mode !== 'solo') return;
    newGame(m.seed ?? CONFIG.seed, m.profiles ?? profiles, m.limit ?? limit);
  } else if (m.t === 'mode') {
    mode = m.mode;
    me = mode === 'guest' ? 1 : 0;
    gen++;
    if (mode === 'solo') {
      newGame(CONFIG.seed, [null, 'normal'], m.limit ?? limit);
      return;
    }
    newGame(m.seed, [null, null], m.limit ?? 0);
    speed = m.speed ?? 1;
    paused = !!m.paused;
    peerOn = m.online ?? true;
    const log: [number, Cmd][] = m.log || [];
    if (mode === 'host') {
      // Fortsetzen nach Neuladen: bisherige Befehle nachrechnen
      const byTick = new Map<number, Cmd[]>();
      for (const [t, c] of log) (byTick.get(t) ?? byTick.set(t, []).get(t)!).push(c);
      while (sim.tick < m.upTo && sim.winner < 0) {
        for (const c of byTick.get(sim.tick) ?? []) sim.queue.push(c);
        sim.step();
      }
      sim.events = [];
      paused = m.upTo > 0; // fortgesetzte Partie startet angehalten
    } else {
      addFrames(log);
      upTo = m.upTo;
    }
  } else if (m.t === 'frames') {
    if (mode !== 'guest') return;
    addFrames(m.cmds);
    upTo = Math.max(upTo, m.upTo);
    speed = m.speed;
    paused = m.paused;
    for (const [t, h] of m.hashes || []) {
      hostHash.set(t, h);
      compare(t);
    }
  } else if (m.t === 'peer') {
    peerOn = !!m.on;
  }
};

init();
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(250, now - last);
  last = now;
  if (mode === 'guest') {
    // so schnell wie der Gastgeber; liegt der Gast zurück (Beitritt, Neuaufbau, Netz-Ruckler), holt er auf
    const lag = upTo - sim.tick;
    if (!paused) owed += (dt * CONFIG.ticksPerSecond * speed) / 1000;
    if (lag > 8) owed = Math.max(owed, lag - 4);
    const t0 = performance.now();
    while (owed >= 1 && sim.tick < upTo && sim.winner < 0 && performance.now() - t0 < 35) {
      stepOnce();
      owed -= 1;
    }
    if (sim.tick >= upTo) owed = Math.min(owed, 1);
  } else if (!paused && sim.winner < 0 && !(mode === 'host' && !peerOn)) {
    owed += (dt * CONFIG.ticksPerSecond * speed) / 1000;
    let n = 0;
    while (owed >= 1 && n < 200) {
      stepOnce();
      owed -= 1;
      n++;
    }
  } else owed = 0;
  if (mode === 'host') {
    postMessage({ t: 'frames', gen, upTo: sim.tick, cmds: outCmds, hashes: outHashes, speed, paused: paused || !peerOn });
    outCmds = [];
    outHashes = [];
  }
  postMessage(snapshot());
}, 1000 / CONFIG.ticksPerSecond);
