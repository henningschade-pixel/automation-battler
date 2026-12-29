import { describe, expect, it } from 'vitest';
import { raten } from '../src/ansicht/texte';
import type { Forschung } from '../src/config';

const ohne: Record<Forschung, number> = { stufe: 0, posten: 0, band: 0, foerderung: 0, maschine: 0, tunnel: 0};
const r = (art: Parameters<typeof raten>[0], f: Partial<Record<Forschung, number>> = {}, spiegel = false) => raten(art, { ...ohne, ...f }, spiegel);

describe('Raten in der Infokarte', () => {
  it('Extraktor: nur Output, dazu wie viele ein Band füllen', () => {
    expect(r('extraktor')).toEqual({ ein: [], aus: [['', '30']], hinweis: [['Für ein volles Band', '2 Stück']] });
    expect(r('extraktor', { foerderung: 2 }).aus).toEqual([['', '45']]);
  });
  it('Färber und Stapler: jeder Eingang einzeln mit seiner Seite', () => {
    expect(r('faerber').ein).toEqual([['Form, links', '10'], ['Farbe, rechts', '20']]);
    expect(r('faerber', {}, true).ein).toEqual([['Form, rechts', '10'], ['Farbe, links', '20']]);
    expect(r('stapler')).toMatchObject({ ein: [['Unten, links', '10'], ['Oben, rechts', '10']], aus: [['', '10']] });
  });
  it('Zerschneider: ein Input, zwei Outputs; Maschinen folgen nicht dem Fördertempo', () => {
    expect(r('zerschneider', { foerderung: 3 })).toMatchObject({ ein: [['Form', '15']], aus: [['links', '15'], ['rechts', '15']] });
    expect(r('zerschneider', { maschine: 1 }).aus[0]).toEqual(['links', '18,8']);
    expect(r('rotor', { maschine: 1 })).toMatchObject({ ein: [['Form', '150']], aus: [['', '150']] });
  });
  it('Band und Brücke folgen dem Bandtempo', () => {
    expect(r('band', { band: 3 })).toEqual({ ein: [['', '120']], aus: [['', '120']], hinweis: [] });
    expect(r('band', { band: 4 }).aus).toEqual([['', '150']]);
    expect(r('untergrund', { tunnel: 2 }).hinweis).toEqual([['Überspringt höchstens', '2 Felder']]);
  });
  it('Frontposten: nur Input', () => {
    expect(r('posten')).toMatchObject({ ein: [], aus: [], hinweis: [['Zielform', 'jede Menge, Druck folgt dem Nachschub']] });
  });
  it('Müllschlucker und Vortex haben keine Rate', () => {
    for (const art of ['muell', 'vortex'] as const) expect(r(art)).toEqual({ ein: [], aus: [], hinweis: [] });
  });
});
