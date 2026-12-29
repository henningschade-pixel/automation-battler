// vorübergehend: welche Änderung nimmt der KI die Missionen?
import { it } from 'vitest';
import { MISSION } from '../src/config';
import { KI } from '../src/sim/ki';
import { Sim } from '../src/sim/sim';

const k = KI.prototype as any, um = k.stelleUm, frei = k.macheFrei;
/** vor dem Platzschaffen für die Mission weichen erst die Wege zu den Posten */
const postenWeichen = function (this: any, s: Sim, nr: number) {
  if (this.geraeumt === nr) return false;
  for (const l of this.linien) for (const a of [...l.abnehmer]) if (a.art === 'posten') this.entferne(s, l, a);
  this.gesperrt.set('um', s.tick + 60 * 20);
  frei.call(this, s, nr);
  this.geraeumt = nr;
  return true;
};
/** nur Posten ohne Ziel umsetzen */
const nurMuessig = function (this: any, s: Sim) {
  const alt = this.linien;
  this.linien = alt.map((l: any) => ({ ...l, module: l.module, abnehmer: l.abnehmer }));
  const hat = this.hatZiel;
  const plaetze = alt.flatMap((l: any) => l.abnehmer).filter((a: any) => a.posten).map((a: any) => a.posten.befehle[0]);
  this.linien = alt;
  if (plaetze.some((c: any) => !hat.call(this, s, c.x, c.y))) um.call(this, s);
};
const VARIANTEN: Record<string, () => void> = {
  nurMuessig: () => { k.stelleUm = nurMuessig; },
  postenWeichen: () => { k.macheFrei = postenWeichen; },
  beides: () => { k.stelleUm = nurMuessig; k.macheFrei = postenWeichen; },
};
it.each(Object.keys(VARIANTEN))('%s', { timeout: 900000 }, async (name) => {
  k.stelleUm = um; k.macheFrei = frei;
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
