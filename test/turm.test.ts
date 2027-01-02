import { afterEach, describe, expect, it } from 'vitest';
import { FRONTPOSTEN, GEBIET, KARTE, KARTE4, TURM } from '../src/config';
import { gebietSchritt, zoneVon } from '../src/sim/gebiet';
import { male, maengel, neueMasse, pruefeKarte, setzeTurm, spiegleNeu, standardVorlage } from '../src/sim/landkarte';
import { feld, H, setzeMasse, W } from '../src/sim/raster';
import { Sim } from '../src/sim/sim';

afterEach(() => setzeMasse());

const zone = ([x, y]: readonly [number, number]) => zoneVon(feld(x, y));
const gib = (s: Sim, z: number, team: number) => { s.gebiet.herr[z] = s.gebiet.anspruch[z] = team + 1; s.gebiet.wert[z] = GEBIET.max; };
/** Übungsposten von Seite 1 mit voller Wirkung, ohne dass ein Tick läuft */
const posten = (s: Sim, x: number, y: number) => { const b = s.setze('posten', 1, x, y, 0); b.schub = 1000; b.aufbau = FRONTPOSTEN.aufbau; return b; };

describe('Türme auf der Karte', () => {
  it.each([[2, KARTE.tuerme.length * 2], [4, KARTE4.tuerme.length * 4]])('liegen bei %i Spielern drehsymmetrisch, frei und außerhalb der Startgebiete', (n, anzahl) => {
    const s = new Sim(1, { teams: [0, 1, 2, 3].slice(0, n) });
    expect(s.tuerme.length).toBe(anzahl);
    for (const [x, y] of s.tuerme) {
      expect([x % GEBIET.zone, y % GEBIET.zone]).toEqual([0, 0]);
      expect(s.gebiet.herr[zone([x, y])]).toBe(0);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
        expect(s.vorkommen[feld(x + i, y + j)]).toBe(0);
        expect(s.loch[feld(x + i, y + j)]).toBe(1); // nicht bebaubar
      }
    }
    const [x, y] = s.tuerme[0];
    const gegen = n === 2 ? [W - 3 - x, H - 3 - y] : [W - 3 - y, x];
    expect(s.tuerme).toContainEqual(gegen);
  });

  it('niemand kann auf einen Turm bauen, auch nicht auf eigenem Gebiet', () => {
    const s = new Sim(1), [x, y] = s.tuerme[0];
    gib(s, zone([x, y]), 0);
    expect(s.darfSetzen('band', x + 1, y + 1, 0)).toBe(false);
  });

  it('wer die Zone hält, schwächt den gegnerischen Druck im Umkreis, sonst nirgends', () => {
    // wer nimmt die Zone ein? Seite 1 drückt etwas stärker als Seite 0, beide vom selben Fleck
    const lauf = (besitzer: number | null, abstand: number) => {
      const s = new Sim(1), [x, y] = s.tuerme[0];
      if (besitzer !== null) gib(s, zone([x, y]), besitzer), (s.staetten[0].herr = besitzer + 1);
      posten(s, x + abstand, y);
      const b = s.setze('posten', 0, x + abstand, y, 0);
      b.schub = 800; b.aufbau = FRONTPOSTEN.aufbau;
      gebietSchritt(s);
      return s.gebiet.anspruch[zoneVon(feld(x + abstand + 1, y + 1))] - 1;
    };
    const nah = 6, fern = TURM.radius + 12;
    expect(lauf(null, nah)).toBe(1);
    expect(lauf(0, nah)).toBe(0);
    expect(lauf(1, nah)).toBe(1); // der eigene Turm bremst nicht
    expect(lauf(0, fern)).toBe(1);
  });

  it('die Zone eines Turms fällt wie jede andere, der Turm selbst folgt erst mit der Übernahme (capture.test.ts)', () => {
    const s = new Sim(1), z = zone(s.tuerme[0]);
    gib(s, z, 0);
    s.staetten[0].herr = 1;
    s.gebiet.anspruch[z] = 2;
    gebietSchritt(s);
    expect([s.gebiet.herr[z], s.staetten[0].herr]).toEqual([2, 1]);
  });

  it('zwei Türme an derselben Stelle zählen nicht doppelt', () => {
    const k = standardVorlage();
    k.tuerme = [];
    setzeTurm(k, 90, 30);
    const eins = () => {
      const s = new Sim(1, { karte: k });
      for (const t of s.tuerme) gib(s, zone(t), 0);
      for (const q of s.staetten) q.herr = 1;
      posten(s, 99, 30);
      gebietSchritt(s);
      return s.gebiet.wert[zoneVon(feld(100, 31))];
    };
    const a = eins();
    setzeTurm(k, 90, 36);
    expect(eins()).toBe(a);
  });
});

describe('Türme im Map-Designer', () => {
  it('die Vorlage bringt die Türme der Standardkarte mit', () => {
    const k = standardVorlage();
    expect(new Sim(1, { karte: k }).tuerme).toEqual(new Sim(1).tuerme);
    expect(maengel(k)).toEqual([]);
  });

  it('setzen auf die Zone, mit Gegenstück; noch einmal nimmt sie weg; Malen darüber auch', () => {
    const k = standardVorlage();
    k.tuerme = [];
    setzeTurm(k, 41, 8);
    expect(k.tuerme).toEqual([[39, 6], [k.breite - 42, k.hoehe - 9]]);
    setzeTurm(k, 40, 7);
    expect(k.tuerme).toEqual([]);
    setzeTurm(k, 41, 8);
    male(k, 40, 7, '.', 1);
    expect(k.tuerme).toEqual([]);
  });

  it('nie auf einem Vortex, höchstens die erlaubte Zahl', () => {
    const k = standardVorlage();
    k.tuerme = [];
    setzeTurm(k, ...k.vortex[0]);
    expect(k.tuerme).toEqual([]);
    for (let i = 0; i < 20; i++) setzeTurm(k, 36 + 3 * i, 3);
    expect(k.tuerme!.length).toBe(8);
  });

  it('übersteht Prüfen, neue Größe und Symmetrie; alte Karten ohne Türme bleiben gültig', () => {
    const k = standardVorlage();
    expect(pruefeKarte(JSON.parse(JSON.stringify(k)))).toEqual(k);
    const { tuerme: _, ...alt } = k;
    expect(pruefeKarte(alt)!.tuerme).toEqual([]);
    expect(new Sim(1, { karte: pruefeKarte(alt)! }).tuerme).toEqual([]);
    expect(pruefeKarte({ ...k, tuerme: [[1, 1]] })).toBeNull();
    const n = neueMasse(k, 150, 90);
    for (const [x, y] of n.tuerme!) expect(x >= 0 && y >= 0 && x + 3 <= n.breite && y + 3 <= n.hoehe).toBe(true);
    spiegleNeu(n);
    expect(n.tuerme!.length % 2).toBe(0);
  });
});
