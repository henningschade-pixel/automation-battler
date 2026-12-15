import { Sim } from '../src/sim/sim';
const s = new Sim();
const dump = () => {
  let out = '';
  for (let y = 0; y < s.h; y++) {
    let row = y & 1 ? ' ' : '';
    for (let x = 0; x < s.w; x++) {
      const b = s.at(x, y);
      if (b) row += (({ hq: 'H', belt: '>\\/<`\''[b.dir], tunnel: 'T', miner: 'M', smelter: 'S', coker: 'C', furnace: 'F', splitter: 'Y', tower: 'O', outpost: 'P', mill:'m', glassworks:'g', enricher:'n', reactor:'R', refR:'r', refG:'g', refB:'b', mixRG:'1', mixRB:'2', mixGB:'3' } as any)[b.kind]) + ' ';
      else { const d = s.deposit[s.idx(x, y)]; const o = s.owner[s.idx(x, y)]; row += d === 1 ? (o ? 'e' : ',') : d === 2 ? (o ? 'k' : '*') : d === 3 ? (o ? 'c' : ':') : d === 4 ? (o ? 'u' : '%') : o === 1 ? '+' : o === 2 ? '-' : '.'; row += ' '; }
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
for (const b of s.buildings.values()) if (['tower','outpost','smelter','furnace','coker'].includes(b.kind)) { (st[b.kind] ??= [0, 0]); st[b.kind][b.mult > 0 || b.timer>0 ? 0 : 1]++; }
console.log('active/idle', JSON.stringify(st));
const fx: any = {};
for (const b of s.buildings.values()) if (b.p === 1 && ['coker', 'furnace', 'tower', 'outpost'].includes(b.kind)) (fx[b.kind] ??= []).push(b.kind === 'coker' || b.kind === 'furnace' ? b.inv.join('') + '/' + b.outq.length : b.mult);
console.log(JSON.stringify(fx));
