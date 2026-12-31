// Aufgenommene Baugeräusche (Kenney, CC0, siehe public/klang/QUELLEN.txt). Bis eine Datei geladen ist
// oder wenn sie fehlt, klingt der synthetische Effekt aus klangsets.ts.
import type { DesignId } from './designs/art';

export const PROBEN_NAMEN = ['klick', 'bauen', 'posten', 'abriss', 'drehen', 'nein'] as const;
export type ProbenName = (typeof PROBEN_NAMEN)[number];
export interface Probe { datei: string; laut: number }

const LAUT: Record<ProbenName, number> = { klick: 0.16, bauen: 0.32, posten: 0.45, abriss: 0.3, drehen: 0.18, nein: 0.22 };
/** Dateien in der Reihenfolge von PROBEN_NAMEN */
const satz = (...dateien: string[]) =>
  Object.fromEntries(PROBEN_NAMEN.map((n, i) => [n, { datei: dateien[i], laut: LAUT[n] }])) as Record<ProbenName, Probe>;

export const PROBEN: Record<DesignId, Record<ProbenName, Probe>> = {
  spiel: satz('pluck_001', 'drop_002', 'impactPlank_medium_000', 'drop_004', 'switch_002', 'error_004'),
  natur: satz('impactWood_light_000', 'impactWood_medium_000', 'impactWood_heavy_000', 'footstep_grass_000', 'impactPlank_medium_002', 'impactSoft_heavy_000'),
  hightech: satz('click_002', 'maximize_006', 'maximize_003', 'minimize_006', 'switch_004', 'glitch_002'),
  technik: satz('tick_002', 'impactMetal_medium_000', 'impactBell_heavy_000', 'impactPlate_heavy_000', 'switch_001', 'impactTin_medium_000'),
  simpel: satz('select_001', 'impactGeneric_light_000', 'impactPunch_heavy_000', 'minimize_002', 'toggle_001', 'error_001'),
};

/** Musikstück je Design (Henning 31.12.: ruhig; vorerst überall dasselbe), läuft in Schleife (public/musik/, CC0). Fehlt die Datei, spielt die synthetische Musik. */
export const MUSIK: Record<DesignId, string> = {
  spiel: 'calm_track', natur: 'calm_track', hightech: 'calm_track', technik: 'calm_track', simpel: 'calm_track',
};
/** Verstärkung der auf -18 LUFS gebrachten Stücke */
export const MUSIK_LAUT = 0.6;

/** Anfang und Ende ohne die Stille, die beim MP3-Wandeln entsteht (Sekunden), damit die Schleife nicht stockt */
export function schleife(daten: Float32Array, rate: number): [number, number] {
  let a = 0, b = daten.length;
  while (a < b && Math.abs(daten[a]) < 0.001) a++;
  while (b > a && Math.abs(daten[b - 1]) < 0.001) b--;
  return b > a ? [a / rate, b / rate] : [0, daten.length / rate];
}
