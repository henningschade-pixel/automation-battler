import { Sim } from '../src/sim/sim';
const [a, b] = [process.argv[2] || 'normal', process.argv[3] || 'normal'];
const s = new Sim(Number(process.argv[4] || 1234567), [a, b]);
for (let i = 0; i < Number(process.env.T || 36000) && s.winner < 0; i++) {
  s.step();
  if (i % 6000 === 0) {
    const [ta, tb] = s.territoryCount();
    console.log(`min ${(s.tick / 1200).toFixed(0)} Blau:${ta} Rot:${tb} bld:${s.buildings.size} tech0:${JSON.stringify(s.players[0].tech)} tech1:${JSON.stringify(s.players[1].tech)}`);
  }
}
const [ta, tb] = s.territoryCount();
console.log(`${a} vs ${b}: winner ${s.winner} (${s.endReason}) tick ${s.tick} Blau:${ta} Rot:${tb}`);
