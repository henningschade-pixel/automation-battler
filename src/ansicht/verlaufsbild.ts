// Verlauf der Partie als Bild: je Größe ein eigenes Feld mit eigener Skala, gemeinsame Zeitachse.
import { TICKS_PRO_SEKUNDE } from '../config';
import type { Erfolg, Messpunkt } from '../statistik';

export const GROESSEN = [
  { was: 'punkte', name: 'Forschungspunkte', zusatz: 'insgesamt verdient' },
  { was: 'druck', name: 'Druck', zusatz: 'alle Frontposten' },
  { was: 'zonen', name: 'Territorium', zusatz: '% der Karte' },
] as const;
export type Groesse = (typeof GROESSEN)[number]['was'];

export interface Bilddaten {
  punkte: Messpunkt[];
  missionen: Erfolg[];
  teams: { t: number; farbe: string }[];
  felder: number; // Zonen auf der Karte
  an: Record<Groesse, boolean>;
}

/** Zeichenfläche: links Platz für die Skala */
export const BILD = { breite: 600, hoehe: 120, links: 44, rechts: 8, oben: 16, unten: 6 };

export const zeit = (tick: number) => { const s = Math.round(tick / TICKS_PRO_SEKUNDE); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const zahl = (n: number) => (n >= 10 || Number.isInteger(n) ? String(Math.round(n)) : n.toFixed(1).replace('.', ','));
export const wert = (p: Messpunkt, was: Groesse, t: number, felder: number) => (was === 'zonen' ? (100 * p.zonen[t]) / felder : p[was][t]);

/** der Messpunkt, der dem Anteil a (0..1) der Spielzeit am nächsten liegt */
export function werteBei(punkte: Messpunkt[], a: number): Messpunkt | undefined {
  const ziel = a * (punkte[punkte.length - 1]?.tick ?? 0);
  return punkte.reduce<Messpunkt | undefined>((best, p) => (!best || Math.abs(p.tick - ziel) < Math.abs(best.tick - ziel) ? p : best), undefined);
}

/** eine runde Obergrenze für die Skala */
function rund(n: number) {
  let s = 1;
  while (10 * s < n) s *= 10;
  return [1, 2, 4, 5, 10].map((f) => f * s).find((x) => x >= n)!;
}

export function verlaufsBild({ punkte, missionen, teams, felder, an }: Bilddaten): string {
  const { breite, hoehe, links, rechts, oben, unten } = BILD;
  const ende = punkte[punkte.length - 1]?.tick || 1;
  const x = (tick: number) => (links + ((breite - links - rechts) * tick) / ende).toFixed(1);
  return GROESSEN.filter((g) => an[g.was]).map(({ was, name, zusatz }) => {
    const max = rund(Math.max(1, ...punkte.flatMap((p) => teams.map(({ t }) => wert(p, was, t, felder)))));
    const y = (v: number) => (hoehe - unten - ((hoehe - unten - oben) * v) / max).toFixed(1);
    const raster = [0, 0.5, 1].map((a) => `<line class="raster" x1="${links}" x2="${breite - rechts}" y1="${y(a * max)}" y2="${y(a * max)}"/><text x="${links - 6}" y="${Number(y(a * max)) + 4}" text-anchor="end">${zahl(a * max)}</text>`).join('');
    const marken = missionen.map((m) => {
      const farbe = teams.find(({ t }) => t === m.team)?.farbe ?? '#fff';
      return `<line class="mission" x1="${x(m.tick)}" x2="${x(m.tick)}" y1="${oben - 4}" y2="${hoehe - unten}" stroke="${farbe}"/><text x="${x(m.tick)}" y="${oben - 6}" text-anchor="middle" style="fill:${farbe}">M${m.nr + 1}</text>`;
    }).join('');
    const linien = teams.map(({ t, farbe }) => `<polyline fill="none" stroke="${farbe}" stroke-width="2" stroke-linejoin="round" points="${punkte.map((p) => `${x(p.tick)},${y(wert(p, was, t, felder))}`).join(' ')}"/>`).join('');
    return `<figure><figcaption><b>${name}</b> <small>${zusatz}</small></figcaption><svg viewBox="0 0 ${breite} ${hoehe}" data-was="${was}">${raster}${marken}${linien}<line class="zeiger" y1="${oben}" y2="${hoehe - unten}" x1="-9" x2="-9"/></svg></figure>`;
  }).join('');
}
