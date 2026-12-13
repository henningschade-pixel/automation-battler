import { Sim } from '../src/sim/sim';
// Ausleger mit Ausgang nach rechts: Überschuss läuft nur auf das Band rechts, nicht auf das Band oben
const s = new Sim(1, [null, null]);
const hq = s.buildings.get(s.hqId[0])!;
const y = hq.y - 6, x = hq.x + 2;
const cmd = (kind: string, cx: number, cy: number, dir: number) => s.queue.push({ t: 'place', p: 0, kind, x: cx, y: cy, dir } as any);
cmd('belt', x - 1, y, 0); // Zuleitung von links
cmd('outpost', x, y, 0); // 2x2, Ausgang rechts
cmd('belt', x + 2, y, 0); // Ausgang rechts
cmd('belt', x, y - 1, 3); // Band oben, zeigt weg (darf nichts bekommen)
s.step();
const feed = s.at(x - 1, y)!, right = s.at(x + 2, y)!, top = s.at(x, y - 1)!;
let gotRight = 0, gotTop = 0;
for (let i = 0; i < 2000; i++) {
  if (!feed.item) { feed.item = 5; feed.prog = 0; }
  s.step();
  if (right.item) { gotRight++; right.item = 0; }
  if (top.item) { gotTop++; top.item = 0; }
}
console.log('rechts', gotRight, 'oben', gotTop, gotRight > 0 && gotTop === 0 ? 'OK' : 'FEHLER');
