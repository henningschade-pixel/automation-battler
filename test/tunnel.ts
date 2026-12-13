import { Sim } from '../src/sim/sim';
const s = new Sim();
s.players[0].tech.tier2 = 1;
s.ai.think = () => [];
const P = (kind: any, x: number, y: number, dir = 0) => s.apply({ t: 'place', p: 0, kind, x, y, dir });
// Schmelze bei (7,17), Bohrer (8,16),(9,17)
P('smelter', 7, 17); P('miner', 8, 16); P('miner', 9, 17);
// Band nach unten von (9,18) bis (9,21), Ausleger (9,22)
for (let y = 18; y <= 21; y++) P('belt', 9, y, 1);
P('outpost', 9, 22);
// Querband bei y=20 von links nach rechts mit Tunnel ueber x=9
P('belt', 4, 23, 0);
// Kreuzung: horizontale Linie y=18? Teste Tunnel: Eingang (8,20) dir0, Ausgang (10,20) dir0
P('tunnel', 8, 20, 0); P('tunnel', 10, 20, 0); P('belt', 11, 20, 0);
const t8 = s.at(8, 20)!; t8.item = 3; t8.prog = 0;
for (let i = 0; i < 60; i++) s.step();
console.log('tunnel item now at', [...s.buildings.values()].filter(b => b.item === 3 && b.y === 20 && b.x > 9).map(b => b.kind + '@' + b.x));
for (let i = 0; i < 2000; i++) s.step();
const o = s.at(9, 22)!; console.log('outpost mult', o.mult, 'inv', o.inv, 'store', s.players[0].store, 'territory', s.territoryCount());
