// Belagerer: zersetzt gegnerischen Besitz Richtung 0, nimmt aber nichts ein und wirkt nicht auf eigenem Gebiet.
// Aufruf: npx tsx test/siege.ts
import { CONFIG, ITEM } from '../src/config';
import { Sim } from '../src/sim/sim';
const s = new Sim(1, [null, null]);
s.players[0].tech.tier2 = 1;
const C = CONFIG.territory.cell;
// weit weg von beiden Haupthäusern: eine eigene Insel, daneben gegnerisches Gebiet (kein anderer Druck wirkt dort)
const bx = 30, by = 60;
for (let y = by - 6; y < by + 9; y++) for (let x = bx - 6; x < bx + 15; x++) { const i = s.idx(x, y); const mine = x < bx + 3; s.v[i] = mine ? CONFIG.territory.max : -CONFIG.territory.max; s.owner[i] = mine ? 1 : 2; }
s.apply({ t: 'place', p: 0, kind: 'siege', x: bx, y: by, dir: 0 });
const b = s.at(bx, by)!;
if (!b || b.kind !== 'siege') throw new Error('Belagerer nicht gesetzt');
const zx = Math.floor((bx + 4) / C) * C, zy = Math.floor(by / C) * C;
for (let i = 0; i < 20 * 60; i++) { b.inv[ITEM.steel] = 2; s.step(); }
const v = s.v[s.idx(zx, zy)];
console.log('Besitz der Nachbarzone nach 60 s:', v, 'Besitzer', s.owner[s.idx(zx, zy)], 'Wirkung', b.eff);
if (v < -50) throw new Error('Belagerer hat nicht zersetzt');
if (v > 0 || s.owner[s.idx(zx, zy)] !== 2) throw new Error('Belagerer hat Gebiet eingenommen');
console.log('ok');
