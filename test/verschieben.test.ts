// Henning: markieren und verschieben.
import { describe, expect, it } from 'vitest';
import { kopiere, mitte, ohne, versetzen } from '../src/ansicht/auswahl';
import { Bauen, Verlauf } from '../src/ansicht/rueck';
import type { BauBild } from '../src/protokoll';
import { baue, leer } from './hilfen';

function spiel() {
  const s = leer(), v = new Verlauf();
  const alle = () => [...s.bauten.values()].filter((b) => b.art !== 'vortex');
  const bei = (x: number, y: number) => s.bei(x, y) as BauBild | undefined;
  const bilder = () => new Map<number, BauBild>([...s.bauten.values()].map((b) => [b.id, { ...b }]));
  const stand = () => alle().map((b) => `${b.art} ${b.x},${b.y} ${b.dir}`).sort();
  /** wie in der Anzeige: alles Gewählte um (dx, dy) versetzen, als ein Schritt */
  const versetze = (dx: number, dy: number) => {
    const wahl = alle().map((b) => ({ ...b }) as BauBild), [mx, my] = mitte(wahl), frei = ohne(bei, new Set(wahl.map((b) => b.id)));
    const befehle: Bauen[] = versetzen(wahl, kopiere(wahl), mx + dx, my + dy, 0);
    v.beginne();
    for (const c of befehle) { v.merke(c, c.t === 'remove' ? bei : frei, bilder()); s.anwenden(c); }
  };
  const zurueck = () => { for (const c of v.zurueck(bei)) s.anwenden(c); };
  return { s, stand, versetze, zurueck };
}

describe('Verschieben', () => {
  it('rückt eine Bandreihe um ein Feld, obwohl sie sich selbst überlappt, und Strg+Z stellt sie zurück', () => {
    const { s, stand, versetze, zurueck } = spiel();
    baue(s, 'band', 10, 10); baue(s, 'band', 11, 10); baue(s, 'band', 12, 10);
    versetze(1, 0);
    expect(stand()).toEqual(['band 11,10 0', 'band 12,10 0', 'band 13,10 0']);
    zurueck();
    expect(stand()).toEqual(['band 10,10 0', 'band 11,10 0', 'band 12,10 0']);
  });

  it('nimmt Maschinen und Brücken mit, als Ganzes und zurücknehmbar', () => {
    const { s, stand, versetze, zurueck } = spiel();
    baue(s, 'zerschneider', 10, 10);
    s.anwenden({ t: 'dig', p: 0, x0: 14, y0: 10, x1: 16, y1: 10, dir: 0 });
    const vorher = stand();
    versetze(1, 3);
    expect(stand()).toEqual(['untergrund 15,13 0', 'untergrund 17,13 0', 'zerschneider 11,13 0']);
    zurueck();
    expect(stand()).toEqual(vorher);
  });
});
