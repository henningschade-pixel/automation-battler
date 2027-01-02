// KI an der Front, an gestellten Lagen: keine Partien, nur einzelne Regeln.
import { describe, expect, it } from 'vitest';
import { GEBIET, FRONTPOSTEN } from '../src/config';
import { postenEingaenge } from '../src/sim/anschluss';
import { KI } from '../src/sim/ki';
import { feld, nachbar, W } from '../src/sim/raster';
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

/** folgt dem Weg Befehl für Befehl: jedes Stück liefert ins nächste, das letzte in den Posten */
function fuehrtZumPosten(s: Sim, a: { befehle: any[] }) {
  a.befehle.forEach((c, i) => {
    expect(s.bei(c.x ?? c.x0, c.y ?? c.y0)).toBeTruthy();
    const f = nachbar(c.t === 'place' ? feld(c.x, c.y) : feld(c.x1, c.y1), c.t === 'place' ? s.bei(c.x, c.y)!.dir : c.dir);
    const n = a.befehle[i + 1];
    if (n) expect(f).toBe(feld(n.x ?? n.x0, n.y ?? n.y0));
    else expect(postenEingaenge(posten(s)[0].x, posten(s)[0].y, posten(s)[0].dir).map((e) => e.f)).toContain(f);
  });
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

  it('setzt Frontposten mindestens 21 Felder auseinander, außer dem, der gerade umzieht', () => {
    const s = lage(90), ki = new KI(0, 'normal') as any;
    baue(s, 'posten', 41, 39, 0);
    ki.ziel = () => [44, 40];
    const abstand2 = ([x, y]: number[]) => (x - 41) ** 2 + (y - 39) ** 2;
    const frei: [number, number][] = ki.postenPlaetze(s);
    expect(frei.length).toBeGreaterThan(0);
    expect(Math.min(...frei.map(abstand2))).toBeGreaterThanOrEqual(21 * 21);
    expect(Math.min(...ki.postenPlaetze(s, [41, 39]).map(abstand2))).toBeLessThan(21 * 21);
  });

  it('lässt einen Frontposten stehen, der an der Front steht', () => {
    const s = lage(45), ki = new KI(0, 'normal') as any, l = linie(30, 40);
    versorgt(s, l, 41, 39);
    ki.linien = [l];
    ki.ziel = () => [44, 40];
    ki.stelleUm(s);
    expect(posten(s)[0].x).toBe(41);
  });

  it('versetzt nur den Posten und verlängert das Band ab seinem Ende, die Waren bleiben liegen', () => {
    const s = lage(90), ki = new KI(0, 'normal') as any, l = linie(20, 40);
    const a = versorgt(s, l, 31, 39);
    const alt = a.befehle.map((c: any) => s.bei(c.x, c.y)!);
    alt[3].ware = 7;
    ki.linien = [l];
    ki.stelleUm(s);
    expect(posten(s)[0].x).toBeGreaterThan(31);
    expect(alt.map((b) => s.bauten.get(b.id))).toEqual(alt);
    expect(alt[3].ware).toBe(7);
    expect(l.abnehmer[0]).toBe(a);
    fuehrtZumPosten(s, a);
  });

  it('kappt nur das Ende des Bands, wenn es dort nicht weitergeht', () => {
    const s = lage(90), ki = new KI(0, 'normal') as any, l = linie(20, 40);
    const a = versorgt(s, l, 31, 39);
    const vorne = a.befehle.slice(0, 7).map((c: any) => s.bei(c.x, c.y)!);
    // hinter dem Bandende liegt eine Tasche ohne Ausgang
    for (let x = 29; x <= 33; x++) for (const y of x < 31 ? [39, 41] : [38, 42]) s.loch[feld(x, y)] = 1;
    for (let y = 39; y <= 41; y++) s.loch[feld(34, y)] = 1;
    ki.linien = [l];
    ki.stelleUm(s);
    expect(posten(s)[0].x).toBeGreaterThan(32);
    expect(vorne.map((b) => s.bauten.get(b.id))).toEqual(vorne);
    fuehrtZumPosten(s, a);
  });

  it('lässt beim Versetzen stehen, was seitlich in das Band mündet', () => {
    const s = lage(90), ki = new KI(0, 'normal') as any, erste = linie(20, 40), zweite = linie(24, 44);
    const a = versorgt(s, erste, 31, 39);
    weg(s, [[24, 43], [24, 40]]);
    const zulauf = { art: 'posten', muendet: a, fehltSeit: 0, befehle: [43, 42, 41].map((y) => ({ t: 'place', p: 0, art: 'band', x: 24, y, dir: 3 })) };
    zweite.abnehmer.push(zulauf);
    ki.linien = [erste, zweite];
    ki.stelleUm(s);
    expect(posten(s)[0].x).toBeGreaterThan(31);
    expect(zweite.abnehmer).toEqual([zulauf]);
    expect(s.bei(24, 41)?.art).toBe('band');
  });

  it('baut nach Verlust des Postens nur einen neuen ans Band', () => {
    const s = lage(90), ki = new KI(0, 'normal') as any, l = linie(20, 40);
    const a = versorgt(s, l, 31, 39);
    const alt = a.befehle.map((c: any) => s.bei(c.x, c.y)!);
    s.entferne(posten(s)[0]);
    expect(ki.flicke(s, l, a)).toBe(true);
    expect(posten(s).length).toBe(1);
    expect(alt.map((b) => s.bauten.get(b.id))).toEqual(alt);
    fuehrtZumPosten(s, a);
  });

  it('baut um ein verlorenes Stück Band nur herum', () => {
    const s = lage(90), ki = new KI(0, 'normal') as any, l = linie(20, 40);
    const a = versorgt(s, l, 31, 39);
    const alt = a.befehle.map((c: any) => s.bei(c.x, c.y)!);
    const p = posten(s)[0];
    s.entferne(alt[5]);
    s.loch[feld(26, 40)] = 1;
    expect(ki.flicke(s, l, a)).toBe(true);
    expect(posten(s)[0]).toBe(p);
    const bleibt = [...alt.slice(0, 4), ...alt.slice(8)];
    expect(bleibt.map((b) => s.bauten.get(b.id))).toEqual(bleibt);
    fuehrtZumPosten(s, a);
  });

  it('hängt die Wege an eine neue Ausgabe um, ohne sie abzureißen', () => {
    const s = lage(90), ki = new KI(0, 'normal') as any, l = linie(20, 40);
    const a = versorgt(s, l, 41, 39);
    const alt = a.befehle.map((c: any) => s.bei(c.x, c.y)!);
    ki.umhaengen(s, l, linie(23, 43).module[0]);
    expect(l.abnehmer).toEqual([a]);
    const bleibt = alt.slice(6);
    expect(bleibt.map((b) => s.bauten.get(b.id))).toEqual(bleibt);
    expect(s.bei(21, 40)).toBeFalsy();
    fuehrtZumPosten(s, a);
  });

  /** ein Weg entlang dieser Punkte in den westlichen Eingang eines Postens */
  function gelegt(s: Sim, punkte: [number, number][]) {
    weg(s, punkte);
    const [px, py] = punkte[punkte.length - 1];
    baue(s, 'posten', px, py - 1, 0);
    const befehle = [];
    for (let k = 0; k + 1 < punkte.length; k++) {
      let [x, y] = punkte[k];
      while (x !== punkte[k + 1][0] || y !== punkte[k + 1][1]) {
        befehle.push({ t: 'place', p: 0, art: 'band', x, y, dir: s.bei(x, y)!.dir });
        x += Math.sign(punkte[k + 1][0] - x);
        y += Math.sign(punkte[k + 1][1] - y);
      }
    }
    return { art: 'posten', befehle, fehltSeit: 0, posten: { befehle: [{ t: 'place', p: 0, art: 'posten', x: px, y: py - 1, dir: 0 }], fehltSeit: 0 } };
  }

  it('schneidet eine Schleife aus einem Weg und lässt den Rest samt Ware liegen', () => {
    const s = lage(90), ki = new KI(0, 'normal') as any, l = linie(20, 40);
    const a = gelegt(s, [[21, 40], [30, 40], [30, 30], [33, 30], [33, 40], [41, 40]]);
    l.abnehmer.push(a);
    ki.linien = [l];
    const bleibt = [...a.befehle.slice(0, 8), ...a.befehle.slice(-6)].map((c: any) => s.bei(c.x, c.y)!);
    bleibt[0].ware = 7;
    ki.glaette(s, l, a);
    expect(a.befehle.length).toBe(20);
    expect(bleibt.map((b) => s.bauten.get(b.id))).toEqual(bleibt);
    expect(bleibt[0].ware).toBe(7);
    expect(s.bei(30, 30)).toBeFalsy();
    fuehrtZumPosten(s, a);
  });

  it('schneidet auch den Rückweg eines Hakens ab', () => {
    const s = lage(90), ki = new KI(0, 'normal') as any, l = linie(20, 40);
    // erst weit nach Osten, dann zurück zu einem Posten im Norden
    const a = gelegt(s, [[21, 40], [44, 40], [44, 37], [27, 37], [27, 30], [30, 30]]);
    l.abnehmer.push(a);
    ki.linien = [l];
    const vorher = a.befehle.length;
    ki.glaette(s, l, a);
    expect(a.befehle.length).toBeLessThan(vorher - 25);
    expect(s.bei(44, 40)).toBeFalsy();
    fuehrtZumPosten(s, a);
  });

  it('lässt einen Weg um ein Hindernis, wie er ist', () => {
    const s = lage(90), ki = new KI(0, 'normal') as any, l = linie(20, 40);
    for (let y = 30; y <= 60; y++) for (let x = 29; x <= 32; x++) s.loch[feld(x, y)] = 1;
    for (let x = 1; x <= 19; x++) s.loch[feld(x, 29)] = 1;
    for (let x = 22; x <= 28; x++) s.loch[feld(x, 29)] = 1;
    const a = gelegt(s, [[21, 40], [21, 28], [41, 28], [41, 40], [44, 40]]);
    l.abnehmer.push(a);
    ki.linien = [l];
    const vorher = a.befehle.slice();
    ki.glaette(s, l, a);
    expect(a.befehle).toEqual(vorher);
  });

  it('räumt eine fertige Fabrik nicht ab, nur weil nichts zu tun ist', () => {
    const s = lage(90), ki = new KI(0, 'normal') as any, l = linie(20, 40);
    versorgt(s, l, 41, 39);
    ki.linien = [l];
    ki.hoechsteStufe = () => 1;
    ki.raeumeAuf(s);
    expect(l.abnehmer.length).toBe(1);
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
