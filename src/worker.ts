import { CONFIG, PRESSURE } from './config';
import { Sim, type Cmd } from './sim/sim';

let profiles: (string | null)[] = [null, 'normal']; // null = Mensch
let sim = new Sim(CONFIG.seed, profiles);
let speed = 1;
let paused = false;
let last = performance.now();
let owed = 0;

function snapshot() {
  const blds = [];
  for (const b of sim.buildings.values())
    blds.push({
      id: b.id,
      kind: b.kind,
      p: b.p,
      x: b.x,
      y: b.y,
      w: b.w,
      h: b.h,
      dir: b.dir,
      item: b.item,
      prog: b.prog,
      mult: b.mult,
      build: PRESSURE[b.kind] ? b.build / PRESSURE[b.kind].buildTicks : 1,
      fuel: b.fuel,
      timer: b.timer,
      inv: b.inv.slice(),
      outq: b.outq.length,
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
    blds,
    players: sim.players.map((p) => ({ store: p.store.slice(), tech: { ...p.tech } })),
    terr: [ta, tb],
    hq: [sim.hqValue(0), sim.hqValue(1)],
    winner: sim.winner,
    endReason: sim.endReason,
    events,
    paused,
    speed,
    watch: !!profiles[0],
    profiles,
  };
}

function init() {
  postMessage({ t: 'init', w: sim.w, h: sim.h, deposit: sim.deposit.slice() });
}

self.onmessage = (e: MessageEvent) => {
  const m = e.data;
  if (m.t === 'cmd') {
    if (profiles[0]) return; // KI gegen KI: nur zuschauen
    const c = m.cmd as Cmd;
    c.p = 0; // der Mensch steuert immer Seite 0
    sim.queue.push(c);
  } else if (m.t === 'speed') {
    speed = m.v;
    paused = false;
  } else if (m.t === 'pause') {
    paused = !paused;
  } else if (m.t === 'restart') {
    if (m.profiles) profiles = m.profiles;
    sim = new Sim(m.seed ?? CONFIG.seed, profiles);
    paused = false;
    owed = 0;
    init();
  }
};

init();
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(250, now - last);
  last = now;
  if (!paused && sim.winner < 0) {
    owed += (dt * CONFIG.ticksPerSecond * speed) / 1000;
    let n = 0;
    while (owed >= 1 && n < 200) {
      sim.step();
      owed -= 1;
      n++;
    }
  }
  postMessage(snapshot());
}, 1000 / CONFIG.ticksPerSecond);
