// Mehrere Spieler und Teams: Karte, Gebiet, Ausscheiden, Sieg.
import './klein';
import { describe, expect, it } from 'vitest';
import { GEBIET, TICKS_PRO_SEKUNDE } from '../src/config';
import { ZW } from '../src/sim/gebiet';
import { Gast, Gastgeber } from '../src/net/gleichlauf';
import { Aufstellung, aufstellung, beitreten, besetze, neueLobby, platzVon, setzeGastgeber, verlasse } from '../src/net/lobby';
import { KI } from '../src/sim/ki';
import { H, W } from '../src/sim/raster';
import { Sim, UNENTSCHIEDEN } from '../src/sim/sim';

const MINUTE = 60 * TICKS_PRO_SEKUNDE;
const neu = (teams: number[]) => new Sim(1, { teams, sieg: { art: 'zerstoerung', wert: 0 } });
const lauf = (s: Sim, ticks: number) => { for (let i = 0; i < ticks && s.sieger < 0; i++) s.schritt(); };
/** die Zone des Vortex von p dem Team zuschlagen */
function erobere(s: Sim, p: number, team: number) {
  const v = s.vortex(p), z = Math.floor(v.y / GEBIET.zone) * ZW + Math.floor(v.x / GEBIET.zone);
  s.gebiet.herr[z] = s.gebiet.anspruch[z] = team + 1;
  s.gebiet.wert[z] = GEBIET.max;
}

describe('vier Spieler', () => {
  it('spielen auf einer um 90° gedrehten Karte mit gleich großen Startgebieten', () => {
    const s = neu([0, 1, 2, 3]);
    expect([W, H]).toEqual([96, 96]);
    const a = s.gebiet.anteile();
    expect(new Set(a).size).toBe(1);
    expect(a[0]).toBeGreaterThan(20);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const f = y * W + x, g = x * W + (W - 1 - y);
        expect([s.vorkommen[g], s.loch[g]]).toEqual([s.vorkommen[f], s.loch[f]]);
      }
    for (const p of [0, 1, 2, 3]) expect(s.front(p)).toBe(p);
  });

  it('jeder gegen jeden: wer den Vortex verliert, scheidet aus, der letzte gewinnt', () => {
    const s = neu([0, 1, 2, 3]);
    const band = s.setze('band', 1, s.vortex(1).x - 2, s.vortex(1).y, 0);
    erobere(s, 1, 0);
    lauf(s, GEBIET.alle);
    expect(s.lebt).toEqual([true, false, true, true]);
    expect(s.bauten.has(band.id)).toBe(false);
    expect(s.gebiet.anteile()[1]).toBe(0);
    expect(s.sieger).toBe(-1);
    s.anwenden({ t: 'place', p: 1, art: 'band', x: 80, y: 10, dir: 0 });
    expect(s.bei(80, 10)).toBeUndefined();
    erobere(s, 2, 3);
    erobere(s, 3, 0);
    lauf(s, GEBIET.alle);
    expect([s.sieger, s.grund]).toEqual([0, 'vortex']);
  });

  it('zwei gegen zwei: Verbündete dürfen beieinander bauen, das Team gewinnt gemeinsam', () => {
    const s = neu([0, 1, 1, 0]);
    const v = s.vortex(3);
    expect(s.eigen(0, v.felder[0])).toBe(true);
    expect(s.eigen(1, v.felder[0])).toBe(false);
    erobere(s, 0, 1);
    lauf(s, GEBIET.alle);
    expect([s.lebt[0], s.sieger]).toEqual([false, -1]);
    expect(s.gebiet.anteile()[0]).toBeGreaterThan(0); // der Mitspieler hält es weiter
    erobere(s, 3, 1);
    lauf(s, GEBIET.alle);
    expect(s.sieger).toBe(1);
  });

  it('Zeit: bei Gleichstand unentschieden', () => {
    const s = new Sim(1, { teams: [0, 1, 2], sieg: { art: 'zeit', wert: 1 } });
    lauf(s, MINUTE);
    expect([s.sieger, s.grund]).toEqual([UNENTSCHIEDEN, 'zeit']);
  });

  it('die KI baut auf jedem Platz und läuft zweimal gleich', { timeout: 300000 }, () => {
    const partie = () => {
      const s = new Sim(5, { teams: [0, 1, 0, 1], wechselnd: true });
      const kis = [0, 1, 2, 3].map((p) => new KI(p, 'normal'));
      for (let t = 0; t < 12 * MINUTE; t++) {
        for (const k of kis) k.schritt(s);
        s.schritt();
      }
      return s;
    };
    const a = partie();
    for (const seite of a.seiten) expect(seite.geliefert[0]).toBeGreaterThan(20);
    expect(a.seiten.every((x) => x.forschung.stufe >= 1)).toBe(true);
    expect(partie().pruefsumme()).toBe(a.pruefsumme());
  });
});

describe('Lobby', () => {
  const lobby = (n: number) => {
    const l = neueLobby('Anna', 'a');
    for (let i = 1; i < 4; i++) besetze(l, i, i < n ? 'offen' : 'zu');
    ['b', 'c', 'd'].slice(0, n - 1).forEach((k) => beitreten(l, k, k.toUpperCase()));
    return l;
  };

  it('vergibt freie Plätze, erkennt Wiederkehrer und lehnt bei voll ab', () => {
    const l = lobby(2);
    expect(platzVon(l, 'b')).toBe(1);
    expect(beitreten(l, 'b', 'Ben')).toBe(1);
    expect(beitreten(l, 'x', 'X')).toBe(-1);
    verlasse(l, 'b');
    expect(beitreten(l, 'x', '<img src=x>')).toBe(1);
    expect(l.plaetze[1].name).toBe('img src=x');
  });

  it('jeder gegen jeden: jeder sein eigenes Team', () => {
    const a = aufstellung(lobby(3)) as Aufstellung;
    expect(a.teams).toEqual([0, 1, 2]);
    expect(a.kennungen).toEqual([['a'], ['b'], ['c']]);
  });

  it('Teams mit eigenen Fabriken: Kollegen sitzen nebeneinander', () => {
    const l = lobby(4);
    l.modus = 'teams'; // Plätze 0 und 2 sind Team A, 1 und 3 Team B
    const a = aufstellung(l) as Aufstellung;
    expect(a.teams).toEqual([0, 0, 1, 1]);
    expect(a.kennungen).toEqual([['a'], ['c'], ['b'], ['d']]);
  });

  it('gemeinsame Fabrik: zwei Fabriken, mehrere Menschen an einer; KI nur ohne Menschen', () => {
    const l = lobby(3);
    l.modus = 'gemeinsam';
    besetze(l, 3, 'ki', 'aggressiv'); // Team B, dort sitzt schon b
    const a = aufstellung(l) as Aufstellung;
    expect([a.teams, a.kennungen, a.ki]).toEqual([[0, 1], [['a', 'c'], ['b']], [null, null]]);
    expect(a.namen[0]).toBe('Anna & C');
    verlasse(l, 'b');
    besetze(l, 1, 'zu');
    expect((aufstellung(l) as Aufstellung).ki).toEqual([null, 'aggressiv']);
  });

  it('der Gastgeber kann zuschauen: sein Platz geht an eine KI, KI gegen KI', () => {
    const l = neueLobby('Anna', 'a');
    setzeGastgeber(l, 'ki', 'oekonom', 'Anna', 'a');
    besetze(l, 1, 'ki');
    const a = aufstellung(l) as Aufstellung;
    expect([a.ki, a.kennungen]).toEqual([['oekonom', 'normal'], [[], []]]);
    expect(platzVon(l, 'a')).toBe(-1);
    setzeGastgeber(l, 'mensch', 'normal', 'Anna', 'a');
    expect(platzVon(l, 'a')).toBe(0);
    setzeGastgeber(l, 'offen', 'normal', 'Anna', 'a'); // der eigene Platz steht nie offen
    expect(l.plaetze[0].art).toBe('mensch');
  });

  it('sagt, warum es noch nicht losgeht', () => {
    expect(aufstellung(neueLobby('A', 'a'))).toContain('mindestens zwei');
    const l = lobby(2);
    l.modus = 'teams';
    l.plaetze[1].team = 0;
    expect(aufstellung(l)).toContain('Beide Teams');
  });
});

describe('Gleichlauf zu mehreren', () => {
  it('Gastgeber und Gast rechnen KI-Plätze und eine Übernahme gleich, auch nach dem Fortsetzen', { timeout: 300000 }, () => {
    const wer: Aufstellung = { teams: [0, 1, 0, 1], ki: [null, 'normal', 'aggressiv', null], namen: ['a', 'b', 'c', 'd'], kennungen: [['a'], [], [], ['d']] };
    const h = new Gastgeber(9, [], 0, undefined, undefined, undefined, wer), g = new Gast(9, [], 0, undefined, undefined, wer);
    for (let t = 0; t < 6 * MINUTE; t++) {
      if (t === 100) h.befehl({ t: 'research', was: 'posten' }, 3);
      if (t === MINUTE) h.uebernahme(3);
      h.schritt();
      if (t % 5 === 4) g.nimm(h.rahmen(1));
      while (g.kann()) g.schritt();
    }
    g.nimm(h.rahmen(1));
    while (g.kann()) g.schritt();
    expect(g.abweichung).toBe(-1);
    expect(g.sim.pruefsumme()).toBe(h.sim.pruefsumme());
    expect(g.sim.seiten[3].geliefert[0]).toBeGreaterThan(0);
    const neu = new Gastgeber(9, JSON.parse(JSON.stringify(h.log)), h.sim.tick, undefined, undefined, undefined, wer);
    expect(neu.sim.pruefsumme()).toBe(h.sim.pruefsumme());
  });
});

describe('Sperren an der gemeinsamen Fabrik', () => {
  const s = () => new Sim(1, { ohneVorkommen: true });
  const sperre = (s: Sim, wer: number, an: boolean) => s.anwenden({ t: 'sperre', p: 0, wer, x0: 14, y0: 24, x1: 17, y1: 27, an });
  const setze = (s: Sim, wer: number, x: number, dir = 0) => s.anwenden({ t: 'place', p: 0, wer, art: 'band', x, y: 25, dir });

  it('der Partner kann dort weder bauen noch umdrehen noch abreißen', () => {
    const a = s();
    setze(a, 1, 14);
    sperre(a, 0, true);
    setze(a, 1, 15);
    setze(a, 1, 14, 2);
    a.anwenden({ t: 'remove', p: 0, wer: 1, x: 14, y: 25 });
    a.anwenden({ t: 'dig', p: 0, wer: 1, x0: 13, y0: 25, x1: 15, y1: 25, dir: 0 });
    expect([a.bei(14, 25)?.dir, a.bei(15, 25), a.bei(13, 25)]).toEqual([0, undefined, undefined]);
    setze(a, 0, 15);
    expect(a.bei(15, 25)).toBeDefined();
  });

  it('nur wer gesperrt hat, hebt die Sperre wieder auf', () => {
    const a = s();
    sperre(a, 0, true);
    sperre(a, 1, false);
    sperre(a, 1, true);
    setze(a, 1, 15);
    expect(a.bei(15, 25)).toBeUndefined();
    sperre(a, 0, false);
    setze(a, 1, 15);
    expect(a.bei(15, 25)).toBeDefined();
  });

  it('der Gastgeber bestimmt, wer sperrt, und gibt die Sperren eines Weggegangenen frei', () => {
    const h = new Gastgeber(1);
    h.befehl({ t: 'sperre', wer: 7, p: 3, x0: 10, y0: 24, x1: 12, y1: 26, an: true }, 0, 1);
    h.schritt();
    expect(h.sim.gesperrtFuer(24 * W + 10, 0, 0)).toBe(true);
    h.gibFrei(0, 1);
    h.schritt();
    expect(h.sim.gesperrtFuer(24 * W + 10, 0, 0)).toBe(false);
  });
});
