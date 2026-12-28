// Blaupausen, Entwurf-Werkbank, gespiegelter Rotor, gedrehte Formen als eigene Formen (Henning, 28.12.2026).
import { describe, expect, it } from 'vitest';
import { passendeRichtung } from '../src/ansicht/bauen';
import { kopiere, spiegle } from '../src/ansicht/auswahl';
import { benenneUm, liesBlaupausen, merke } from '../src/ansicht/blaupausen';
import { parse, rotate } from '../src/sim/formen';
import { feld } from '../src/sim/raster';
import { KLASSISCH } from '../src/sim/satz';
import { Sim } from '../src/sim/sim';
import { STANDARD } from '../src/sim/werte';
import { gueltigeWeiche, schalte, STANDARD_WEICHE } from '../src/sim/weiche';
import { baue, lauf, leer } from './hilfen';

const HALB = parse('CuCu----'), KREIS = parse('CuCuCuCu');
const werkbank = () => new Sim(1, { frei: true, entwurf: true, ohneVorkommen: true, missionen: false, satz: KLASSISCH, werte: STANDARD });

describe('gedrehte Formen', () => {
  it('zählen an Vortex und Front nicht als Zielform', () => {
    const s = leer();
    expect(s.zaehlt(0, HALB)).toBe(2);
    expect(s.zaehlt(0, rotate(HALB))).toBe(0);
    expect(s.zaehlt(0, rotate(KREIS))).toBe(1); // gedreht derselbe Kreis
  });
});

describe('Rotor', () => {
  it('dreht gespiegelt gegen den Uhrzeigersinn', () => {
    for (const [spiegel, soll] of [[false, rotate(HALB)], [true, rotate(rotate(rotate(HALB)))]] as const) {
      const s = leer();
      s.anwenden({ t: 'place', p: 0, art: 'rotor', x: 10, y: 10, dir: 0, spiegel });
      const band = baue(s, 'band', 11, 10);
      expect(s.annehmen(0, feld(10, 10), 0, HALB)).toBe(true);
      lauf(s, 45);
      expect(band.ware).toBe(soll);
    }
  });
  it('allein gespiegelt kehrt er um, in einer Kette dreht er weiter wie vorher', () => {
    const rotor = { art: 'rotor' as const, x: 0, y: 0, dir: 0, spiegel: false };
    expect(spiegle({ teile: [rotor], tunnel: [] }).teile[0].spiegel).toBe(true);
    expect(spiegle({ teile: [rotor, { ...rotor, art: 'band' as const, x: 1 }], tunnel: [] }).teile[0].spiegel).toBe(false);
  });
});

describe('automatisch ausrichten', () => {
  const liefert = (f: number, d: number) => f === feld(10, 10) && d === 1;
  it('nur noch bei Band und Rotor', () => {
    expect(passendeRichtung('rotor', 10, 10, 0, liefert)).toBe(1);
    expect(passendeRichtung('band', 10, 10, 0, liefert)).toBe(1);
    for (const art of ['zerschneider', 'stapler', 'faerber', 'mischer', 'verteiler', 'filter'] as const)
      expect(passendeRichtung(art, 10, 10, 0, liefert), art).toBe(0);
  });
});

describe('Filter mit drei Ausgängen', () => {
  it('schickt jede Ware an ihren Ausgang, Zielformen und Rest getrennt', () => {
    for (const [ware, ziel] of [[HALB, 'links'], [rotate(HALB), 'rechts'], [KREIS, 'gerade'], [parse('RuRuRuRu'), 'rechts']] as const) {
      const s = leer();
      s.anwenden({ t: 'place', p: 0, art: 'filter', x: 10, y: 10, dir: 0, weiche: [[0], [], [HALB]] });
      const aus = { gerade: baue(s, 'band', 11, 10), rechts: baue(s, 'band', 10, 11, 1), links: baue(s, 'band', 10, 9, 3) };
      expect(s.annehmen(0, feld(10, 10), 0, ware)).toBe(true);
      lauf(s, 40);
      expect(aus[ziel].ware, String(ware)).toBe(ware);
    }
  });
  it('führt jede Ware höchstens an einem Ausgang', () => {
    expect(schalte(STANDARD_WEICHE, 2, 0)).toEqual([[], [], [0]]);
    expect(schalte([[], [HALB], []], 1, HALB)).toEqual([[], [], []]);
    expect(gueltigeWeiche([[HALB, HALB, -0.5], [HALB], 'x'])).toEqual([[HALB], [], []]);
    expect(gueltigeWeiche(undefined, HALB)).toEqual([[HALB], [], []]);
  });
});

describe('Entwurf', () => {
  it('der Extraktor steht überall und fördert das Gewählte, der Zähler läuft mit', () => {
    const s = werkbank();
    s.anwenden({ t: 'place', p: 0, art: 'extraktor', x: 10, y: 10, dir: 0, filter: HALB });
    s.anwenden({ t: 'place', p: 0, art: 'muell', x: 11, y: 10, dir: 0 });
    lauf(s, 405);
    expect([s.bei(10, 10)!.stueck, s.bei(11, 10)!.stueck]).toEqual([10, 10]);
    s.anwenden({ t: 'place', p: 0, art: 'extraktor', x: 10, y: 10, dir: 0, filter: KREIS });
    expect(s.vorkommen[feld(10, 10)]).toBe(KREIS);
    s.anwenden({ t: 'remove', p: 0, x: 10, y: 10 });
    expect(s.vorkommen[feld(10, 10)]).toBe(0);
  });
  it('außerhalb des Entwurfs bringt niemand ein Vorkommen mit', () => {
    const s = leer();
    s.anwenden({ t: 'place', p: 0, art: 'extraktor', x: 10, y: 10, dir: 0, filter: KREIS });
    expect(s.bei(10, 10)).toBeUndefined();
  });
});

describe('Blaupausen', () => {
  const s = werkbank();
  s.anwenden({ t: 'place', p: 0, art: 'extraktor', x: 10, y: 10, dir: 0, filter: KREIS });
  s.anwenden({ t: 'place', p: 0, art: 'filter', x: 11, y: 10, dir: 0, weiche: [[KREIS], [HALB], []] });
  const vorlage = kopiere([...s.bauten.values()].filter((b) => b.art !== 'vortex').map((b) => ({ ...b, einstieg: false })));

  it('überstehen das Speichern samt Quelle und Filterausgängen', () => {
    const liste = merke([], '', vorlage);
    expect(liste[0].name).toBe('Blaupause 1');
    expect(liesBlaupausen(JSON.stringify(liste))).toEqual(liste);
    expect(merke(liste, '', vorlage).map((b) => b.name)).toEqual(['Blaupause 2', 'Blaupause 1']);
    expect(merke(liste, 'Blaupause 1', vorlage)).toHaveLength(1);
  });
  it('Unbrauchbares im Speicher wird übergangen', () => {
    expect(liesBlaupausen('quatsch')).toEqual([]);
    expect(liesBlaupausen('[{"name":"x","vorlage":{"teile":[{"art":"vortex","x":0,"y":0,"dir":0}],"tunnel":[]}},null]')).toEqual([]);
  });
});


describe('Werkbank ohne Vortex und Zone', () => {
  it('hat keinen Vortex, kein gefärbtes Gebiet und darf überall bauen', () => {
    const s = werkbank();
    expect([...s.bauten.values()]).toEqual([]);
    expect(s.gebiet.herr.every((h) => h === 0)).toBe(true);
    s.anwenden({ t: 'place', p: 0, art: 'band', x: 0, y: 0, dir: 0 });
    lauf(s, 100);
    expect(s.bauten.size).toBe(1);
  });
});

describe('Blaupause umbenennen', () => {
  const v = { teile: [{ art: 'band' as const, x: 0, y: 0, dir: 0, spiegel: false }], tunnel: [] };
  const liste = merke(merke([], 'A', v), 'B', v);
  it('ändert nur den Namen und behält den Platz in der Liste', () => {
    expect(benenneUm(liste, 1, ' Neu ')?.map((b) => b.name)).toEqual(['B', 'Neu']);
  });
  it('überschreibt keine andere und nimmt keinen leeren Namen', () => {
    expect(benenneUm(liste, 1, 'B')).toBeNull();
    expect(benenneUm(liste, 1, '  ')).toBeNull();
    expect(benenneUm(liste, 1, 'A')?.map((b) => b.name)).toEqual(['B', 'A']);
  });
});
