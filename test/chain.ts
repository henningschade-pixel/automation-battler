import { Sim } from '../src/sim/sim';
import { ITEM } from '../src/config';
const s = new Sim(); s.ai.think = () => [];
const ps = s.players[0]; ps.tech.tier2 = 1; ps.tech.tier3 = 1;
const P = (kind: any, x: number, y: number, dir = 0) => { s.apply({ t: 'place', p: 0, kind, x, y, dir }); return s.at(x, y)!; };
// Reaktorwerk (3x3) bei (10,24), Band nach rechts zum Leuchtfeuer (14..16, 24..26)
const r = P('reactor', 2, 27); const bl = P('belt', 5, 28, 0); const be = P('beacon', 6, 27);
console.log(r?.kind, bl?.kind, be?.kind);
r.inv[ITEM.lens] = 4; r.inv[ITEM.rod] = 4; r.inv[ITEM.barren] = 6;
for (let i = 0; i < 1600; i++) s.step();
console.log('beacon mult', be.mult, 'build', be.build, 'inv', be.inv.join(','), 'press at center', s.pp[s.idx(7, 28)]);
// Hochofen: Barren 2 + Koks 1
const f = P('furnace', 8, 18); f.inv[ITEM.barren] = 6; f.inv[ITEM.coke] = 3; const ob = P('belt', 11, 18, 0);
for (let i = 0; i < 100; i++) s.step();
console.log('furnace inv', f.inv.join(','), 'outq', f.outq, 'belt item', s.at(11,18)?.item, s.at(12,18)?.item);
