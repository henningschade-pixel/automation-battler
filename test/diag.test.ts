// vorübergehend: welche Änderung nimmt der KI die Missionen?
import { it } from 'vitest';
import { MISSION } from '../src/config';
import { KI } from '../src/sim/ki';
import { Sim } from '../src/sim/sim';

const k = KI.prototype as any, um = k.stelleUm, zu = k.zumZuband;
const VARIANTEN: Record<string, () => void> = {
  ohneZuband: () => { k.zumZuband = () => false; },
  ohneUmstellen: () => { k.stelleUm = () => {}; },
  umstellenNurMitExtraOderOhneAuftrag: () => { k.stelleUm = function (this: any, s: Sim) { if (!s.auftrag || this.extra) um.call(this, s); }; },
};
it.each(Object.keys(VARIANTEN))('%s', { timeout: 900000 }, async (name) => {
  k.stelleUm = um; k.zumZuband = zu;
  VARIANTEN[name]();
  for (const seed of [1, 2, 3]) {
    const s = new Sim(seed, { wechselnd: true }), kis = [new KI(0, 'normal'), new KI(1, 'oekonom')];
    let vorher = 0, geliefert = 0, extra = 0;
    while (s.tick < MISSION.erste + 3 * (MISSION.laufzeit + MISSION.pause) && s.sieger < 0) {
      for (const x of kis) x.schritt(s);
      s.schritt();
      const n = s.auftrag ? s.auftrag.stand.reduce((a, b) => a + b, 0) : 0;
      if (n > vorher) geliefert += n - vorher;
      vorher = n;
      if (s.tick % 200 === 0) { extra += kis.filter((x) => x.extra).length; await new Promise((r) => setTimeout(r, 1)); }
    }
    console.log('DIAG', name, seed, geliefert, extra, s.gewonnen.join());
  }
});
