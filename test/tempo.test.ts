import { describe, expect, it } from 'vitest';
import { TempoRegel } from '../src/net/tempo';

describe('Tempo im Raum', () => {
  it('beschleunigt erst, wenn alle anderen zustimmen', () => {
    const t = new TempoRegel(1);
    expect(t.wunsch(4, 'a', ['b', 'c'])).toBe('gefragt');
    expect(t.tempo).toBe(1);
    const nr = t.antrag!.nr;
    expect(t.antwort(nr, 'b', true)).toBe('wartet');
    expect(t.antwort(nr, 'b', true)).toBe('nichts');
    expect(t.antwort(nr, 'c', true)).toBe('gilt');
    expect(t.tempo).toBe(4);
    expect(t.antrag).toBeNull();
  });

  it('pausiert und setzt fort nur mit Zustimmung', () => {
    const t = new TempoRegel(2);
    expect(t.wunsch(0, 'a', ['b'])).toBe('gefragt');
    expect(t.tempo).toBe(2);
    t.antwort(t.antrag!.nr, 'b', true);
    expect(t.tempo).toBe(0);
    expect(t.wunsch(1, 'a', ['b'])).toBe('gefragt');
    expect(t.tempo).toBe(0);
  });

  it('verlangsamt sofort und verwirft die offene Frage', () => {
    const t = new TempoRegel(8);
    t.wunsch(16, 'a', ['b']);
    const nr = t.antrag!.nr;
    expect(t.wunsch(2, 'b', ['a'])).toBe('gilt');
    expect(t.tempo).toBe(2);
    expect(t.antwort(nr, 'b', true)).toBe('nichts');
    expect(t.tempo).toBe(2);
  });

  it('Ablehnen und Zurückziehen lassen das Tempo stehen', () => {
    const t = new TempoRegel(1);
    t.wunsch(2, 'a', ['b']);
    expect(t.antwort(t.antrag!.nr, 'b', false)).toBe('abgelehnt');
    t.wunsch(2, 'a', ['b']);
    expect(t.antwort(t.antrag!.nr, 'fremd', false)).toBe('nichts');
    expect(t.antwort(t.antrag!.nr, 'a', true)).toBe('nichts');
    expect(t.antwort(t.antrag!.nr, 'a', false)).toBe('zurueck');
    t.wunsch(2, 'a', ['b']);
    expect(t.wunsch(1, 'a', ['b'])).toBe('zurueck');
    expect(t.tempo).toBe(1);
  });

  it('nimmt nur eine offene Frage an; derselbe Wunsch zählt als Ja', () => {
    const t = new TempoRegel(1);
    t.wunsch(4, 'a', ['b']);
    expect(t.wunsch(0, 'b', ['a'])).toBe('belegt');
    expect(t.wunsch(4, 'b', ['a'])).toBe('gilt');
    expect(t.tempo).toBe(4);
  });

  it('gilt sofort ohne anderen Menschen', () => {
    const t = new TempoRegel(1);
    expect(t.wunsch(16, 'a', [])).toBe('gilt');
    expect(t.tempo).toBe(16);
  });
});
