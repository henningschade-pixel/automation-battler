// Zwei Partien mit gleichem Seed müssen Tick für Tick dieselbe Prüfsumme haben (Grundlage des Online-Abgleichs).
// Aufruf: npx tsx test/determinism.ts [Minuten=10]
import { Sim } from '../src/sim/sim';
const min = Number(process.argv[2] || 10);
const a = new Sim(4242, ['normal', 'aggressiv']),
  b = new Sim(4242, ['normal', 'aggressiv']);
let bad = 0;
for (let i = 0; i < min * 1200 && a.winner < 0; i++) {
  a.step();
  b.step();
  if (i % 100 === 0 && a.hash() !== b.hash()) {
    console.log('ABWEICHUNG bei Tick', a.tick);
    bad++;
    break;
  }
}
const [ta, tb] = a.territoryCount();
console.log(bad ? 'FEHLER' : 'ok', 'tick', a.tick, 'hash', a.hash().toString(16), 'Gebiet', ta, tb, 'Gebäude', a.buildings.size);
process.exit(bad ? 1 : 0);
