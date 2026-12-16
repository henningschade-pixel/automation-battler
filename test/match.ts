// Eine KI-Partie für Balancing-Serien. Aufruf: npx tsx test/match.ts <Minuten> <ProfilBlau> <ProfilRot> <Seed>
import { Sim } from '../src/sim/sim';
const [M, a, b, seed] = [+(process.argv[2] ?? 30), process.argv[3] ?? 'normal', process.argv[4] ?? 'normal', +(process.argv[5] ?? 1)];
const s = new Sim(seed, [a, b] as any);
const t0 = Date.now();
while (s.winner < 0 && s.tick < M * 1200) s.step();
const terr = s.territoryCount();
const burned = s.stats.map((st) => st.burned.reduce((x, y) => x + y, 0));
console.log(JSON.stringify({ blue: a, red: b, seed, winner: s.winner, min: +(s.tick / 1200).toFixed(1), terr, tech: s.players.map((p) => p.tech), burned, sec: ((Date.now() - t0) / 1000) | 0 }));
