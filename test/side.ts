import { Sim } from '../src/sim/sim';
const s = new Sim(); s.ai.think = () => [];
const P = (kind: any, x: number, y: number, dir = 0) => s.apply({ t: 'place', p: 0, kind, x, y, dir });
// Hauptband y=22 von x=3..9 nach rechts, Zubringer von oben bei x=6 (y=19..21, nach unten)
for (let x = 2; x <= 9; x++) P("belt", x, 23, 0);
for (let y = 20; y <= 22; y++) P("belt", 4, y, 1);
s.at(4, 20)!.item = 3; s.at(2, 23)!.item = 1;
for (let i = 0; i < 120; i++) s.step();
console.log([...s.buildings.values()].filter(b => b.item).map(b => `${b.item}@${b.x},${b.y}`));
