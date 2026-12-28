// Was über die Leitung geht (BinaryPack, wie PeerJS), muss genau so ankommen, wie es abgeschickt wurde. Ohne KI.
import { pack, unpack } from 'peerjs-js-binarypack';
import { describe, expect, it } from 'vitest';
import { auspacken, einpacken } from '../src/net/draht';
import { Gast, Gastgeber, pruefeBefehl } from '../src/net/gleichlauf';
import { kopiere } from '../src/ansicht/auswahl';
import type { BauBild } from '../src/protokoll';
import { FOLGEN, KLASSISCH, stufenWaren, zieheSatz } from '../src/sim/satz';
import type { Befehl } from '../src/sim/sim';

const leitung = async <T>(d: T): Promise<T> => auspacken(unpack(await pack(einpacken(d)) as ArrayBuffer)) as T;

const bau = (art: BauBild['art'], x: number, filter = 0): BauBild =>
  ({ id: x, art, p: 0, x, y: 5, dir: 0, spiegel: false, filter, felder: [5 * 100 + x], einstieg: false, partner: 0, weg: [] });

describe('Befehle über das Netz', () => {
  it('jede Zielform kommt als Filterwert genau an, auch dreistöckige (negative Zahlen)', async () => {
    const alle = [...new Set(FOLGEN.flatMap((schritte) => stufenWaren({ ...KLASSISCH, schritte })))];
    expect(alle.some((w) => w < -(2 ** 32))).toBe(true);
    const falsch: number[] = [];
    for (const w of alle) if ((await leitung({ filter: w })).filter !== w) falsch.push(w);
    expect(falsch).toEqual([]);
  });

  it('beim Einfügen einer Kopie nimmt der Gastgeber auch Teile ohne Filter an', async () => {
    // so baut die Oberfläche den Befehl: filter steht immer drin, außer beim Filter leer
    const befehle = kopiere([bau('band', 3), bau('rotor', 4), bau('filter', 6, -54875873537)]).teile
      .map(({ art, x, y, dir, spiegel, filter }): Befehl => ({ t: 'place', p: 0, art, x, y, dir, spiegel, filter }));
    for (const c of befehle) {
      const an = await leitung({ cmd: c });
      expect(pruefeBefehl(an.cmd)).toBe(true);
      expect(an.cmd).toEqual(c);
    }
    const bruecke: Befehl = { t: 'dig', p: 0, x0: 1, y0: 1, x1: 3, y1: 1, dir: 0, einDir: undefined };
    expect(pruefeBefehl((await leitung({ cmd: bruecke })).cmd)).toBe(true);
  });

  it('Gast und Gastgeber bleiben gleich, wenn ein Filter auf eine dreistöckige Form gestellt wird', async () => {
    let seed = 1, ware = 0;
    for (; !(ware = stufenWaren(zieheSatz(seed)).find((w) => w < -(2 ** 32)) ?? 0); seed++);
    const host = new Gastgeber(seed), gast = new Gast(seed);
    const v = host.sim.vortex(0);
    host.befehl({ t: 'place', p: 0, art: 'filter', x: v.x + 5, y: v.y, dir: 0, filter: ware }, 0);
    for (let i = 0; i < 100; i++) host.schritt();
    gast.nimm(await leitung(host.rahmen(1)));
    while (gast.kann()) gast.schritt();
    expect(gast.sim.bei(v.x + 5, v.y)?.weiche).toEqual([[ware], [], []]);
    expect(gast.sim.pruefsumme()).toBe(host.sim.pruefsumme());
  });

  it('eine Nachricht einer alten Version (nicht verpackt) bleibt lesbar', () => {
    expect(auspacken({ v: 'alt' })).toEqual({ v: 'alt' });
    expect(auspacken('{kaputt')).toEqual({});
  });
});
