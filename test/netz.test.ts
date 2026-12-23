// Etappe 6: zwei Rechner bleiben gleich, auch bei verlorenen Nachrichten, und eine Partie geht nach Neuladen weiter.
import './klein';
import { describe, expect, it } from 'vitest';
import { TICKS_PRO_SEKUNDE } from '../src/config';
import { Gast, Gastgeber, pruefeBefehl } from '../src/net/gleichlauf';
import { warumNicht } from '../src/net/mp';
import type { Befehl } from '../src/sim/sim';

const MINUTE = 60 * TICKS_PRO_SEKUNDE;

/** Partie mit Skript-Befehlen auf beiden Seiten; verliere(i): die i-te Nachricht an den Gast geht verloren */
function partie(ticks: number, verliere: (i: number) => boolean = () => false, h = new Gastgeber(3), g = new Gast(3)) {
  let nachrichten = 0, lücken = 0;
  const vomGast: Befehl[] = [];
  const zug = (p: number, x: number, y: number) => ({ t: 'place', p, art: 'band', x, y, dir: (x + y) % 4 }) as Befehl;
  for (let i = 0; i < ticks; i++) {
    if (i % 40 === 0) {
      const n = i / 40;
      h.befehl({ t: 'place', p: 0, art: n % 7 ? 'band' : 'posten', x: 4 + (n % 17), y: 20 + (n % 19), dir: n % 4 }, 0);
      vomGast.push(zug(0, 80 + (n % 11), 25 + (n % 13))); // falsche Seite angegeben: zählt trotzdem für den Gast
    }
    if (i % 97 === 0) h.befehl({ t: 'remove', p: 0, x: 4 + (i % 17), y: 20 + (i % 19) }, 0);
    for (const c of vomGast.splice(0)) h.befehl(c, 1);
    h.schritt();
    if (i % 5 === 4) {
      const r = h.rahmen(1);
      if (!verliere(nachrichten++)) {
        if (!g.nimm(r)) {
          lücken++;
          g.nimm(h.ab(g.upTo, 1));
        }
      }
    }
    while (g.kann()) g.schritt();
  }
  g.nimm(h.ab(g.upTo, 1));
  while (g.kann()) g.schritt();
  return { h, g, lücken };
}

describe('Gleichlauf', () => {
  it('zwei Rechner stehen nach 15 Minuten gleich da', { timeout: 120000 }, () => {
    const { h, g } = partie(15 * MINUTE);
    expect(g.sim.tick).toBe(h.sim.tick);
    expect(g.sim.pruefsumme()).toBe(h.sim.pruefsumme());
    expect(g.abweichung).toBe(-1);
    expect([...g.sim.bauten.values()].some((b) => b.p === 1 && b.art === 'band')).toBe(true);
  });

  it('holt verlorene Nachrichten nach', () => {
    const { h, g, lücken } = partie(3 * MINUTE, (i) => i % 9 === 3 || (i > 200 && i < 260));
    expect(lücken).toBeGreaterThan(0);
    expect(g.sim.pruefsumme()).toBe(h.sim.pruefsumme());
    expect(g.abweichung).toBe(-1);
  });

  it('setzt eine unterbrochene Partie aus den gespeicherten Befehlen fort', () => {
    const erst = partie(3 * MINUTE);
    const gespeichert = JSON.parse(JSON.stringify({ log: erst.h.log, upTo: erst.h.sim.tick }));
    const h = new Gastgeber(3, gespeichert.log, gespeichert.upTo);
    expect(h.sim.pruefsumme()).toBe(erst.h.sim.pruefsumme());
    const g = new Gast(3, h.log, h.sim.tick);
    while (g.kann()) g.schritt();
    const weiter = partie(MINUTE, undefined, h, g);
    expect(g.sim.pruefsumme()).toBe(weiter.h.sim.pruefsumme());
  });

  it('bemerkt eine Abweichung', () => {
    const h = new Gastgeber(3), g = new Gast(3);
    g.sim.seiten[0].punkte = 5; // Gast rechnet falsch
    for (let i = 0; i < 200; i++) h.schritt();
    g.nimm(h.rahmen(1));
    while (g.kann()) g.schritt();
    expect(g.abweichung).toBe(100);
  });

  it('lässt nur wohlgeformte Befehle herein', () => {
    expect(pruefeBefehl({ t: 'place', p: 0, art: 'band', x: 1, y: 2, dir: 0 })).toBe(true);
    for (const c of [null, {}, { t: 'place', art: 'palast', x: 1, y: 2, dir: 0 }, { t: 'place', art: 'vortex', x: 1, y: 2, dir: 0 }, { t: 'place', art: 'band', x: 1.5, y: 2, dir: 0 }, { t: 'research', was: 'alles' }, { t: 'dig', x0: 1, y0: 1, x1: 'a', y1: 2, dir: 0 }, { t: 'neu' }])
      expect(pruefeBefehl(c), JSON.stringify(c)).toBe(false);
  });
});

describe('Fehlermeldung beim Mitspielen', () => {
  it('unterscheidet fehlenden Server, fehlenden Raum und fehlende Direktverbindung', () => {
    expect(warumNicht({})).toContain('Vermittlungsserver');
    expect(warumNicht({ srv: 'x', err: 'peer-unavailable' })).toContain('kein Raum offen');
    expect(warumNicht({ srv: 'x', ice: 'failed' })).toContain('direkte Verbindung');
    expect(warumNicht({ srv: 'x' })).toContain('antwortet nicht');
    expect(warumNicht({ srv: 'x', antwort: true })).toContain('direkte Verbindung');
  });
});
