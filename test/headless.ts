import { Sim } from '../src/sim/sim';
const s = new Sim();
const dump = () => {
  let out = '';
  for (let y = 0; y < s.h; y++) {
    let row = '';
    for (let x = 0; x < s.w; x++) {
      const b = s.at(x, y);
      if (b) row += ({ hq: 'H', belt: '>v<^'[b.dir], tunnel: 'T', miner: 'M', smelter: 'S', factory: 'F', splitter: 'Y', tower: 'O', outpost: 'P' } as any)[b.kind];
      else { const d = s.deposit[s.idx(x, y)]; const o = s.owner[s.idx(x, y)]; row += d === 1 ? (o ? 'e' : ',') : d === 2 ? (o ? 'k' : '*') : o === 1 ? '+' : o === 2 ? '-' : '.'; }
    }
    out += row + '\n';
  }
  return out;
};
const T = Number(process.argv[2] || 6000);
const t0 = Date.now();
for (let i = 0; i < T; i++) {
  s.step();
  if (i % 1200 === 0 || i === T - 1) {
    const [a, b] = s.territoryCount();
    console.log(`tick ${s.tick} min ${(s.tick / 1200).toFixed(1)} own P:${a} AI:${b} bld:${s.buildings.size} chains:${s.ai.chains.map(c=>c.purpose+c.nodes.length).join(',')} store:${s.players[1].store} tech:${JSON.stringify(s.players[1].tech)} hq0:${s.hqValue(0)} winner:${s.winner}`);
  }
}
console.log(dump());
console.log('ms', Date.now() - t0, s.events.slice(-5));
const st: Record<string, number[]> = {};
for (const b of s.buildings.values()) if (b.kind === 'tower' || b.kind === 'outpost' || b.kind==='smelter') { (st[b.kind] ??= [0, 0]); st[b.kind][b.mult > 0 || b.timer>0 ? 0 : 1]++; }
console.log('active/idle', JSON.stringify(st));
