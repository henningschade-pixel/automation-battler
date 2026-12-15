import { Sim } from '../src/sim/sim';
const [a, b] = [process.argv[2] || 'normal', process.argv[3] || 'normal'];
const s = new Sim(Number(process.argv[4] || 1234567), [a, b]);
const T = Number(process.env.T || 48000);
for (let i = 0; i < T && s.winner < 0; i++) {
  s.step();
  if (i % 6000 === 5999) {
    const [ta, tb] = s.territoryCount();
    const f = (p: number) => { const ps = s.players[p]; return `tech ${Object.values(ps.tech).join('/')} alloc ${Object.values(ps.alloc).join('/')} fillP ${ps.fill.pressure[8]} store st ${ps.store[8]} ba ${ps.store[5]}`; };
    console.log(`min ${(s.tick / 1200).toFixed(0)} B:${ta} R:${tb} | ${f(0)} | ${f(1)}`);
  }
}
console.log(`winner ${s.winner} ${s.endReason} ${s.territoryCount()} hq ${s.hqValue(0)}/${s.hqValue(1)}`);
