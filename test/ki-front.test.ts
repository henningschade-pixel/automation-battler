// KI an der Front, an gestellten Lagen: keine Partien, nur einzelne Regeln.
import { describe, expect, it } from 'vitest';
import { GEBIET, FRONTPOSTEN } from '../src/config';
import { postenEingaenge } from '../src/sim/anschluss';
import { KI } from '../src/sim/ki';
import { feld, W } from '../src/sim/raster';
import { Sim } from '../src/sim/sim';
import { baue, weg } from './hilfen';

/** eigenes Gebiet links von Spalte grenze, der Rest gehört niemandem */
function lage(grenze: number) {
  const s = new Sim(1, { ohneVorkommen: true });
  s.seiten[0].forschung.posten = 3;
  const zw = W / GEBIET.zone;
  s.gebiet.herr.forEach((_, z) => (s.gebiet.herr[z] = (z % zw) * GEBIET.zone < grenze ? 1 : 0));
  return s;
}
/** eine Linie, deren Ausgang bei (x, y) liegt */
const linie = (x: number, y: number) => ({ module: [{ x, y, plan: { ausgang: { x: 0, y: 0 }, teile: [] } }], abnehmer: [] as any[], leerSeit: 0 });
const posten = (s: Sim) => [...s.bauten.values()].filter((b) => b.art === 'posten');
/** Posten bei (x, y) samt Zuband vom Ausgang der Linie in seinen westlichen Eingang */
function versorgt(s: Sim, l: ReturnType<typeof linie>, x: number, y: number) {
  baue(s, 'posten', x, y, 0);
  const von = l.module[0];
  weg(s, [[von.x + 1, von.y], [x, y + 1]]);
  const befehle = [];
  for (let i = von.x + 1; i < x; i++) befehle.push({ t: 'place', p: 0, art: 'band', x: i, y: von.y, dir: 0 });
  const a = { art: 'posten', befehle, fehltSeit: 0, posten: { befehle: [{ t: 'place', p: 0, art: 'posten', x, y, dir: 0 }], fehltSeit: 0 } };
  l.abnehmer.push(a);
  return a;
}

describe('KI an der Front', () => {
  it('holt einen Frontposten ohne Ziel in Reichweite nach vorne, auch wenn noch Posten frei sind', () => {
    const s = lage(90), ki = new KI(0, 'normal') as any, l = linie(20, 40);
    versorgt(s, l, 31, 39);
    ki.linien = [l];
    ki.stelleUm(s);
    expect(posten(s).length).toBe(1);
    expect(posten(s)[0].x + 1).toBeGreaterThanOrEqual(90 - 2 * FRONTPOSTEN.halbwert);
    expect(l.abnehmer.length).toBe(1);
  });

  it('lässt einen Frontposten stehen, der an der Front steht', () => {
    const s = lage(45), ki = new KI(0, 'normal') as any, l = linie(30, 40);
    versorgt(s, l, 41, 39);
    ki.linien = [l];
    ki.ziel = () => [44, 40];
    ki.stelleUm(s);
    expect(posten(s)[0].x).toBe(41);
  });

  it('führt eine Linie ohne Abnehmer in das Zuband eines Postens, wenn kein Posten mehr frei ist', () => {
    const s = lage(90), ki = new KI(0, 'normal') as any;
    s.seiten[0].forschung.posten = 1;
    const erste = linie(20, 40), zweite = linie(20, 50);
    const a = versorgt(s, erste, 40, 39);
    ki.linien = [erste, zweite];
    ki.versuche = () => false; // kein Weg zum Vortex
    expect(ki.verteile(s, zweite, 1)).toBe(true);
    expect(zweite.abnehmer[0].muendet).toBe(a);
    expect(posten(s).length).toBe(1);
  });
});
