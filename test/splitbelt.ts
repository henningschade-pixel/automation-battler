import { Sim } from '../src/sim/sim';
// Verteiler auf ein bestehendes Band setzen: Band wird ersetzt, Ware fließt in beide Abzweige weiter
const s = new Sim(); s.ai.think = () => [];
const P = (kind: any, x: number, y: number, dir = 0) => s.apply({ t: 'place', p: 0, kind, x, y, dir });
const hq = [...s.buildings.values()].find((b) => b.kind === 'hq' && b.p === 0)!;
const y = hq.y + 5, x0 = hq.x - 3;
for (let x = x0; x <= x0 + 6; x++) P('belt', x, y, 0);
P('belt', x0 + 3, y + 1, 1); P('belt', x0 + 3, y + 2, 1); // Abzweig nach unten
s.at(x0 + 3, y)!.item = 1; // Ware auf dem Band, das ersetzt wird
P('splitter', x0 + 3, y, 0);
const sp = s.at(x0 + 3, y)!;
let ok = sp.kind === 'splitter' && sp.outq.length === 1;
s.at(x0, y)!.item = 1; s.at(x0 + 1, y)!.item = 1;
for (let i = 0; i < 200; i++) s.step();
const right = [x0 + 4, x0 + 5, x0 + 6].some((x) => s.at(x, y)!.item);
const down = [1, 2].some((d) => s.at(x0 + 3, y + d)!.item);
console.log('splitter', sp.kind, 'kept item', ok, 'right', right, 'down', down);
if (!(ok && right && down)) process.exit(1);
