import { Sim } from '../src/sim/sim';
import { ITEM } from '../src/config';
const s = new Sim();
for (let i = 0; i < 30000; i++) s.step();
let own = 0, free = 0;
for (let i = 0; i < s.deposit.length; i++) if (s.deposit[i] === ITEM.crystal && s.owner[i] === 2) { own++; if (!s.bAt[i]) free++; }
console.log('crystal owned', own, 'free', free, 'kernBuilt', s.ai.kernBuilt, 'clusters', s.ai.clusters.length);
const ai: any = s.ai; ai.sim = s; ai.res.clear();
let spots = 0, routes = 0;
for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
  if (s.deposit[s.idx(x, y)] !== ITEM.crystal || !ai.free(x, y)) continue;
  const spot = ai.adjacentSpot('factory', x, y, true); if (!spot) continue; spots++;
  ai.reserve('miner', x, y); ai.reserve('factory', spot[0], spot[1]);
  for (const c of ai.clusters) { const src = ai.bAt(c); if (src && ai.route(src, { x: spot[0], y: spot[1], kind: 'factory' })) { routes++; break; } }
  ai.res.clear();
}
console.log('spots', spots, 'routes', routes, 'minutes', s.tick / 1200, 'kernMinute ok', ai.chains.length);
