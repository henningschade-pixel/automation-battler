import { Sim } from '../src/sim/sim';
import { ITEMS } from '../src/config';
const s = new Sim(+(process.argv[5] ?? 20261213), [process.argv[3] ?? 'normal', process.argv[4] ?? 'normal'] as any);
const M = +(process.argv[2] ?? 30); const t0=Date.now();
for (let m = 1; m <= M && s.winner < 0; m++) {
  for (let i = 0; i < 1200 && s.winner < 0; i++) s.step();
  if (m % 3) continue;
  const out = [0,1].map(p => { const c: any = {}; for (const b of s.buildings.values()) if (b.p===p && b.kind!=='belt' && b.kind!=='tunnel') { const k = b.kind + (b.burnA? ':'+ITEMS[b.burnA].name:''); c[k]=(c[k]??0)+1; } return JSON.stringify(c); });
  console.log(m, s.territoryCount(), JSON.stringify(s.players[0].tech), out.join(' | '), ((Date.now()-t0)/1000|0)+'s');
}
console.log('winner', s.winner, s.endReason, (s.tick/1200).toFixed(1));
