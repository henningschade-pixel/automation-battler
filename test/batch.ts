// KI gegen KI, viele Seeds: wie oft faellt ein Haupthaus in N Minuten?
// Aufruf: npx tsx test/batch.ts [Minuten=60] [Seeds=8] [ProfilBlau] [ProfilRot] [Startseed]
import { Sim } from '../src/sim/sim';
const min = Number(process.argv[2] || 60), n = Number(process.argv[3] || 8);
const a = process.argv[4] || 'normal', b = process.argv[5] || 'normal', s0 = Number(process.argv[6] || 1000);
let wins = 0;
for (let k = 0; k < n; k++) {
  const s = new Sim(s0 + k * 7919, [a, b]);
  for (let i = 0; i < min * 1200 && s.winner < 0; i++) s.step();
  const [ta, tb] = s.territoryCount();
  if (s.winner === 0 || s.winner === 1) wins++;
  console.log(`seed ${s0 + k * 7919}: winner ${s.winner} ${s.endReason} min ${(s.tick / 1200).toFixed(1)} Blau:${ta} Rot:${tb} hq ${s.hqValue(0)}/${s.hqValue(1)} tech ${JSON.stringify(s.players[0].tech)} ${JSON.stringify(s.players[1].tech)}`);
}
console.log(`${a} vs ${b}: HQ gefallen in ${wins}/${n} Partien (${min} min)`);
