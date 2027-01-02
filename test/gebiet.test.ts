import './klein';
import { describe, expect, it } from 'vitest';
import { NACHWEIS, POSTEN_MAX, FORSCHUNG, FRONTPOSTEN, GEBIET, SIEG, STUFEN, TICKS_PRO_SEKUNDE, VORTEX_DRUCK } from '../src/config';
import { parse } from '../src/sim/formen';
import { abfall, druckVon, gebietSchritt, zoneVon, ZH, ZW } from '../src/sim/gebiet';
import { feld, H, W } from '../src/sim/raster';
import { Bau, Sim } from '../src/sim/sim';
import { lauf, liefere } from './hilfen';

const neu = (opt = {}) => new Sim(1, { ohneVorkommen: true, ...opt });
const MINUTE = 1200;

/** Posten (für Seite 1 um 180° gedreht), der dauerhaft mit Formen der Stufe versorgt wird */
function posten(s: Sim, p: number, x: number, y: number) {
  const b = s.setze('posten', p, p ? W - x - 3 : x, p ? H - y - 3 : y, 0);
  // wie im Spiel steht er auf eigenem Gebiet: von dort rückt die Front aus
  for (const f of b.felder) {
    const z = zoneVon(f);
    s.gebiet.herr[z] = s.gebiet.anspruch[z] = s.teams[p] + 1;
    s.gebiet.wert[z] = GEBIET.max;
  }
  return b;
}
function versorgt(s: Sim, ticks: number, ziele: [Bau, number][]) {
  for (let t = 0; t < ticks; t++) {
    for (const [b, stufe] of ziele) if (s.bauten.has(b.id) && s.tick % FRONTPOSTEN.takt === 0) b.vorrat.push(stufe);
    s.schritt();
  }
}
const symmetrisch = (s: Sim) => s.gebiet.herr.every((h, z) => [0, 2, 1][h] === s.gebiet.herr[ZW * ZH - 1 - z]);

describe('Front', () => {
  it('beginnt gespiegelt, jeder Vortex auf eigenem Gebiet', () => {
    const s = neu();
    expect(symmetrisch(s)).toBe(true);
    const [a, b] = s.gebiet.anteile();
    expect(a).toBe(b);
    expect(a).toBeGreaterThan(20);
    for (const p of [0, 1]) for (const f of s.vortex(p).felder) expect(s.gebiet.besitzer(f)).toBe(p + 1);
  });

  it('gleicher Druck lässt die Front ruhen', () => {
    const s = neu();
    const ziele: [Bau, number][] = [[posten(s, 0, 33, 27), 3], [posten(s, 1, 33, 27), 3]];
    // beide Posten liegen auf neutralem Grund: für den Test ohne Bauregel gesetzt
    versorgt(s, 20 * MINUTE, ziele);
    expect(symmetrisch(s)).toBe(true);
    const vorher = [...s.gebiet.herr];
    versorgt(s, 5 * MINUTE, ziele);
    // einzelne Zonen genau auf der Grenze flackern hin und her (auch schon mit den alten Stufenwerten); die Front steht
    expect(s.gebiet.herr.filter((h, z) => h !== vorher[z]).length).toBeLessThanOrEqual(4);
    expect(s.sieger).toBe(-1);
  });

  it('mehr Druck verschiebt die Front messbar', () => {
    const s = neu();
    versorgt(s, 6 * MINUTE, [[posten(s, 0, 37, 27), 4], [posten(s, 1, 37, 27), 1]]);
    const [a, b] = s.gebiet.anteile();
    expect(a).toBeGreaterThan(b + 20);
  });

  it('nimmt Gebäude auf verlorenem Gebiet weg', () => {
    const s = neu();
    const band = s.setze('band', 1, 80, 30, 2);
    expect(s.gebiet.besitzer(band.felder[0])).toBe(2);
    versorgt(s, 4 * MINUTE, [[posten(s, 0, 70, 28), 5], [posten(s, 0, 70, 22), 5]]);
    expect(s.gebiet.besitzer(feld(80, 30))).toBe(1);
    expect(s.bauten.has(band.id)).toBe(false);
  });

  it.each([0, 1])('Seite %i gewinnt, wenn der gegnerische Vortex fällt', (p) => {
    const s = neu();
    versorgt(s, 6 * MINUTE, [[posten(s, p, 72, 28), 5], [posten(s, p, 72, 22), 5], [posten(s, p, 72, 34), 5]]);
    expect([s.sieger, s.grund]).toEqual([p, 'vortex']);
    const tick = s.tick;
    s.schritt();
    expect(s.tick).toBe(tick); // nach dem Ende steht das Spiel
  });

  it('nach 40 Minuten entscheidet der Gebietsanteil', () => {
    const s = neu();
    s.tick = SIEG.wert * 60 * TICKS_PRO_SEKUNDE - 5;
    s.gebiet.herr[s.gebiet.herr.indexOf(0)] = 1;
    lauf(s, 5);
    expect([s.sieger, s.grund]).toEqual([0, 'zeit']);
  });

  it('gebaut wird nur auf eigenem Gebiet', () => {
    const s = neu();
    expect(s.darfSetzen('band', 15, 28, 0)).toBe(true);
    expect(s.darfSetzen('band', 45, 28, 0)).toBe(false); // niemandes
    expect(s.darfSetzen('band', 80, 30, 0)).toBe(false); // gegnerisch
    // ein Schacht auf eigenem, einer auf fremdem Gebiet (nah genug, die Länge ist es also nicht)
    expect(s.darfSetzen('band', 24, 28, 0)).toBe(false);
    s.anwenden({ t: 'dig', p: 0, x0: 19, y0: 28, x1: 24, y1: 28, dir: 0 });
    expect(s.bei(19, 28)).toBeUndefined();
  });
});

describe('Frontposten', () => {
  it('nimmt nur erforschte Zielformen, verbraucht sie sofort und baut 45 Sekunden auf', () => {
    const s = neu();
    const b = posten(s, 0, 15, 27);
    expect(liefere(s, b, parse(STUFEN[1].form))).toBe(false);
    expect(liefere(s, b, parse('RuRuRuRu'))).toBe(false);
    for (let i = 0; i < 6; i++) expect(liefere(s, b, parse(STUFEN[0].form))).toBe(true); // nie voll
    lauf(s, 1);
    expect(b.vorrat).toHaveLength(0);
    expect(druckVon(s, b)[0]).toBeLessThan(2 * FRONTPOSTEN.staerke);
    versorgt(s, 3000, [[b, 1]]);
    expect(druckVon(s, b)[0] / (10 * FRONTPOSTEN.staerke)).toBeCloseTo(1, 0);
  });
});

describe('Frontposten stapeln nicht', () => {
  /** Druck der Seite 0 an der Zone nach einer Verrechnung */
  const druck = (lagen: [number, number][]) => {
    const s = neu();
    for (const [x, y] of lagen) {
      const b = posten(s, 0, x, y);
      b.aufbau = FRONTPOSTEN.aufbau;
      b.schub = b.wucht = 4000;
    }
    gebietSchritt(s);
    return s.gebiet.stark[zoneVon(feld(43, 28))];
  };

  it('mehrere Posten wirken wie der stärkste allein', () => {
    expect(druck([[33, 27]])).toBeGreaterThan(0);
    expect(druck([[33, 27], [33, 21], [33, 33]])).toBe(druck([[33, 27]]));
    expect(druck([[33, 21], [33, 27]])).toBe(druck([[33, 27]]));
  });
});

describe('Duell an der Front: wer im Vorteil ist, nimmt ein', () => {
  /** zwei gespiegelt stehende Posten, eingeschwungen; Stückzahl und Stufe je Seite */
  const duell = (a: [number, number], b: [number, number]) => {
    const s = neu();
    for (const [p, [menge, stufe]] of [a, b].entries()) {
      const q = posten(s, p, 37, 27);
      q.aufbau = FRONTPOSTEN.aufbau;
      q.schub = 1000 * menge;
      q.wucht = 1000 * menge * STUFEN[stufe - 1].wert;
    }
    for (let i = 0; i < 2000; i++) gebietSchritt(s);
    return s;
  };

  it('die höhere Stufe setzt sich gegen gleich viele niedrigere durch', () => {
    const [a, b] = duell([1, 1], [1, 3]).gebiet.anteile();
    expect(b).toBeGreaterThan(a + 20);
  });

  it('genug Stückzahl wiegt die Stufe auf', () => {
    const [a, b] = duell([8, 1], [1, 3]).gebiet.anteile();
    expect(a).toBeGreaterThan(b);
  });

  it('gleich starke Seiten teilen sich die Karte gespiegelt', () => {
    const s = duell([2, 1], [1, 2]);
    const [a, b] = s.gebiet.anteile();
    expect(a).toBe(b);
    expect(symmetrisch(s)).toBe(true);
  });
});

describe('Forschung', () => {
  const reich = () => {
    const s = neu();
    s.seiten[0].punkte = 100000;
    s.seiten[0].geliefert = [1000, 1000, 1000, 1000, 1000];
    return s;
  };
  const forsche = (s: Sim, was: keyof typeof FORSCHUNG, mal = 1) => { for (let i = 0; i < mal; i++) s.anwenden({ t: 'research', p: 0, was }); };

  it('kostet Punkte, geht nicht ohne und endet beim letzten Schritt', () => {
    const s = neu();
    s.seiten[0].geliefert = [1000, 1000, 1000, 1000, 1000];
    s.seiten[0].punkte = FORSCHUNG.posten[0] - 1;
    forsche(s, 'posten');
    expect(s.seiten[0].forschung.posten).toBe(0);
    s.seiten[0].punkte = FORSCHUNG.posten[0];
    forsche(s, 'posten');
    expect([s.seiten[0].forschung.posten, s.seiten[0].punkte]).toEqual([1, 0]);
    s.seiten[0].punkte = 100000;
    forsche(s, 'band', 9);
    expect(s.seiten[0].forschung.band).toBe(FORSCHUNG.band.length);
  });

  it('höhere Schritte verlangen gelieferte höhere Formen, ohne sie zu verbrauchen', () => {
    const s = neu();
    s.seiten[0].punkte = 100000;
    s.seiten[0].geliefert = [1000, 0, 0, 0, 0];
    forsche(s, 'stufe', 2);
    expect(s.seiten[0].forschung.stufe).toBe(1); // Stufe 3 braucht Stücke der Stufe 2
    const [stufe, stueck] = NACHWEIS.stufe[1]!;
    s.seiten[0].geliefert[stufe - 1] = stueck - 1;
    forsche(s, 'stufe');
    expect(s.seiten[0].forschung.stufe).toBe(1);
    s.seiten[0].geliefert[stufe] = 1; // höhere Stufen zählen mit
    forsche(s, 'stufe');
    expect([s.seiten[0].forschung.stufe, s.seiten[0].geliefert[stufe - 1]]).toEqual([2, stueck - 1]);
    for (const [was, schritte] of Object.entries(NACHWEIS)) expect(schritte, was).toHaveLength(FORSCHUNG[was as keyof typeof FORSCHUNG].length);
  });

  it.each([1, 2, 3, 4])('%i Stufenschritte: Vortex und Posten nehmen die nächste Form an', (n) => {
    const s = reich();
    const form = parse(STUFEN[n].form), v = s.vortex(0);
    expect(liefere(s, v, form)).toBe(false);
    forsche(s, 'stufe', n);
    expect(liefere(s, v, form)).toBe(true);
    expect(liefere(s, posten(s, 0, 15, 27), form)).toBe(true);
  });

  it('je Stufe wird ein Gerät frei: Zerschneider, Stapler, Färber', () => {
    const s = reich();
    const frei = () => (['zerschneider', 'stapler', 'faerber'] as const).map((art) => s.darfSetzen(art, 15, 25, 0));
    expect(frei()).toEqual([false, false, false]);
    forsche(s, 'stufe');
    expect(frei()).toEqual([true, false, false]);
    forsche(s, 'stufe');
    expect(frei()).toEqual([true, true, false]);
    forsche(s, 'stufe');
    expect(frei()).toEqual([true, true, true]);
  });

  it('jeder Pfad hat fünf Stufen: Start und vier Käufe; die Frontposten kommen einzeln', () => {
    for (const [was, kosten] of Object.entries(FORSCHUNG)) if (was !== 'posten') expect(kosten, was).toHaveLength(4);
    expect(POSTEN_MAX).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(FORSCHUNG.posten).toHaveLength(POSTEN_MAX.length - 1);
    FORSCHUNG.posten.slice(1).forEach((k, i) => expect(k).toBeGreaterThan(FORSCHUNG.posten[i]));
  });

  it('Wert je Stufe und Preise der Tempo-Pfade', () => {
    expect(STUFEN.map((x) => x.wert)).toEqual([1, 2, 4, 8, 16]); // am Vortex und am Frontposten gleich (Henning)
    for (const was of ['band', 'foerderung', 'maschine'] as const) expect(FORSCHUNG[was], was).toEqual([100, 250, 500, 1000]);
  });

  it('jeder Postenschritt erlaubt genau einen Frontposten mehr, höchstens zehn', () => {
    const s = reich();
    expect(s.darfSetzen('posten', 13, 24, 0)).toBe(false); // ohne Forschung gibt es keinen
    forsche(s, 'posten');
    s.anwenden({ t: 'place', p: 0, art: 'posten', x: 13, y: 24, dir: 0 });
    expect([s.posten(0), s.darfSetzen('posten', 13, 30, 0)]).toEqual([1, false]);
    forsche(s, 'posten');
    expect(s.darfSetzen('posten', 13, 30, 0)).toBe(true);
    s.anwenden({ t: 'place', p: 0, art: 'posten', x: 13, y: 30, dir: 0 });
    expect([s.posten(0), s.darfSetzen('posten', 13, 36, 0)]).toEqual([2, false]);
    forsche(s, 'posten', 20);
    expect(s.seiten[0].forschung.posten).toBe(10);
  });

  it('Bandtempo und Maschinentempo wirken', () => {
    const s = reich();
    s.anwenden({ t: 'place', p: 0, art: 'band', x: 15, y: 25, dir: 0 });
    s.anwenden({ t: 'place', p: 0, art: 'band', x: 16, y: 25, dir: 0 });
    s.anwenden({ t: 'place', p: 0, art: 'rotor', x: 15, y: 30, dir: 0 });
    const dauer = () => {
      const a = s.bei(15, 25)!, b = s.bei(16, 25)!, r = s.bei(15, 30)!;
      a.ware = b.ware = 0;
      a.ware = 5; a.alter = 0;
      r.laeuft = false; r.aus = [0, 0]; r.fortschritt = 0; r.ein = [parse('CuCu----'), 0];
      let band = 0, rotor = 0;
      for (let t = 1; t < 120; t++) {
        s.schritt();
        if (!band && b.ware) band = t;
        if (!rotor && r.aus[0]) rotor = t;
      }
      return [band, rotor];
    };
    const langsam = dauer();
    forsche(s, 'band', 3);
    forsche(s, 'maschine', 3);
    forsche(s, 'foerderung', 3);
    const schnell = dauer();
    expect(schnell[0]).toBeLessThan(langsam[0]);
    expect(schnell[1]).toBeLessThan(langsam[1]);
  });

  it('Fördertempo und Maschinentempo sind getrennt', () => {
    const lauf = (was: 'foerderung' | 'maschine') => {
      const s = reich();
      const e = s.setze('extraktor', 0, 15, 25, 0), r = s.setze('rotor', 0, 15, 30, 0);
      s.vorkommen[e.felder[0]] = parse('CuCu----');
      r.ein = [parse('CuCu----'), 0];
      forsche(s, was, 3);
      s.schritt();
      s.schritt();
      return [e.fortschritt, r.fortschritt];
    };
    const [e0, r0] = lauf('foerderung'), [e1, r1] = lauf('maschine');
    expect(e0 / r0).toBeCloseTo(1.75);
    expect(r1 / e1).toBeCloseTo(1.75);
  });

  it('Frontposten ohne Tempolimit: nimmt alles an, der Druck folgt der Anlieferung', () => {
    const messe = (alle: number, stufe = 1) => {
      const s = reich(), b = posten(s, 0, 15, 27);
      let summe = 0;
      for (let t = 0; t < 6000; t++) {
        if (t % alle === 0) b.vorrat.push(stufe);
        s.schritt();
        expect(b.vorrat).toHaveLength(0);
        if (t >= 3000) summe += druckVon(s, b)[0];
      }
      return summe / 3000 / (10 * FRONTPOSTEN.staerke);
    };
    expect(messe(60)).toBeCloseTo(1, 1);
    expect(messe(20)).toBeCloseTo(3, 1);
    expect(messe(5)).toBeCloseTo(12, 1);
    expect(messe(60, 3)).toBeCloseTo(STUFEN[2].wert, 1);
  });

  it('ohne Nachschub läuft der Druck aus', () => {
    const s = reich(), b = posten(s, 0, 15, 27);
    b.vorrat.push(1);
    lauf(s, 1);
    expect(b.kraft).toBe(1);
    lauf(s, 4000);
    expect([b.kraft, druckVon(s, b)[0]]).toEqual([0, 0]);
  });
});

describe('Übungsgegner', () => {
  it('wird mit der Zeit stärker und gewinnt gegen Nichtstun', () => {
    const s = neu({ uebung: true });
    const start = s.gebiet.anteile()[1];
    lauf(s, 12 * MINUTE);
    const [, mitte] = s.gebiet.anteile();
    expect(s.posten(1)).toBeGreaterThanOrEqual(3);
    expect(mitte).toBeGreaterThan(start);
    lauf(s, 29 * MINUTE);
    expect(s.sieger).toBe(1);
    expect(s.gebiet.anteile()[1]).toBeGreaterThan(mitte);
  });

  it('läuft auf zwei Rechnern gleich', () => {
    const partie = () => {
      const s = neu({ uebung: true });
      posten(s, 0, 15, 27);
      for (let t = 0; t < 10 * MINUTE; t++) {
        const b = s.bei(15, 27);
        if (b && s.tick % FRONTPOSTEN.takt === 0) b.vorrat.push(1);
        s.schritt();
      }
      return s.pruefsumme();
    };
    expect(partie()).toBe(partie());
  });
});

describe('Abfall nach außen beim Vortex', () => {
  it('ist invers-quadratisch: halb nach einer Halbwertsweite, ein Viertel nach √3, ein Zehntel nach drei', () => {
    const r = VORTEX_DRUCK.halbwert, bei = (dx: number, dy = 0) => abfall(10000, r, dx * dx + dy * dy);
    expect([bei(0), bei(r), bei(3 * r)]).toEqual([10000, 5000, 1000]);
    expect(abfall(10000, r, 3 * r * r)).toBe(2500);
  });
});

describe('Frontposten mit Wirkradius', () => {
  /** ein eingeschwungener Posten links, der Gegner drückt nicht */
  const aufbauen = (menge: number) => {
    const s = neu(), b = posten(s, 0, 30, 27);
    b.aufbau = FRONTPOSTEN.aufbau;
    b.schub = b.wucht = 1000 * menge;
    s.lebt[1] = false;
    return s;
  };
  const rechne = (s: Sim, mal: number) => { for (let i = 0; i < mal; i++) gebietSchritt(s); return s.gebiet.anteile()[0]; };
  const fern = ZW - 1; // Ecke oben rechts, niemandes Land

  it('auf freiem Gebiet erobert jeder Druck gleich schnell', () => {
    expect(rechne(aufbauen(1), 300)).toBe(rechne(aufbauen(50), 300));
  });

  const bei = (x: number) => zoneVon(feld(x, 28)); // der Posten steht mit seiner Mitte auf (31, 28)

  it('drückt im Kreis überall gleich und außerhalb gar nicht', () => {
    const s = aufbauen(1);
    rechne(s, 1);
    expect(s.gebiet.stark[bei(34)]).toBe(FRONTPOSTEN.staerke);
    expect(s.gebiet.stark[bei(46)]).toBe(FRONTPOSTEN.staerke); // 15 Felder weit
    expect(s.gebiet.stark[bei(49)]).toBe(0); // 18 Felder weit
  });

  it('nimmt Zone um Zone ein, aber nicht über seinen Radius hinaus', () => {
    const s = aufbauen(1), jeZone = GEBIET.kritisch / GEBIET.tempo;
    const start = rechne(s, 0);
    expect(rechne(s, jeZone)).toBeGreaterThan(start);
    expect(s.gebiet.herr[bei(46)]).toBe(0); // nicht den ganzen Kreis auf einmal
    rechne(s, 20 * jeZone);
    expect(s.gebiet.herr[bei(46)]).toBe(1);
    expect(s.gebiet.herr[bei(49)]).toBe(0);
    expect(s.gebiet.herr[fern]).toBe(0);
  });

  it('der Vortex allein kriecht nicht über die Karte', () => {
    const s = neu();
    for (let i = 0; i < 100; i++) gebietSchritt(s);
    const vorher = [...s.gebiet.wert];
    for (let i = 0; i < 2000; i++) gebietSchritt(s);
    expect(s.gebiet.wert).toEqual(vorher);
  });
});
