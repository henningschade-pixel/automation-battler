// Bänder, Tunnel und Einmündungen auf dem Sechseck-Raster. Aufruf: npx tsx test/hexbelt.ts
import { ITEM } from '../src/config';
import { step } from '../src/hex';
import { Sim } from '../src/sim/sim';
const s = new Sim(1, [null, null]);
s.players[0].tech.tier2 = 1;
s.players[0].tech.outCap = 5; // mehrere Ausleger erlauben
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
  a.item = ITEM.ruby;
  run(25);
  ok(!a.item && s.at(x1, y1)!.item === ITEM.ruby, `Richtung ${d}: Ware wandert von (${x0},${y0}) nach (${x1},${y1})`);
  s.apply({ t: 'remove', p: 0, x: x0, y: y0 });
  s.apply({ t: 'remove', p: 0, x: x1, y: y1 });
}

// 2) Untergrund unterquert ein Querband: Einstieg, Weg unter der Erde, Ausstieg
{
  const y = hq.y + 6,
    x = hq.x - 3;
  const [mx, my] = step(x, y, 0);
  P('belt', mx, my, 1); // Querband in der Mitte
  const [ex, ey] = step(x, y, 0, 3);
  s.apply({ t: 'dig', p: 0, x0: x, y0: y, x1: ex, y1: ey, dir: 0 });
  const t = s.at(x, y)!;
  ok(t.kind === 'tunnel' && t.uin && t.link === s.at(ex, ey)!.id && t.upath.length === 2, `Einstieg und Ausstieg verbunden, Weg ${t.upath.length} Felder`);
  t.item = ITEM.amber;
  t.prog = 1000;
  run(80);
  ok(s.at(ex, ey)!.item === ITEM.amber || s.at(...step(ex, ey, 0))?.item === ITEM.amber, 'Untergrund bringt Bernstein unter dem Querband hindurch');
  ok(s.at(mx, my)!.item !== ITEM.amber, 'Querband bekommt nichts ab');
  // Zweiter Untergrund darf den ersten nicht kreuzen: er muss ausweichen oder scheitert
  const [ax, ay] = step(mx, my, 4, 2);
  const [bx, by] = step(mx, my, 1, 2);
  s.apply({ t: 'dig', p: 0, x0: ax, y0: ay, x1: bx, y1: by, dir: 1 });
  const e2 = s.at(ax, ay);
  ok(!e2 || !e2.upath.some((i) => t.upath.includes(i)), 'Zweiter Untergrund kreuzt den ersten nicht');
  const before = s.count(0, 'belt');
  s.apply({ t: 'remove', p: 0, x: ex, y: ey });
  ok(!s.at(x, y) && s.uAt[t.upath[0]] === 0, 'Ausstieg abreißen entfernt Einstieg und Weg');
  ok(s.count(0, 'belt') === before - 4, 'Untergrundlänge zählt zum Transport-Limit');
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
  s.at(side[0], side[1])!.item = ITEM.ruby;
  const o = s.at(...out)!;
  let got = false;
  for (let i = 0; i < 200; i++) {
    s.step();
    if (o.mult > 0 || o.inv[ITEM.ruby] > 0) got = true;
  }
  ok(o.kind === 'outpost' && got, 'Seitlich eingemündeter Rubin erreicht den Ausleger und brennt');
}

// 4) Abzweig ohne Verteiler: ein Band, das von einem Band wegführt (tap), bekommt abwechselnd Ware
{
  const y = hq.y - 3,
    x = hq.x + 3;
  const line: [number, number][] = [[x, y]];
  for (let k = 0; k < 4; k++) line.push(step(...line[line.length - 1], 0));
  for (const [a, b] of line) P('belt', a, b, 0);
  // Abzweig vom dritten Band nach Südost (Richtung 1), zwei Felder lang
  const b1 = step(...line[2], 1);
  const b2 = step(...b1, 1);
  s.apply({ t: 'place', p: 0, kind: 'belt', x: b1[0], y: b1[1], dir: 1, tap: 4 });
  P('belt', b2[0], b2[1], 1);
  ok(s.at(...b1)!.tap === 4, 'Abzweig merkt sich sein Quellband');
  const end = line[line.length - 1];
  let main = 0,
    br = 0;
  for (let i = 0; i < 1200; i++) {
    const a = s.at(...line[0])!;
    if (!a.item && i % 10 === 0) a.item = ITEM.ruby;
    s.step();
    const e = s.at(...end)!, f = s.at(...b2)!;
    if (e.item && e.prog >= 1000) (main++, (e.item = 0));
    if (f.item && f.prog >= 1000) (br++, (f.item = 0));
  }
  ok(main > 10 && br > 10 && Math.abs(main - br) <= 2, `Abzweig teilt abwechselnd: Hauptstrecke ${main}, Abzweig ${br}`);
  // Ein Band, das nur daneben liegt (ohne tap), bekommt nichts
  ok(s.at(...line[2])!.kind === 'belt', 'Hauptband bleibt erhalten');
}

// 5) Filter mit Müllschlucker: eingestellte Ware läuft weiter, Fremdes landet im Müll statt das Band zu verstopfen
{
  const y = hq.y + 8,
    x = hq.x + 4;
  const a = [x, y] as [number, number];
  const f = step(...a, 0);
  const c = step(...f, 0);
  const o = step(...c, 0);
  P('belt', a[0], a[1], 0);
  P('belt', f[0], f[1], 0);
  P('filter', f[0], f[1], 0); // auf das Band gesetzt
  P('belt', c[0], c[1], 0);
  P('outpost', o[0], o[1]);
  const tr = step(...f, 2);
  P('trash', tr[0], tr[1]);
  ok(s.at(...f)!.kind === 'filter' && s.at(...f)!.dep === ITEM.ruby, 'Filter steht auf dem Band und lässt Rubin durch');
  let k = 0;
  for (let i = 0; i < 600; i++) {
    const b = s.at(...a)!;
    if (!b.item && i % 12 === 0) b.item = k++ % 2 ? ITEM.ruby : ITEM.rubyOre;
    s.step();
  }
  const tb = s.at(...tr)!;
  ok(s.stats[0].trashed[ITEM.rubyOre] > 15, `Rubinerz landet im Müllschlucker (${s.stats[0].trashed[ITEM.rubyOre]})`);
  ok(s.stats[0].trashed[ITEM.ruby] === 0 && (s.at(...o)!.mult > 0 || s.at(...o)!.inv[ITEM.ruby] > 0), 'Rubin erreicht den Ausleger');
  void tb;
  s.apply({ t: 'place', p: 0, kind: 'filter', x: f[0], y: f[1], dir: 0 });
  ok(s.at(...f)!.dep === ITEM.emerald, 'Erneut anklicken wechselt auf Smaragd');
}

// 6) Gebäude-Limit: ohne Forschung nur so viele Ausleger, wie das Limit erlaubt
{
  const t = new Sim(1, [null, null]);
  const h = t.buildings.get(t.hqId[0])!;
  let n = 0;
  for (let k = 0; k < 4; k++) {
    t.apply({ t: 'place', p: 0, kind: 'outpost', x: h.x - 5 + 3 * k, y: h.y + 5, dir: 0 });
  }
  for (const b of t.buildings.values()) if (b.p === 0 && b.kind === 'outpost') n++;
  ok(n === 1, `Ohne Forschung nur ein Ausleger (${n})`);
}
console.log(fails ? `${fails} Fehler` : 'alles ok');
process.exit(fails ? 1 : 0);
