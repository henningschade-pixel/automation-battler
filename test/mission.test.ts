import { describe, expect, it } from 'vitest';
import { AB_STUFE, BAND_TICKS, FARBE, MISSION, STUFEN, TICKS_PRO_SEKUNDE } from '../src/config';
import { rezeptPlan, rezeptWare } from '../src/sim/bauplan';
import { REZEPTE } from '../src/sim/rezepte';
import { rezepte } from './rezeptsuche';
import { DX, DY } from '../src/sim/raster';
import { canon, code } from '../src/sim/formen';
import { KI } from '../src/sim/ki';
import { zieheMissionen } from '../src/sim/mission';
import { stufenWaren, zieheSatz } from '../src/sim/satz';
import { Sim } from '../src/sim/sim';
import { baue, lauf, leer, liefere, quelle } from './hilfen';

/** alle Spieler haben die genannte Stufe erforscht; Missionen brauchen mindestens den Stapler (Stufe 3) */
const mitMission = (teams?: number[], stufe = 3) => {
  const s = new Sim(1, { ohneVorkommen: true, frei: true, missionen: true, teams });
  for (const seite of s.seiten) seite.forschung.stufe = stufe - 1;
  return s;
};
const bis = (s: Sim, tick: number) => { while (s.tick < tick) s.schritt(); };

describe('Missionen', () => {
  const [NAH, GELB] = [FARBE.rot, FARBE.gelb];

  it('die Rezepttabelle enthält genau die Formen, die 4 Schritte brauchen und nicht weniger', { timeout: 60000 }, () => {
    const soll = rezepte(4);
    for (const stufe of [3, 4, 5] as const) expect(REZEPTE[stufe].split(' ')).toEqual(soll[stufe]);
    expect([3, 4, 5].map((k) => soll[k as 3].length)).toEqual([514, 567, 84]);
    const alle = Object.values(REZEPTE).join(' ').split(' ').map((r) => canon(rezeptWare(r, NAH, GELB)));
    expect(new Set(alle).size).toBe(alle.length);
  });

  /** baut den Grundriss eines Rezepts mit einem Extraktor vor jedem Eingang und gibt zurück, was herauskommt */
  function liefert(rezept: string) {
    const s = leer(), p = rezeptPlan(rezept, NAH, GELB), ax = 30, ay = 20;
    for (const q of p.teile) s.anwenden({ t: 'place', p: 0, art: q.art, x: ax + q.x, y: ay + q.y, dir: q.dir });
    for (const e of p.eingaenge) quelle(s, e.ware!, ax + e.x - DX[0], ay + e.y - DY[0]);
    const ende = baue(s, 'band', ax + p.ausgang.x + 1, ay + p.ausgang.y);
    lauf(s, 1500);
    return ende.ware;
  }

  it('der Grundriss der KI liefert für die Rezepte die berechnete Form', { timeout: 120000 }, () => {
    // jedes siebte: die ganze Tabelle dauert für jeden Lauf zu lange
    for (const [stufe, liste] of Object.entries(REZEPTE))
      liste.split(' ').filter((_, i) => i % 7 === 0).forEach((r) => {
        expect(code(liefert(r)), `${stufe}: ${r}`).toBe(code(rezeptWare(r, NAH, GELB)));
        for (const t of rezeptPlan(r, NAH, GELB).teile) expect(AB_STUFE[t.art] ?? 1, r).toBeLessThanOrEqual(+stufe);
      });
  });

  it('jede Partie zieht je Stufe fünf verschiedene Formen außerhalb der Stufenfolge', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const satz = zieheSatz(seed), stufen = stufenWaren(satz).map(canon);
      zieheMissionen(seed, satz).forEach((liste, i) => {
        expect(liste.length, `Start ${seed}, Stufe ${i + 1}`).toBe(i < 2 ? 0 : MISSION.anzahl);
        expect(new Set(liste.map((m) => canon(m.ware))).size).toBe(liste.length);
        for (const m of liste) {
          expect(stufen).not.toContain(canon(m.ware));
          expect(code(rezeptWare(m.rezept, satz.farben[0], satz.farben[2]))).toBe(code(m.ware));
        }
      });
    }
  });

  it('kommen erst, wenn alle den Stapler haben', () => {
    const s = mitMission(undefined, 2);
    s.seiten[0].forschung.stufe = 2;
    bis(s, MISSION.erste + 200);
    expect([s.auftrag, s.gestartet.length]).toEqual([null, 0]);
    s.seiten[1].forschung.stufe = 2;
    s.schritt();
    expect([s.auftrag?.nr, s.auftrag?.stufe]).toEqual([0, 3]);
  });

  it('alle sind gleich: 25 Stück, 8 Minuten offen, 60 s Boost; die Geräte richten sich nach der Stufe', () => {
    for (const stufe of [3, 4, 5]) {
      const s = mitMission(undefined, stufe);
      bis(s, MISSION.erste + 1);
      expect([s.auftrag!.stufe, s.auftrag!.bis - MISSION.erste]).toEqual([stufe, 8 * 60 * TICKS_PRO_SEKUNDE]);
      for (let i = 0; i < 25; i++) liefere(s, s.vortex(0), s.auftrag!.ware);
      expect([s.boost[0] - s.tick, MISSION.boost]).toEqual([60 * TICKS_PRO_SEKUNDE, 50]);
    }
  });

  it('beginnen nach Zeitplan und verfallen; die nächste kommt erst nach einer Pause', () => {
    const s = mitMission();
    bis(s, MISSION.erste);
    expect(s.auftrag).toBeNull();
    s.schritt();
    expect(s.auftrag?.nr).toBe(0);
    expect(liefere(s, s.vortex(0), s.missionen[2][1].ware)).toBe(false);
    bis(s, s.auftrag!.bis + 1);
    expect(s.auftrag).toBeNull();
    // Reste einer vorbeigegangenen Mission verstopfen nichts, bringen aber auch nichts
    const punkte = s.seiten[0].punkte;
    expect(liefere(s, s.vortex(0), s.gestartet[0].ware)).toBe(true);
    expect(s.seiten[0].punkte).toBe(punkte);
    bis(s, s.wartetBis);
    expect(s.auftrag).toBeNull();
    s.schritt();
    expect(s.auftrag?.nr).toBe(1);
    bis(s, MISSION.erste + 5 * (MISSION.laufzeit + MISSION.pause) + 1);
    expect([s.auftrag, s.gestartet.length]).toEqual([null, MISSION.anzahl]);
    // gleiche Stufe, verschiedene Formen
    expect(new Set(s.gestartet.map((m) => canon(m.ware))).size).toBeGreaterThan(1);
  });

  it('die nächste Mission beginnt nie, solange der Boost der vorigen läuft', () => {
    const s = mitMission();
    bis(s, MISSION.erste + 1);
    for (let i = 0; i < MISSION.stueck; i++) liefere(s, s.vortex(0), s.gestartet[0].ware);
    bis(s, s.boost[0] + MISSION.pause);
    expect([s.boostet(0), s.auftrag]).toEqual([false, null]);
    s.schritt();
    expect(s.auftrag?.nr).toBe(1);
  });

  it('wer zuerst genug liefert, gewinnt den Boost; er läuft ab', () => {
    const s = mitMission();
    bis(s, MISSION.erste + 1);
    const ware = s.gestartet[0].ware, punkte = s.seiten[0].punkte;
    for (let i = 0; i < MISSION.stueck - 1; i++) expect(liefere(s, s.vortex(0), ware)).toBe(true);
    expect(s.boostet(0)).toBe(false);
    expect(liefere(s, s.vortex(0), ware)).toBe(true);
    expect([s.boostet(0), s.boostet(1), s.gewonnen[0], s.auftrag]).toEqual([true, false, 0, null]);
    expect(s.seiten[0].punkte - punkte).toBe(MISSION.stueck * STUFEN[2].wert);
    expect(s.seiten[0].geliefert[2]).toBe(0);
    const sonst = s.seiten[1].punkte;
    expect(liefere(s, s.vortex(1), ware, 1)).toBe(true);
    expect([s.seiten[1].punkte, s.boostet(1)]).toEqual([sonst, false]);
    bis(s, s.tick + MISSION.dauer);
    expect(s.boostet(0)).toBe(false);
  });

  it('im Team zählt, was alle liefern, und der Boost gilt für alle', () => {
    const s = mitMission([0, 1, 0, 1]);
    bis(s, MISSION.erste + 1);
    const ware = s.gestartet[0].ware;
    for (let i = 0; i < MISSION.stueck; i++) expect(liefere(s, s.vortex(i % 2 ? 2 : 0), ware, i % 2 ? 2 : 0)).toBe(true);
    expect([0, 1, 2, 3].map((p) => s.boostet(p))).toEqual([true, false, true, false]);
  });

  /** Stück, die ein volles Band und ein Extraktor in zwei Minuten liefern */
  function rate(boost: boolean) {
    const s = leer();
    if (boost) s.boost[0] = 1e9;
    for (let x = 30; x < 40; x++) baue(s, 'band', x, 20);
    const voll = baue(s, 'band', 40, 20);
    quelle(s, 'CuCuCuCu', 30, 30);
    baue(s, 'band', 31, 30);
    const foerder = s.bei(31, 30)!, ein = s.bei(30, 20)!, ware = 9;
    let band = 0, extraktor = 0;
    for (let i = 0; i < 120 * TICKS_PRO_SEKUNDE; i++) {
      if (!ein.ware) ein.ware = ware;
      s.schritt();
      if (voll.ware) band++, (voll.ware = 0);
      if (foerder.ware) extraktor++, (foerder.ware = 0);
    }
    return { band, extraktor };
  }

  it('mit Boost bauen Frontposten schneller auf; der Druck folgt der Anlieferung', () => {
    const lauf = (boost: boolean) => {
      const s = leer();
      const b = baue(s, 'posten', 40, 40);
      b.uebung = 1;
      if (boost) s.boost[0] = 1e9;
      for (let i = 0; i < 400; i++) s.schritt();
      return b;
    };
    const ohne = lauf(false), mit = lauf(true);
    expect(mit.schub).toBe(ohne.schub);
    expect(mit.aufbau / ohne.aufbau).toBeCloseTo(1 + MISSION.boost / 100, 1);
  });

  it('der Boost macht Bänder und Maschinen um den Bonus schneller', () => {
    const ohne = rate(false), mit = rate(true);
    expect(ohne.extraktor).toBeGreaterThanOrEqual(59);
    expect(mit.extraktor / ohne.extraktor).toBeCloseTo(1 + MISSION.boost / 100, 1);
    expect(mit.band / ohne.band).toBeGreaterThan(1 + MISSION.boost / 100 - 0.15);
    expect(mit.band / ohne.band).toBeLessThan(1 + MISSION.boost / 100 + 0.05);
    expect(BAND_TICKS[0]).toBe(20);
  });

  it('richtet sich nach dem Spieler, der am wenigsten weit ist; der Übungsgegner zählt nicht', () => {
    for (const [uebung, erwartet] of [[false, 3], [true, 4]] as const) {
      const s = new Sim(1, { wechselnd: true, uebung });
      s.seiten[0].forschung.stufe = 3;
      s.seiten[1].forschung.stufe = 2;
      while (!s.auftrag) s.schritt();
      expect([s.auftrag.stufe, s.gestartet[0].stufe]).toEqual([erwartet, erwartet]);
    }
  });

  it('gleicher Startwert, gleiche Missionen und gleicher Zustand', () => {
    const lauf2 = () => { const s = new Sim(7, { wechselnd: true }); for (const seite of s.seiten) seite.forschung.stufe = 2; lauf(s, MISSION.erste + 100); return [s.pruefsumme(), s.auftrag?.ware, s.missionen.map((l) => l.map((m) => m.ware))]; };
    expect(lauf2()).toEqual(lauf2());
  });

  it('die KI nimmt teil und holt Missionen; danach baut sie ihre Zusatzlinie ab', { timeout: 300000 }, async () => {
    let geholt = 0, geliefert = 0;
    for (const seed of [1, 2, 3]) {
      const s = new Sim(seed, { wechselnd: true }), kis = [new KI(0, 'normal'), new KI(1, 'oekonom')];
      let vorher = 0;
      while (s.tick < MISSION.erste + 3 * (MISSION.laufzeit + MISSION.pause) && s.sieger < 0) {
        for (const k of kis) k.schritt(s);
        s.schritt();
        const n = s.auftrag ? s.auftrag.stand.reduce((a, b) => a + b, 0) : 0;
        if (n > vorher) geliefert += n - vorher;
        vorher = n;
        // öfter Luft holen: sonst meldet der Testläufer in der CI "Timeout calling onTaskUpdate"
        if (s.tick % 200 === 0) await new Promise((r) => setTimeout(r, 1));
      }
      console.log('DIAG', seed, s.tick / 1200, s.sieger, s.grund, s.gestartet.length, geliefert, s.gewonnen.join(), kis.map((k) => [s.stufe(k.p), s.posten(k.p), k.linien.map((l) => `${l.module.length}/${l.abnehmer.length}`).join(' '), !!k.extra].join('|')).join(' ; '));
      geholt += s.gewonnen.filter((t) => t >= 0).length;
      // ohne laufende Mission steht nichts mehr davon, sobald die KI wieder am Zug war
      for (let i = 0; i < 100; i++) {
        for (const k of kis) k.schritt(s);
        s.schritt();
      }
      for (const k of kis) if (!s.auftrag) expect((k as unknown as { extra: unknown }).extra).toBeNull();
    }
    // seit der Reichweitengrenze der Frontposten (25.12.) hält die KI weniger Gebiet und liefert weniger: gemessen 112 statt 249.
    // Seit es am Spawn nur 4 Felder reine Grundform gibt (27.12.), fehlt ihr Rohstoff für die Zusatzlinie: gemessen 30
    expect(geliefert).toBeGreaterThan(20);
    expect(geholt).toBeGreaterThanOrEqual(1); // die Stückzahlen sind hoch (Henning): die KI schafft längst nicht jede
  });
});
