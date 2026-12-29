// Filterfenster: eine Frage ("Was soll durchlaufen?"), Stufen vor Missionen, eigene Formen aus dem Editor.
import { describe, expect, it } from 'vitest';
import { editorForm, editorHtml, filterHtml, tippe, waehleWare } from '../src/ansicht/filterwahl';
import { parse } from '../src/sim/formen';
import { ZIELFORMEN } from '../src/sim/weiche';

const A = parse('CuCuCuCu'), B = parse('CuCu----'), M = parse('RrRrRrRr'), E = parse('SbSbSbSb');
const angebot = { stufen: [A, B], missionen: [M], eigene: [E] };
const waren = (html: string) => [...html.matchAll(/data-ware="(-?\d+)"/g)].map((t) => +t[1]);

describe('Auswahl, was durchläuft', () => {
  it('eine bestimmte Ware ersetzt „alle Zielformen“ und umgekehrt', () => {
    expect(waehleWare([ZIELFORMEN], A)).toEqual([A]);
    expect(waehleWare([A], B)).toEqual([A, B]);
    expect(waehleWare([A, B], A)).toEqual([B]);
    expect(waehleWare([A, B], ZIELFORMEN)).toEqual([ZIELFORMEN]);
  });

  it('bietet erst die Stufen an, dann die Missionen, dann eigene Formen, dann die Farben', () => {
    const html = filterHtml([A], angebot, false);
    expect(html).toContain('Was soll durchlaufen?');
    expect(waren(html)).toEqual([ZIELFORMEN, A, B, M, E, 1, 2, 3, 4, 5, 6]);
    expect(html).toMatch(new RegExp(`data-ware="${A}"[^>]*class="an"`));
    expect(html).toContain('data-tat="editor"');
    expect(html).toContain('nach rechts');
    expect(html).not.toContain('Seite wechseln'); // Henning, 29.12.
    expect(filterHtml([A], angebot, true)).toContain('nach links');
  });
});

describe('Formen-Editor', () => {
  it('setzt Viertel mit Grundelement und Farbe, nochmal tippen leert', () => {
    let ebenen = tippe([0], 0, 0, 1, 1);
    ebenen = tippe(ebenen, 0, 1, 2, 0);
    expect(editorForm(ebenen)).toBe(parse('CrRu----'));
    expect(editorForm(tippe(ebenen, 0, 0, 1, 1))).toBe(parse('--Ru----'));
    expect(editorForm(tippe(ebenen, 0, 0, 3, 2))).toBe(parse('SbRu----'));
  });

  it('stapelt mehrere Ebenen wie das Spiel: was in der Luft hängt, fällt', () => {
    const unten = tippe([0, 0], 0, 0, 1, 0);
    expect(editorForm(tippe(unten, 1, 0, 2, 3))).toBe(parse('Cu------:Ry------'));
    expect(editorForm(tippe(unten, 1, 2, 2, 3))).toBe(parse('Cu--Ry--'));
    expect(editorForm([0, 0])).toBe(0);
  });

  it('zeigt je Ebene vier Felder, höchstens drei Ebenen', () => {
    const html = editorHtml([0, 0], 1, 0);
    expect((html.match(/data-feld=/g) ?? []).length).toBe(8);
    expect(html).toContain('data-tat="ebene-neu"');
    expect(editorHtml([0, 0, 0], 1, 0)).toMatch(/data-tat="ebene-neu" disabled/);
    for (const name of ['Kreis', 'Quadrat', 'Stern', 'Rot', 'Blau', 'Gelb', 'Lila', 'Orange', 'Grün']) expect(html).toContain(name);
  });
});
