import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { GEBIET, TICKS_PRO_SEKUNDE } from '../src/config';
import { ZH, ZW } from '../src/sim/gebiet';

const bis = (s: Sim, tick: number) => { while (s.tick < tick && s.sieger < 0) s.schritt(); };
const MINUTE = 60 * TICKS_PRO_SEKUNDE;

describe('Siegbedingung', () => {
  it('ohne Angabe entscheidet nach 40 Minuten das Gebiet', () => {
    const s = new Sim(1);
    expect(s.sieg).toEqual({ art: 'zeit', wert: 40 });
  });

  it('Zeit: endet zur gewählten Minute', () => {
    const s = new Sim(1, { sieg: { art: 'zeit', wert: 1 } });
    bis(s, MINUTE + 100);
    expect([s.sieger, s.grund, s.tick]).toEqual([4, 'zeit', MINUTE]);
  });

  it('Zerstörung: kein Zeitlimit', { timeout: 30000 }, () => {
    const s = new Sim(1, { sieg: { art: 'zerstoerung', wert: 0 } });
    bis(s, 41 * MINUTE);
    expect([s.sieger, s.tick]).toEqual([-1, 41 * MINUTE]);
  });

  it('Gebiet: wer den Anteil erreicht, gewinnt', () => {
    const s = new Sim(1, { sieg: { art: 'gebiet', wert: 30 } });
    const noetig = Math.ceil((ZW * ZH * 30) / 100);
    let n = s.gebiet.anteile()[0];
    expect(n).toBeLessThan(noetig);
    for (let z = 0; z < ZW * ZH && n < noetig; z++)
      if (!s.gebiet.herr[z]) { s.gebiet.herr[z] = 1; s.gebiet.wert[z] = GEBIET.max; n++; }
    bis(s, GEBIET.alle);
    expect([s.sieger, s.grund]).toEqual([0, 'gebiet']);
  });

  it('nimmt keine unsinnigen Werte an', () => {
    expect(new Sim(1, { sieg: { art: 'quatsch', wert: -3 } as never }).sieg).toEqual({ art: 'zeit', wert: 40 });
    expect(new Sim(1, { sieg: { art: 'gebiet', wert: 500 } }).sieg.wert).toBe(100);
  });
});
