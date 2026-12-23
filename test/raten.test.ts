import { describe, expect, it } from 'vitest';
import { raten } from '../src/ansicht/texte';
import type { Forschung } from '../src/config';

const ohne: Record<Forschung, number> = { stufe: 0, posten: 0, band: 0, foerderung: 0, maschine: 0, frontTempo: 0, tunnel: 0, gebaeude: 0 };
const werte = (art: Parameters<typeof raten>[0], f: Partial<Record<Forschung, number>> = {}) => Object.fromEntries(raten(art, { ...ohne, ...f }));

describe('Raten in der Infokarte', () => {
  it('Extraktor: Förderung und wie viele ein Band füllen', () => {
    expect(werte('extraktor')).toEqual({ 'Fördert je Minute': '15', 'Für ein volles Band': '4 Stück' });
    expect(werte('extraktor', { foerderung: 2 })['Fördert je Minute']).toBe('22,5');
  });
  it('Maschinen folgen dem Maschinentempo, nicht dem Fördertempo', () => {
    expect(werte('zerschneider', { foerderung: 3 })['Verarbeitet je Minute']).toBe('15');
    expect(werte('rotor', { maschine: 1 })).toEqual({ 'Verarbeitet je Minute': '37,5', 'Für ein volles Band': '2 Stück' });
  });
  it('Band und Brücke folgen dem Bandtempo', () => {
    expect(werte('band', { band: 3 })).toEqual({ 'Befördert je Minute': '120' });
    expect(werte('untergrund', { tunnel: 2 })).toEqual({ 'Befördert je Minute': '60', 'Überspringt höchstens': '2 Felder' });
  });
  it('Frontposten: Verbrauch', () => {
    expect(werte('posten', { frontTempo: 1 })['Verbraucht je Minute']).toBe('30');
  });
  it('Müllschlucker und Vortex haben keine Rate', () => {
    expect(raten('muell', ohne)).toEqual([]);
    expect(raten('vortex', ohne)).toEqual([]);
  });
});
