// Belagerer: zersetzt gegnerischen Besitz Richtung 0, nimmt aber nichts ein und wirkt nicht auf eigenem Gebiet.
// Aufruf: npx tsx test/siege.ts
import { CONFIG, ITEM } from '../src/config';
import { Sim } from '../src/sim/sim';
import { fromQ, step } from '../src/hex';
const s = new Sim(1, [null, null]);
s.players[0].tech.tier2 = 1;
// weit weg von beiden Haupthäusern: eine eigene Insel, daneben gegnerisches Gebiet (kein anderer Druck wirkt dort).
// Besitz wird je Zone gesetzt (Zonen sind Blumen aus 7 Sechsecken); eigen ist, was links von bx+3 liegt.
const bx = 30, by = 70;
const zones = new Set<number>();
for (let y = by - 7; y < by + 10; y++) for (let x = bx - 6; x < bx + 15; x++) zones.add(s.zoneOf[s.idx(x, y)]);
for (const z of zones) {
  const mine = fromQ((s.zX2[z] - s.zY[z]) / 2, s.zY[z]) < bx + 3; // Spalte der Zonenmitte
  for (const i of s.zTiles[z]) { s.v[i] = mine ? CONFIG.territory.max : -CONFIG.territory.max; s.owner[i] = mine ? 1 : 2; }
}
s.apply({ t: 'place', p: 0, kind: 'siege', x: bx, y: by, dir: 0 });
const b = s.at(bx, by)!;
if (!b || b.kind !== 'siege') throw new Error('Belagerer nicht gesetzt');
const [zx, zy] = step(bx, by, 0, 5);
for (let i = 0; i < 20 * 60; i++) { b.inv[ITEM.steel] = 2; s.step(); }
const v = s.v[s.idx(zx, zy)];
console.log('Besitz der Nachbarzone nach 60 s:', v, 'Besitzer', s.owner[s.idx(zx, zy)], 'Wirkung', b.eff);
if (v < -50) throw new Error('Belagerer hat nicht zersetzt');
if (v > 0 || s.owner[s.idx(zx, zy)] !== 2) throw new Error('Belagerer hat Gebiet eingenommen');
console.log('ok');
