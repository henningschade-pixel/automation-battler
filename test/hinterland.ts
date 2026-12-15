// Prüft 0.16: Kohle und Kristall im eigenen Hinterland, Uranit nur auf der Mittellinie, Karte drehsymmetrisch,
// KI erschließt die eigene Kohle und baut Stahl, Ablauf deterministisch.  Aufruf: npx tsx test/hinterland.ts
import { Sim } from '../src/sim/sim';
import { ITEM } from '../src/config';
let fail = 0;
const check = (ok: boolean, msg: string) => {
  console.log(ok ? 'ok  ' : 'FEHL', msg);
  if (!ok) fail++;
};
const s = new Sim(4242, ['normal', 'normal']);
const { w, h } = s;
let sym = true;
const xs: Record<number, number[]> = {};
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) {
    const d = s.deposit[s.idx(x, y)];
    if (d !== s.deposit[s.idx(w - 1 - x, h - 1 - y)]) sym = false; // halbe Drehung
    if (d && x < w / 2) (xs[d] ??= []).push(x);
  }
check(sym, 'Vorkommen drehsymmetrisch (beide Seiten gleich)');
const hqX = s.buildings.get(s.hqId[0])!.x;
check(Math.max(...xs[ITEM.coal]) < hqX + 20, `Kohle im Hinterland (x bis ${Math.max(...xs[ITEM.coal])})`);
check(Math.max(...xs[ITEM.crystal]) < hqX + 12, `Kristall im Hinterland (x bis ${Math.max(...xs[ITEM.crystal])})`);
check(Math.min(...xs[ITEM.uranite]) > w / 2 - 6, `Uranit nur an der Mittellinie (x ab ${Math.min(...xs[ITEM.uranite])})`);

const t = new Sim(4242, ['normal', 'normal']);
for (let i = 0; i < 12 * 1200; i++) {
  s.step();
  t.step();
}
check(s.hash() === t.hash(), 'gleicher Seed, gleicher Spielstand nach 12 min (deterministisch)');
for (let p = 0; p < 2; p++) {
  let steel = 0;
  for (const b of s.buildings.values()) if (b.p === p && b.kind === 'furnace') steel += b.madeRate[ITEM.steel];
  const coal = [...s.buildings.values()].some((b) => b.p === p && b.kind === 'miner' && b.dep === ITEM.coal);
  check(coal && steel >= 10, `${p ? 'Rot' : 'Blau'}: Kohle erschlossen, Hochöfen machen ${steel} Stahl/min`);
}
process.exit(fail ? 1 : 0);
