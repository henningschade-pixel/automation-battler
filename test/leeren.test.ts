// Henning: X nimmt Waren weg, wenn ein Eingang blockiert ist.
import { describe, expect, it } from 'vitest';
import { pruefeBefehl } from '../src/net/gleichlauf';
import { parse } from '../src/sim/formen';
import { baue, lauf, leer, quelle } from './hilfen';

const KREIS = parse('CuCuCuCu');

describe('Waren wegnehmen', () => {
  it('leert das Band, das Gebäude bleibt stehen', () => {
    const s = leer();
    const b = baue(s, 'band', 10, 10);
    b.ware = KREIS;
    s.anwenden({ t: 'leeren', p: 0, x: 10, y: 10 });
    expect([b.ware, s.bei(10, 10)?.art]).toEqual([0, 'band']);
  });

  it('leert wartende Eingänge einer Maschine', () => {
    const s = leer();
    const st = baue(s, 'stapler', 10, 10);
    st.ein = [KREIS, 0];
    s.anwenden({ t: 'leeren', p: 0, x: 10, y: 11 });
    expect(st.ein).toEqual([0, 0]);
  });

  it('leert eine Brücke ganz, mit allem unterwegs', () => {
    const s = leer();
    quelle(s, KREIS, 8, 10);
    baue(s, 'band', 9, 10);
    s.anwenden({ t: 'dig', p: 0, x0: 10, y0: 10, x1: 12, y1: 10, dir: 0 });
    lauf(s, 600);
    const ein = s.bei(10, 10)!, aus = s.bei(12, 10)!;
    expect(aus.ware).toBe(KREIS);
    s.anwenden({ t: 'leeren', p: 0, x: 12, y: 10 });
    expect([ein.ware, aus.ware, ein.schlange.length]).toEqual([0, 0, 0]);
  });

  it('lässt fremde Waren liegen und prüft Befehle aus dem Netz', () => {
    const s = leer();
    const b = baue(s, 'band', 10, 10);
    b.ware = KREIS;
    s.anwenden({ t: 'leeren', p: 1, x: 10, y: 10 });
    expect(b.ware).toBe(KREIS);
    expect(pruefeBefehl({ t: 'leeren', p: 0, x: 10, y: 10 })).toBe(true);
  });
});
