// Bänder, Tunnel und Einmündungen auf dem Sechseck-Raster. Aufruf: npx tsx test/hexbelt.ts
import { ITEM } from '../src/config';
import { step } from '../src/hex';
import { Sim } from '../src/sim/sim';
const s = new Sim(1, [null, null]);
s.players[0].tech.tier2 = 1;
const hq = s.buildings.get(s.hqId[0])!;
const P = (kind: string, x: number, y: number, dir = 0) => s.apply({ t: 'place', p: 0, kind, x, y, dir });
let fails = 0;
const ok = (c: boolean, msg: string) => {
  console.log(c ? 'ok  ' : 'FEHL', msg);
  if (!c) fails++;
};
const run = (n: number) => {
  for (let i = 0; i < n; i++) s.step();
};

// 1) In jede der sechs Richtungen läuft Ware auf das nächste Band
for (let d = 0; d < 6; d++) {
  const [x0, y0] = [hq.x - 1, hq.y - 6];
  const [x1, y1] = step(x0, y0, d);
  P('belt', x0, y0, d);
  P('belt', x1, y1, d);
  const a = s.at(x0, y0)!;
  a.item = ITEM.barren;
  run(25);
  ok(!a.item && s.at(x1, y1)!.item === ITEM.barren, `Richtung ${d}: Ware wandert von (${x0},${y0}) nach (${x1},${y1})`);
  s.apply({ t: 'remove', p: 0, x: x0, y: y0 });
  s.apply({ t: 'remove', p: 0, x: x1, y: y1 });
}

// 2) Tunnel unterquert ein Querband
{
  const y = hq.y + 6,
    x = hq.x - 3;
  P('tunnel', x, y, 0);
  const [mx, my] = step(x, y, 0);
  P('belt', mx, my, 1); // Querband in der Mitte
  const [ex, ey] = step(x, y, 0, 3);
  P('tunnel', ex, ey, 0);
  const t = s.at(x, y)!;
  t.item = ITEM.steel;
  run(30);
  ok(s.at(ex, ey)!.item === ITEM.steel || s.at(...step(ex, ey, 0))?.item === ITEM.steel, 'Tunnel bringt Stahl unter dem Querband hindurch');
  ok(s.at(mx, my)!.item !== ITEM.steel, 'Querband bekommt nichts ab');
}

// 3) Einmündung von der Seite und Lieferung an einen Ausleger
{
  const y = hq.y + 2,
    x = hq.x + 3;
  const line: [number, number][] = [[x, y]];
  for (let k = 0; k < 3; k++) line.push(step(...line[line.length - 1], 0));
  for (const [a, b] of line) P('belt', a, b, 0);
  const out = step(...line[line.length - 1], 0);
  P('outpost', out[0], out[1]);
  // Seitenband aus Nordwest zeigt auf das zweite Band (Richtung Südost = 1)
  const side = step(...line[1], 4);
  P('belt', side[0], side[1], 1);
  s.at(side[0], side[1])!.item = ITEM.barren;
  const o = s.at(...out)!;
  let got = false;
  for (let i = 0; i < 200; i++) {
    s.step();
    if (o.mult > 0 || o.inv[ITEM.barren] > 0) got = true;
  }
  ok(o.kind === 'outpost' && got, 'Seitlich eingemündeter Barren erreicht den Ausleger und brennt');
}
console.log(fails ? `${fails} Fehler` : 'alles ok');
process.exit(fails ? 1 : 0);
