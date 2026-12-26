import { describe, expect, it } from 'vitest';
import { FORSCHUNG, MISSION, STUFEN, TICKS_PRO_SEKUNDE } from '../src/config';
import { verlaufsBild, werteBei } from '../src/ansicht/verlaufsbild';
import { parse } from '../src/sim/formen';
import { Sim } from '../src/sim/sim';
import { Mitschrift, PROBE, verdient } from '../src/statistik';
import { liefere } from './hilfen';

const neu = () => new Sim(1, { ohneVorkommen: true, missionen: true });
const lauf = (s: Sim, m: Mitschrift, bis: number) => { while (s.tick < bis) { s.schritt(); m.merke(s); } };

describe('Statistik über die Zeit', () => {
  it('verdiente Forschungspunkte bleiben stehen, auch wenn sie ausgegeben werden', () => {
    const s = neu();
    s.seiten[0].punkte = FORSCHUNG.stufe[0] + 3;
    s.erforsche(0, 'stufe');
    expect([s.seiten[0].punkte, verdient(s, 0)]).toEqual([3, FORSCHUNG.stufe[0] + 3]);
  });

  it('nimmt alle 10 Sekunden Punkte, Druck und Gebiet je Team auf', () => {
    const s = neu(), m = new Mitschrift();
    s.seiten[1].punkte = 7;
    lauf(s, m, 3 * PROBE);
    expect(m.punkte.map((p) => p.tick)).toEqual([PROBE, 2 * PROBE, 3 * PROBE]);
    const p = m.punkte[2];
    expect([p.punkte[0], p.punkte[1], p.druck[0], p.zonen]).toEqual([0, 7, 0, s.gebiet.anteile()]);
  });

  it('zählt den Druck der Frontposten als Mittel seit dem letzten Punkt', () => {
    const s = neu(), m = new Mitschrift(), v = s.vortex(0);
    const posten = s.setze('posten', 0, v.x + 6, v.y, 0);
    posten.uebung = STUFEN.length; // verbraucht ohne Nachschub
    lauf(s, m, 6 * PROBE);
    expect(m.punkte[5].druck[0]).toBeGreaterThan(0);
    expect(m.punkte[5].druck[1]).toBe(0);
  });

  it('hält gewonnene Missionen mit Zeit und Team fest, verfallene nicht', () => {
    const s = neu(), m = new Mitschrift();
    for (const seite of s.seiten) seite.forschung.stufe = 1;
    lauf(s, m, MISSION.erste + 1);
    for (let i = 0; i < MISSION.stueck[2]; i++) liefere(s, s.vortex(1), s.auftrag!.ware, 1);
    lauf(s, m, s.tick + 1);
    expect(m.missionen).toEqual([{ nr: 0, team: 1, tick: MISSION.erste + 2, ware: s.gestartet[0].ware }]);
    lauf(s, m, s.wartetBis + 1);
    lauf(s, m, s.auftrag!.bis + 1);
    expect(m.missionen.length).toBe(1);
  });

  it('setzt am Spielende einen letzten Punkt, aber nur einen', () => {
    const s = neu(), m = new Mitschrift();
    lauf(s, m, 30);
    s.sieger = 0;
    m.merke(s);
    m.merke(s);
    expect(m.punkte.map((p) => p.tick)).toEqual([30]);
  });

  const daten = {
    punkte: [1, 2].map((i) => ({ tick: i * 60 * TICKS_PRO_SEKUNDE, punkte: [i * 10, i, 0, 0], druck: [i, 0, 0, 0], zonen: [20 * i, 10, 0, 0] })),
    missionen: [{ nr: 0, team: 1, tick: 90 * TICKS_PRO_SEKUNDE, ware: parse('CuCuCuCu') }],
    teams: [{ t: 0, farbe: '#00f' }, { t: 1, farbe: '#f00' }],
    felder: 200,
  };

  it('zeichnet nur die eingeblendeten Größen und markiert Missionen in der Farbe des Siegers', () => {
    const alle = verlaufsBild({ ...daten, an: { punkte: true, druck: true, zonen: true } });
    expect(alle.match(/<svg/g)?.length).toBe(3);
    expect(alle).toContain('Forschungspunkte');
    expect(alle.match(/class="mission"[^>]*stroke="#f00"/g)?.length).toBe(3);
    expect(alle).toContain('M1');
    const nur = verlaufsBild({ ...daten, an: { punkte: false, druck: true, zonen: false } });
    expect(nur.match(/<svg/g)?.length).toBe(1);
    expect(nur).not.toContain('Territorium');
    expect(verlaufsBild({ ...daten, an: { punkte: false, druck: false, zonen: false } })).not.toContain('<svg');
  });

  it('nennt die Werte zum Zeitpunkt unter der Maus', () => {
    expect(werteBei(daten.punkte, 0)?.tick).toBe(daten.punkte[0].tick);
    expect(werteBei(daten.punkte, 1)?.tick).toBe(daten.punkte[1].tick);
  });
});
