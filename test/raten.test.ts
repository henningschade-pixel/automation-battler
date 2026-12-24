import { describe, expect, it } from 'vitest';
import { raten } from '../src/ansicht/texte';
import type { Forschung } from '../src/config';

const ohne: Record<Forschung, number> = { stufe: 0, posten: 0, band: 0, foerderung: 0, maschine: 0, frontTempo: 0, tunnel: 0};
const r = (art: Parameters<typeof raten>[0], f: Partial<Record<Forschung, number>> = {}, spiegel = false) => raten(art, { ...ohne, ...f }, spiegel);

describe('Raten in der Infokarte', () => {
  it('Extraktor: nur Output, dazu wie viele ein Band füllen', () => {
    expect(r('extraktor')).toEqual({ ein: [], aus: [['', '20']], hinweis: [['Für ein volles Band', '3 Stück']] });
    expect(r('extraktor', { foerderung: 2 }).aus).toEqual([['', '30']]);
  });
  it('Färber und Stapler: jeder Eingang einzeln mit seiner Seite', () => {
    expect(r('faerber').ein).toEqual([['Form, links', '12'], ['Farbe, rechts', '24']]);
    expect(r('faerber', {}, true).ein).toEqual([['Form, rechts', '12'], ['Farbe, links', '24']]);
    expect(r('stapler')).toMatchObject({ ein: [['Unten, links', '15'], ['Oben, rechts', '15']], aus: [['', '15']] });
  });
  it('Zerschneider: ein Input, zwei Outputs; Maschinen folgen nicht dem Fördertempo', () => {
    expect(r('zerschneider', { foerderung: 3 })).toMatchObject({ ein: [['Form', '30']], aus: [['links', '30'], ['rechts', '30']] });
    expect(r('rotor', { maschine: 1 })).toMatchObject({ ein: [['Form', '25']], aus: [['', '25']] });
  });
  it('Band und Brücke folgen dem Bandtempo', () => {
    expect(r('band', { band: 3 })).toEqual({ ein: [['', '120']], aus: [['', '120']], hinweis: [] });
    expect(r('untergrund', { tunnel: 2 }).hinweis).toEqual([['Überspringt höchstens', '2 Felder']]);
  });
  it('Frontposten: nur Input', () => {
    expect(r('posten', { frontTempo: 1 })).toMatchObject({ ein: [['Zielform', '30']], aus: [] });
  });
  it('Müllschlucker und Vortex haben keine Rate', () => {
    for (const art of ['muell', 'vortex'] as const) expect(r(art)).toEqual({ ein: [], aus: [], hinweis: [] });
  });
});
