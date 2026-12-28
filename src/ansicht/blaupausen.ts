// Blaupausen: gespeicherte Ausschnitte einer Fabrik, im Browser gemerkt. Ohne Zeichnen, damit testbar.
import { GEBAEUDE } from '../config';
import { gueltigeWeiche, istEintrag } from '../sim/weiche';
import type { Teil, Tunnel, Vorlage } from './auswahl';

export interface Blaupause { name: string; vorlage: Vorlage }
export const SPEICHER = 'neu-blaupausen';
const NAME_LAENGE = 40;

const ganz = (...w: unknown[]) => w.every((n) => Number.isInteger(n));

function teil(t: Teil): Teil[] {
  if (!t || !Object.hasOwn(GEBAEUDE, t.art) || t.art === 'vortex' || t.art === 'untergrund' || !ganz(t.x, t.y, t.dir)) return [];
  return [{
    art: t.art, x: t.x, y: t.y, dir: ((t.dir % 4) + 4) % 4, spiegel: !!t.spiegel,
    ...(t.art === 'filter' ? { weiche: gueltigeWeiche(t.weiche, t.filter) } : {}),
    ...(t.art === 'extraktor' && istEintrag(t.filter) && t.filter ? { filter: t.filter } : {}),
  }];
}
const tunnel = (t: Tunnel): Tunnel[] => (t && ganz(t.x0, t.y0, t.x1, t.y1, t.dir, t.einDir) ? [{ x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, dir: t.dir, einDir: t.einDir }] : []);

/** auch was im Speicher steht, sind fremde Daten */
export function liesBlaupausen(text: string | null): Blaupause[] {
  try {
    const liste = JSON.parse(text ?? '') as Blaupause[];
    return liste.flatMap((b) => {
      if (!b || typeof b.name !== 'string' || !Array.isArray(b.vorlage?.teile) || !Array.isArray(b.vorlage.tunnel)) return [];
      const vorlage = { teile: b.vorlage.teile.flatMap(teil), tunnel: b.vorlage.tunnel.flatMap(tunnel) };
      return vorlage.teile.length + vorlage.tunnel.length ? [{ name: b.name.slice(0, NAME_LAENGE), vorlage }] : [];
    });
  } catch {
    return [];
  }
}

/** null: der Name ist leer oder gehört schon einer anderen */
export function benenneUm(liste: Blaupause[], i: number, name: string): Blaupause[] | null {
  const sauber = name.trim().slice(0, NAME_LAENGE);
  if (!sauber || !liste[i] || liste.some((b, j) => j !== i && b.name === sauber)) return null;
  return liste.map((b, j) => (j === i ? { ...b, name: sauber } : b));
}

/** neu vorn; ein vorhandener Name wird überschrieben */
export function merke(liste: Blaupause[], name: string, vorlage: Vorlage): Blaupause[] {
  let n = 1;
  while (!name.trim() && liste.some((b) => b.name === `Blaupause ${n}`)) n++;
  const sauber = name.trim().slice(0, NAME_LAENGE) || `Blaupause ${n}`;
  return [{ name: sauber, vorlage }, ...liste.filter((b) => b.name !== sauber)];
}
