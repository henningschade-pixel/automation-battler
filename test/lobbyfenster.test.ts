import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { siegAus } from '../src/ansicht/menue';
import { zeichneLobby } from '../src/ansicht/lobby';
import { beitreten, neueLobby } from '../src/net/lobby';
import { KARTE, KARTE4 } from '../src/config';

// ohne Browser: das Fenster wird nur als Text geprüft
const stumm = { addEventListener() {}, isConnected: true, textContent: '' };
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', { getElementById: () => ({ querySelector: () => stumm, querySelectorAll: () => [] }) });
  vi.stubGlobal('location', new URL('https://spiel.test/'));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const zeichne = (host: boolean, um: Partial<Parameters<typeof zeichneLobby>[2]> = {}, spieler = 2) => {
  const lobby = neueLobby('Anna', 'a');
  if (spieler === 4) {
    lobby.modus = 'teams';
    for (const p of lobby.plaetze) if (p.art === 'zu') p.art = 'offen';
    ['b', 'c', 'd'].forEach((k) => beitreten(lobby, k, k));
  }
  lobby.regel = 'Regel des Gastgebers.';
  let html = '';
  zeichneLobby(
    { lobby, host, code: 'abcde', platz: host ? 0 : 1, name: 'Anna', gaeste: new Map([['x', 'b']]), room: null } as never,
    (_t, h) => { html = h ?? ''; },
    { sieg: { art: 'zeit', wert: 40 }, waehleSieg() {}, raten: '', toast() {}, zurueck() {}, neu() {}, ...um },
  );
  return html;
};

describe('Siegbedingung in der Lobby', () => {
  it('der Gastgeber wählt Art und Wert direkt in der Lobby, auch Capture', () => {
    const html = zeichne(true);
    for (const art of ['zeit', 'gebiet', 'capture', 'zerstoerung']) expect(html).toContain(`name="sieg" value="${art}"`);
    expect(html).toContain('name="wert" value="40" checked');
  });
  it('bei Capture stehen die Punkte der Karte dieser Aufstellung zur Wahl', () => {
    const punkte = (html: string) => html.match(/name="wert"/g)?.length;
    expect(punkte(zeichne(true, { sieg: { art: 'capture', wert: 0 } }))).toBe(KARTE.punkte.length * 2);
    expect(punkte(zeichne(true, { sieg: { art: 'capture', wert: 0 } }, 4))).toBe(KARTE4.punkte.length * 4);
  });
  it('Mitspieler wählen nicht, sehen aber die Regel des Gastgebers', () => {
    const html = zeichne(false);
    expect(html).not.toContain('name="sieg"');
    expect(html).toContain('Regel des Gastgebers.');
  });
  it('ein Wechsel der Art setzt ihren üblichen Wert, ein Wert behält die Art', () => {
    expect(siegAus({ art: 'zeit', wert: 40 }, 'sieg', 'gebiet')).toEqual({ art: 'gebiet', wert: 60 });
    expect(siegAus({ art: 'capture', wert: 0 }, 'wert', '3')).toEqual({ art: 'capture', wert: 3 });
  });
});
