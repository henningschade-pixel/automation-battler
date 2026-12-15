// Upgrade-Regler: Verteilung, automatisches Erforschen, Druckstärke ohne Obergrenze, Determinismus
// Aufruf: npx tsx test/upgrades.ts
import { ITEM, techCost } from '../src/config';
import { Sim } from '../src/sim/sim';

let fail = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? 'ok  ' : 'FEHL'} ${msg}`); if (!c) fail++; };

// 1) Verteilung: 30 % Druckstärke -> von 1000 Stahl gehen 300 in die Druckstärke (über Stufen hinweg)
{
  const s = new Sim(1, [null, null]);
  const ps = s.players[0];
  ps.tech.tier2 = 1;
  s.apply({ t: 'alloc', p: 0, tech: 'tier2', v: 0 });
  s.apply({ t: 'alloc', p: 0, tech: 'pressure', v: 30 });
  let div = 0;
  for (let i = 0; i < 1000; i++) if (s.divert(0, ITEM.steel) === 'pressure') { div++; ps.fill.pressure[ITEM.steel]++; s.levelUp(0, 'pressure'); }
  ok(div === 300, `30 % Regler zweigt ${div}/1000 Stahl ab`);
  let paid = ps.fill.pressure[ITEM.steel];
  for (let l = 0; l < ps.tech.pressure; l++) paid += techCost('pressure', l)![ITEM.steel];
  ok(paid === 300, `eingezahlt ${paid} = 300, Druckstärke Stufe ${ps.tech.pressure}`);
  ok(ps.tech.pressure >= 4, 'Druckstärke über die festen Stufen hinaus');
  ok(techCost('pressure', 40)![ITEM.steel] === 820, 'Stufe 41 hat noch Kosten (keine Obergrenze)');
  ok(s.divert(0, ITEM.barren) === '', 'Barren braucht keine Kategorie -> Druck');
}
// 2) Summe der Regler höchstens 100 %
{
  const s = new Sim(1, [null, null]);
  s.apply({ t: 'alloc', p: 0, tech: 'belt', v: 80 });
  s.apply({ t: 'alloc', p: 0, tech: 'miner', v: 60 });
  const a = s.players[0].alloc;
  ok(a.tier2 + a.belt + a.miner + a.pressure + a.tier3 <= 100, `Summe ${Object.values(a).join('+')} <= 100`);
}
// 3) Lager: Regler > 0 holt sich, was fehlt, und erforscht automatisch
{
  const s = new Sim(1, [null, null]);
  s.players[0].store[ITEM.barren] = 25;
  for (let i = 0; i < 10; i++) s.step();
  ok(s.players[0].tech.tier2 === 1 && s.players[0].store[ITEM.barren] === 5, `Stufe 2 aus dem Lager erforscht, Rest ${s.players[0].store[ITEM.barren]}`);
}
// 4) Determinismus: zwei KI-Partien mit gleichem Seed bleiben bitgleich
{
  const a = new Sim(4242, ['normal', 'sparer']), b = new Sim(4242, ['normal', 'sparer']);
  let same = true;
  for (let i = 0; i < 12000; i++) { a.step(); b.step(); if (i % 500 === 0 && a.hash() !== b.hash()) { same = false; break; } }
  ok(same && a.hash() === b.hash(), `10 min KI-Partie zweimal gerechnet: gleiche Prüfsumme, Druckstärke ${a.players[0].tech.pressure}/${a.players[1].tech.pressure}`);
}
process.exit(fail ? 1 : 0);
