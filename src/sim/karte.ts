import { GEBAEUDE, GEBIET, KARTE, KARTE4, STARTFARBE } from '../config';
import { feld, H, W } from './raster';
import { rng } from './rng';
import { KLASSISCH, Satz, vorkommenWare } from './satz';

// die Einträge der Karte benennen Stellen; was dort liegt, sagt der Satz der Partie
const STELLE = { CuCuCuCu: 'kreis', RuRuRuRu: 'quadrat', SuSuSuSu: 'stern', rot: 'rot', blau: 'blau', gruen: 'gruen' } as const;

/** (x, y) und seine Gegenstücke: bei zwei Spielern um 180° gedreht, sonst um je 90° (dafür ist die Karte quadratisch) */
export function drehbilder(spieler: number, x: number, y: number): [number, number][] {
  return spieler <= 2 ? [[x, y], [W - 1 - x, H - 1 - y]] : [[x, y], [W - 1 - y, x], [W - 1 - x, H - 1 - y], [y, H - 1 - x]];
}
export const vorlageFuer = (spieler: number) => (spieler <= 2 ? KARTE : KARTE4);

/** Vorkommen je Feld (Ware oder 0), drehsymmetrisch. Der Startwert franst nur die Ränder aus. */
export function vorkommenKarte(seed: number, satz: Satz = KLASSISCH, spieler = 2): number[] {
  const zufall = rng(seed);
  const out = new Array<number>(W * H).fill(0);
  for (const v of vorlageFuer(spieler).vorkommen) {
    const w = vorkommenWare(satz, STELLE[v.ware]), r = Math.ceil(v.r);
    for (let y = v.y - r; y <= v.y + r; y++)
      for (let x = v.x - r; x <= v.x + r; x++) {
        const d2 = (x - v.x) ** 2 + (y - v.y) ** 2;
        // kleine Vorkommen bleiben ganz: dort zählt jedes Feld
        if (d2 > v.r * v.r || (v.r > 2 && d2 >= (v.r - 1) ** 2 && zufall() >= 0.7)) continue;
        for (const [a, b] of drehbilder(spieler, x, y)) out[feld(a, b)] = w;
      }
  }
  return out;
}

/** linke obere Ecken der Türme, drehsymmetrisch: gedreht wird die Mitte */
export function turmLagen(spieler = 2): [number, number][] {
  return vorlageFuer(spieler).tuerme.flatMap((t) => drehbilder(spieler, t.x + 1, t.y + 1).map(([x, y]): [number, number] => [x - 1, y - 1]));
}

/** 1 = Loch, drehsymmetrisch */
export function lochKarte(spieler = 2): Uint8Array {
  const out = new Uint8Array(W * H);
  for (const l of vorlageFuer(spieler).loecher)
    for (let y = l.y; y < l.y + l.h; y++)
      for (let x = l.x; x < l.x + l.b; x++) for (const [a, b] of drehbilder(spieler, x, y)) out[feld(a, b)] = 1;
  return out;
}

/**
 * Kommt die Farbe schon zu Beginn, braucht jede Basis sie in ihrem Startgebiet: wo sie fehlt, kommt ein kleines
 * Vorkommen dazu, auf einem freien Fleck in Richtung des großen. bilder: die Gegenstücke eines Felds nach der
 * Symmetrie der Karte. false, wenn irgendwo kein Platz ist.
 */
export function startFarbe(
  vorkommen: number[], loch: ArrayLike<number>, lagen: readonly [number, number][], ware: number,
  bilder: (x: number, y: number) => [number, number][],
): boolean {
  const { radius: r, abstand } = STARTFARBE, n = GEBAEUDE.vortex.breit >> 1;
  const mitte = (k: number) => Math.floor(k / GEBIET.zone) * GEBIET.zone + 1;
  const gross = vorkommen.flatMap((w, f) => (w === ware ? [[f % W, Math.floor(f / W)]] : []));
  const stueck: [number, number][] = [];
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) stueck.push([i, j]);
  for (const [vx, vy] of lagen) {
    const cx = vx + n, cy = vy + n;
    const imStart = (x: number, y: number) => (mitte(x) - cx) ** 2 + (mitte(y) - cy) ** 2 <= GEBIET.startRadius ** 2;
    if (gross.some(([x, y]) => imStart(x, y))) continue;
    // ringsum zwei Felder Luft, damit Bänder vorbeikommen
    const frei = (x: number, y: number) => {
      for (let j = -r - 2; j <= r + 2; j++)
        for (let i = -r - 2; i <= r + 2; i++) {
          const a = x + i, b = y + j;
          if (a < 0 || b < 0 || a >= W || b >= H || loch[feld(a, b)] || vorkommen[feld(a, b)]) return false;
        }
      return true;
    };
    let beste: [number, number] | null = null, wert = Infinity;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
        if (d < abstand - 4 || d > abstand + 4 || !stueck.every(([i, j]) => imStart(x + i, y + j)) || !frei(x, y)) continue;
        const ziel = Math.min(...gross.map(([a, b]) => Math.sqrt((a - x) ** 2 + (b - y) ** 2)));
        if (ziel < wert) beste = [x, y], wert = ziel;
      }
    if (!beste) return false;
    for (const [i, j] of stueck) for (const [a, b] of bilder(beste[0] + i, beste[1] + j)) vorkommen[feld(a, b)] = ware;
    gross.push(...bilder(...beste));
  }
  return true;
}
