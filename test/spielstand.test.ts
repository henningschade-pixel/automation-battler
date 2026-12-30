import { describe, expect, it } from 'vitest';
import { entpacke, packe, SPIELSTAND } from '../src/spielstand';
import { Gebiet } from '../src/sim/gebiet';
import { KI } from '../src/sim/ki';
import { setzeMasse } from '../src/sim/raster';
import { Sim } from '../src/sim/sim';
import { Mitschrift } from '../src/statistik';
import { lauf, leer, quelle, baue } from './hilfen';

const merke = (s: Sim) => structuredClone(packe(s, [], new Mitschrift(), new Map(), 'uebung'));

describe('Spielstand', () => {
  it('rechnet nach dem Laden genauso weiter', () => {
    const s = new Sim(7, { wechselnd: true, uebung: true });
    lauf(s, 2500); // der Übungsgegner stellt seinen ersten Posten
    const stand = merke(s);
    setzeMasse(60, 60); // der Lader muss die Maße selbst wieder einstellen
    const g = entpacke(stand)!;
    expect(g.sim).toBeInstanceOf(Sim);
    expect(g.sim.gebiet).toBeInstanceOf(Gebiet);
    expect(g.sim.pruefsumme()).toBe(s.pruefsumme());
    lauf(g.sim, 1000);
    lauf(s, 1000);
    expect(g.sim.pruefsumme()).toBe(s.pruefsumme());
  });

  it('behält Waren auf dem Weg', () => {
    const s = leer();
    quelle(s, 'CuCuCuCu', 3, 5);
    for (let x = 4; x < 12; x++) baue(s, 'band', x, 5);
    lauf(s, 137);
    const g = entpacke(merke(s))!;
    lauf(g.sim, 300);
    lauf(s, 300);
    expect(g.sim.pruefsumme()).toBe(s.pruefsumme());
  });

  it('lehnt Unbrauchbares und fremde Stände ab', () => {
    expect(entpacke(null)).toBeNull();
    expect(entpacke({ version: SPIELSTAND })).toBeNull();
    expect(entpacke({ ...merke(leer()), version: SPIELSTAND + 1 })).toBeNull();
  });

  it('die KI wird wieder eine KI', () => {
    const g = entpacke(structuredClone(packe(leer(), [new KI(1)], new Mitschrift(), new Map(), 'normal')))!;
    expect(g.kis[0]).toBeInstanceOf(KI);
  });

  // Ein alter Stand kennt neue Felder nicht: wer hier etwas ändert, muss SPIELSTAND erhöhen
  it('die Felder des gespeicherten Zustands sind unverändert', () => {
    const s = new Sim(1, { wechselnd: true });
    const felder = (o: object) => Object.keys(o).sort().join(' ');
    expect({ sim: felder(s), bau: felder(s.vortex(0)), gebiet: felder(s.gebiet), ki: felder(new KI(1)), seite: felder(s.seiten[0]) }).toMatchSnapshot();
  });

  // läuft in der GitHub-Prüfung: die KI muss nach dem Laden dieselben Züge machen
  it('Partie gegen die KI: nach dem Laden dieselben Züge', () => {
    const s = new Sim(3, { wechselnd: true }), kis = [new KI(1)];
    const rechne = (sim: Sim, k: KI[], n: number) => { for (let i = 0; i < n; i++) { for (const ki of k) ki.schritt(sim); sim.schritt(); } };
    rechne(s, kis, 3000);
    const g = entpacke(structuredClone(packe(s, kis, new Mitschrift(), new Map(), 'normal')))!;
    rechne(g.sim, g.kis, 3000);
    rechne(s, kis, 3000);
    expect(g.sim.pruefsumme()).toBe(s.pruefsumme());
  }, 60000);
});
