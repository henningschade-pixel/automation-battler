// KI gegen KI mit Auswertung: Gebiet, Druck, was die Regler gebracht haben
// Aufruf: npx tsx test/roi.ts [Minuten=30] [Seeds=3] [ProfilBlau] [ProfilRot]
import { Sim } from '../src/sim/sim';
const min = Number(process.argv[2] || 30), n = Number(process.argv[3] || 3);
const a = process.argv[4] || 'normal', b = process.argv[5] || 'normal';
const dm = (v: number) => Math.round(v / 10 / 1200);
for (let k = 0; k < n; k++) {
  const s = new Sim(1000 + k * 7919, [a, b]);
  for (let i = 0; i < min * 1200 && s.winner < 0; i++) s.step();
  const [ta, tb] = s.territoryCount();
  const side = (p: number) => { const st = s.stats[p]; return `Gebiet ${[ta, tb][p]} Druck-Ø ${Math.round(st.pressure / s.tick / 10)} geopfert ${dm(st.forgone)} gewonnen ${dm(st.techGain)} Stärke ${s.players[p].tech.pressure} Bollw ${s.players[p].tech.wall} Durchb ${s.players[p].tech.breach} blockte ${dm(st.wallBlocked)} verlor ${dm(st.lostToWall)} zurück ${dm(st.breachRestored)}`; };
  console.log(`seed ${1000 + k * 7919} ${a} vs ${b}: winner ${s.winner} min ${(s.tick / 1200).toFixed(1)} | B ${side(0)} | R ${side(1)}`);
}
