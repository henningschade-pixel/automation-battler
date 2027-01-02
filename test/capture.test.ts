import { afterEach, describe, expect, it } from 'vitest';
import { FRONTPOSTEN, GEBIET, KARTE, KARTE4, TICKS_PRO_SEKUNDE, UEBERNAHME } from '../src/config';
import { gebietSchritt, zoneVon } from '../src/sim/gebiet';
import { KI } from '../src/sim/ki';
import { maengel, male, pruefeKarte, setzePunkt, setzeTurm, standardVorlage } from '../src/sim/landkarte';
import { feld, setzeMasse } from '../src/sim/raster';
import { Sim } from '../src/sim/sim';
import { STANDARDKARTEN } from '../src/sim/vorlagen';

afterEach(() => setzeMasse());

const capture = (wert = 0) => ({ sieg: { art: 'capture' as const, wert } });
const zone = (s: { x: number; y: number }) => zoneVon(feld(s.x, s.y));
const gib = (s: Sim, z: number, team: number) => { s.gebiet.herr[z] = s.gebiet.anspruch[z] = team + 1; s.gebiet.wert[z] = GEBIET.max; };
/** so viele Gebietsschritte, wie eine Übernahme dauert */
const SCHRITTE = UEBERNAHME.dauer / GEBIET.alle;
const rechne = (s: Sim, n: number) => { for (let i = 0; i < n; i++) gebietSchritt(s); };

describe('Übernahme fester Gebäude', () => {
  it.each(['turm', 'punkt'] as const)('%s: gehört erst nach der Übernahme-Zeit dem, dem das Gebiet gehört', (art) => {
    const s = new Sim(1, capture()), st = s.staetten.find((q) => q.art === art)!;
    expect([st.herr, st.anspruch, st.zeit]).toEqual([0, 0, 0]);
    gib(s, zone(st), 0);
    rechne(s, SCHRITTE - 1);
    expect([st.herr, st.anspruch]).toEqual([0, 1]);
    rechne(s, 1);
    expect([st.herr, st.anspruch, st.zeit]).toEqual([1, 0, 0]);
  });

  it('der Gegner erobert zurück, sobald er das Gebiet hat; holt man es vorher zurück, läuft der Fortschritt ab', () => {
    const s = new Sim(1, capture()), st = s.staetten.find((q) => q.art === 'punkt')!;
    gib(s, zone(st), 0);
    rechne(s, SCHRITTE);
    gib(s, zone(st), 1);
    rechne(s, SCHRITTE / 2);
    expect([st.herr, st.anspruch]).toEqual([1, 2]);
    gib(s, zone(st), 0);
    rechne(s, SCHRITTE / 2);
    expect([st.herr, st.anspruch, st.zeit]).toEqual([1, 0, 0]);
    gib(s, zone(st), 1);
    rechne(s, SCHRITTE);
    expect(st.herr).toBe(2);
  });

  it('ein Turm dämpft für seinen Besitzer, nicht für den, dem gerade die Zone gehört', () => {
    const lauf = (herr: number) => {
      const s = new Sim(1), st = s.staetten[0];
      st.herr = herr;
      gib(s, zone(st), 1); // Zone beim Angreifer
      const b = s.setze('posten', 1, st.x + 6, st.y, 0);
      b.schub = 1000; b.aufbau = FRONTPOSTEN.aufbau;
      const a = s.setze('posten', 0, st.x + 6, st.y, 0); // drückt etwas schwächer vom selben Fleck
      a.schub = 800; a.aufbau = FRONTPOSTEN.aufbau;
      gebietSchritt(s);
      return s.gebiet.anspruch[zoneVon(feld(st.x + 7, st.y + 1))] - 1;
    };
    expect([lauf(0), lauf(1)]).toEqual([1, 0]);
  });

  it('der Zustand geht in die Prüfsumme ein', () => {
    const a = new Sim(1, capture()), b = new Sim(1, capture());
    b.staetten[0].zeit = 5;
    expect(a.pruefsumme()).not.toBe(b.pruefsumme());
  });
});

describe('Modus Capture', () => {
  it('Siegpunkte gibt es nur in diesem Modus, auf der Standardkarte symmetrisch und unbebaubar', () => {
    expect(new Sim(1).punkte).toEqual([]);
    for (const n of [2, 4]) {
      const s = new Sim(1, { ...capture(), teams: [0, 1, 2, 3].slice(0, n) });
      expect(s.punkte.length).toBe(n === 2 ? KARTE.punkte.length * 2 : KARTE4.punkte.length * 4);
      for (const [x, y] of s.punkte) {
        expect(s.gebiet.herr[zoneVon(feld(x, y))]).toBe(0);
        for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) expect([s.vorkommen[feld(x + i, y + j)], s.loch[feld(x + i, y + j)]]).toEqual([0, 1]);
      }
      setzeMasse();
    }
  });

  it('ohne Angabe braucht es die Mehrheit, mehr als vorhanden geht nicht', () => {
    const n = KARTE.punkte.length * 2;
    expect(new Sim(1, capture()).sieg).toEqual({ art: 'capture', wert: n / 2 + 1 });
    expect(new Sim(1, capture(2)).sieg.wert).toBe(2);
    expect(new Sim(1, capture(99)).sieg.wert).toBe(n);
  });

  it('wer genug Punkte hält, gewinnt', () => {
    const s = new Sim(1, capture(2));
    const [a, b] = s.staetten.filter((q) => q.art === 'punkt');
    gib(s, zone(a), 0);
    rechne(s, SCHRITTE);
    expect(s.sieger).toBe(-1);
    gib(s, zone(b), 0);
    rechne(s, SCHRITTE);
    expect([s.sieger, s.grund]).toEqual([0, 'punkte']);
  });

  it('es gibt kein Zeitlimit', () => {
    const s = new Sim(1, capture());
    s.tick = 120 * 60 * TICKS_PRO_SEKUNDE;
    gebietSchritt(s);
    expect(s.sieger).toBe(-1);
  });

  it('die KI zieht zum nächsten fremden Punkt oder fehlenden Vorkommen', () => {
    const s = new Sim(1, capture()), ki = new KI(1) as any;
    const ziel = ki.ziel(s);
    const punkte = s.punkte.map(([x, y]) => [x + 1, y + 1]);
    const v = s.vortex(1), d = ([x, y]: number[]) => (x - v.x - 1) ** 2 + (y - v.y - 1) ** 2;
    expect(d(ziel)).toBeLessThanOrEqual(Math.min(...punkte.map(d)));
  });
});

describe('Karten für Capture', () => {
  const karten = STANDARDKARTEN.filter((k) => k.punkte!.length);

  it('es gibt mehrere für 1 gegen 1 und eine für 2 gegen 2', () => {
    expect(karten.filter((k) => k.vortex.length === 2).length).toBeGreaterThanOrEqual(3);
    expect(karten.filter((k) => k.vortex.length === 4).length).toBeGreaterThanOrEqual(1);
  });

  it.each(karten.map((k) => [k.name, k] as const))('%s: ungerade Zahl an Punkten, symmetrisch, frei und außerhalb der Startgebiete', (_, k) => {
    expect(maengel(k)).toEqual([]);
    expect(pruefeKarte(JSON.parse(JSON.stringify(k)))).toEqual(k);
    const teams = k.vortex.length === 2 ? [0, 1] : [0, 0, 1, 1];
    const s = new Sim(1, { ...capture(), karte: k, teams });
    expect(s.punkte.length).toBeGreaterThanOrEqual(5);
    expect(s.punkte.length % 2).toBe(1);
    for (const [x, y] of s.punkte) {
      expect(s.gebiet.herr[zoneVon(feld(x, y))]).toBe(0);
      expect(s.punkte).toContainEqual([k.breite - 3 - x, k.hoehe - 3 - y]);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
        expect(k.felder[(y + j) * k.breite + x + i]).toBe('.');
        for (const [a, b] of s.tuerme) expect([a, b]).not.toEqual([x, y]);
      }
    }
  });
});

describe('Siegpunkte im Map-Designer', () => {
  it('setzen mit Gegenstück, noch einmal nimmt sie weg, Turm und Malen verdrängen sie', () => {
    const k = standardVorlage();
    k.tuerme = [];
    setzePunkt(k, 41, 8);
    expect(k.punkte).toEqual([[39, 6], [k.breite - 42, k.hoehe - 9]]);
    setzePunkt(k, 40, 7);
    expect(k.punkte).toEqual([]);
    setzePunkt(k, 41, 8);
    setzeTurm(k, 41, 8);
    expect([k.punkte, k.tuerme!.length]).toEqual([[], 2]);
    setzePunkt(k, 41, 8);
    expect(k.tuerme).toEqual([]);
    male(k, 40, 7, '.', 1);
    expect(k.punkte).toEqual([]);
  });

  it('alte Karten ohne Punkte bleiben gültig, kaputte Punkte nicht', () => {
    const { punkte: _, ...alt } = standardVorlage();
    expect(pruefeKarte(alt)!.punkte).toEqual([]);
    expect(pruefeKarte({ ...alt, punkte: [[1, 1]] })).toBeNull();
  });
});
