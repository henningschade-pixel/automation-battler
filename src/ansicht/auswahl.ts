// Mehrfachauswahl: auswählen, kopieren, drehen, spiegeln. Ohne Zeichnen, damit testbar.
import type { BauBild } from '../protokoll';
import { GEBAEUDE } from '../config';
import { Art, istQuadrat, W } from '../sim/raster';

export interface Teil { art: Art; x: number; y: number; dir: number; spiegel: boolean; filter?: number }
export interface Tunnel { x0: number; y0: number; x1: number; y1: number; dir: number; einDir: number }
/** Lagen relativ zur Mitte der Auswahl */
export interface Vorlage { teile: Teil[]; tunnel: Tunnel[] }

/** Eigene Gebäude, die das Rechteck zwischen a und b berühren. Ein Untergrund zählt mit beiden Schächten. */
export function waehleAus(bauten: BauBild[], a: [number, number], b: [number, number], p = 0): BauBild[] {
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])], [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  const drin = (f: number) => f % W >= x0 && f % W <= x1 && Math.floor(f / W) >= y0 && Math.floor(f / W) <= y1;
  const treffer = new Set(bauten.filter((q) => q.p === p && q.art !== 'vortex' && q.felder.some(drin)).map((q) => q.id));
  return bauten.filter((q) => treffer.has(q.id) || (q.art === 'untergrund' && treffer.has(q.partner)));
}

/** Felder auf der Strecke von a (ohne) nach b (mit): eine schnelle Mausbewegung überspringt so keines */
export function strecke(a: [number, number], b: [number, number]): [number, number][] {
  const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
  return Array.from({ length: n }, (_, i) => [a[0] + Math.round(((b[0] - a[0]) * (i + 1)) / n), a[1] + Math.round(((b[1] - a[1]) * (i + 1)) / n)]);
}

/** Auswahl nach einem Rechteck: neu (ersetzen), dazu (Umschalt links) oder weg (Umschalt rechts) */
export type Wahlart = 'neu' | 'dazu' | 'weg';
export function kombiniere(bisher: ReadonlySet<number>, gefunden: number[], art: Wahlart): Set<number> {
  if (art === 'neu') return new Set(gefunden);
  const out = new Set(bisher);
  for (const id of gefunden) art === 'dazu' ? out.add(id) : out.delete(id);
  return out;
}

/** Mitte der Auswahl: darauf beziehen sich die Lagen einer Vorlage */
export function mitte(auswahl: BauBild[]): [number, number] {
  const felder = auswahl.flatMap((b) => b.felder);
  const m = (w: number[]) => (w.length ? Math.floor((Math.min(...w) + Math.max(...w)) / 2) : 0);
  return [m(felder.map((f) => f % W)), m(felder.map((f) => Math.floor(f / W)))];
}

export function kopiere(auswahl: BauBild[]): Vorlage {
  const [mx, my] = mitte(auswahl);
  const teile = auswahl.filter((b) => b.art !== 'untergrund').map((b) => ({ art: b.art, x: b.x - mx, y: b.y - my, dir: b.dir, spiegel: b.spiegel, ...(b.art === 'filter' ? { filter: b.filter } : {}) }));
  const tunnel = auswahl.filter((b) => b.art === 'untergrund' && b.einstieg).flatMap((ein) => {
    const aus = auswahl.find((b) => b.id === ein.partner);
    return aus ? [{ x0: ein.x - mx, y0: ein.y - my, x1: aus.x - mx, y1: aus.y - my, dir: aus.dir, einDir: ein.dir }] : [];
  });
  return { teile, tunnel };
}

// Quadrate haben ihren Anker in der Ecke: nach dem Drehen oder Spiegeln wandert er auf die neue linke obere
const rand = (art: Art) => (istQuadrat(art) ? GEBAEUDE[art].breit - 1 : 0);
const minus = (n: number) => 0 - n; // ohne -0

/** 90° im Uhrzeigersinn um die Mitte */
export const drehe = (v: Vorlage): Vorlage => ({
  teile: v.teile.map((t) => ({ ...t, x: minus(t.y + rand(t.art)), y: t.x, dir: (t.dir + 1) % 4 })),
  tunnel: v.tunnel.map((t) => ({ x0: minus(t.y0), y0: t.x0, x1: minus(t.y1), y1: t.x1, dir: (t.dir + 1) % 4, einDir: (t.einDir + 1) % 4 })),
});

const kippe = (d: number) => (d % 2 ? d : 2 - d); // Ost und West tauschen

/** Links und rechts tauschen */
export const spiegle = (v: Vorlage): Vorlage => ({
  teile: v.teile.map((t) => ({ ...t, x: minus(t.x + rand(t.art)), dir: kippe(t.dir), spiegel: (GEBAEUDE[t.art].breit === 2 || t.art === 'filter') && !t.spiegel })),
  tunnel: v.tunnel.map((t) => ({ x0: minus(t.x0), y0: t.y0, x1: minus(t.x1), y1: t.y1, dir: kippe(t.dir), einDir: kippe(t.einDir) })),
});

/** die Anzeige, als wäre das Verschobene schon weg */
export const ohne = <B extends { id: number }>(bei: (x: number, y: number) => B | undefined, ids: ReadonlySet<number>) =>
  (x: number, y: number): B | undefined => { const b = bei(x, y); return b && ids.has(b.id) ? undefined : b; };

/** Verschieben: erst alles Gewählte abreißen, dann die Vorlage um (mx, my) wieder aufbauen */
export function versetzen(auswahl: BauBild[], v: Vorlage, mx: number, my: number, p: number) {
  return [
    ...auswahl.map((b) => ({ t: 'remove' as const, p, x: b.x, y: b.y })),
    ...v.teile.map((t) => ({ t: 'place' as const, p, ...t, x: mx + t.x, y: my + t.y })),
    ...v.tunnel.map((t) => ({ t: 'dig' as const, p, x0: mx + t.x0, y0: my + t.y0, x1: mx + t.x1, y1: my + t.y1, dir: t.dir, einDir: t.einDir })),
  ];
}
