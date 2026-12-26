// Mischvorkommen: Formen, deren vier Viertel aus verschiedenen Elementen bestehen, auch leeren (Henning, 26.12.2026).
// Die Karte legt fest, welche Elemente zusammen vorkommen dürfen, die Partie lost die Viertel aus. Beide Seiten
// bekommen dieselbe Form. Der Stern bleibt rein, Farben bleiben Farben.
import { canon, parse } from './formen';
import { rng } from './rng';
import { Satz, stufenWaren } from './satz';

/** die Zeichen der sechs Mischfelder einer Karte */
export const MISCHZEICHEN = ['1', '2', '3', '4', '5', '6'] as const;
export type Mischzeichen = (typeof MISCHZEICHEN)[number];

/** K: erste Grundform (Kreis), Q: zweite (Quadrat), -: leeres Viertel. Mindestens zwei davon */
export const MISCH_ARTEN = ['KQ', 'KQ-', 'K-', 'Q-'] as const;
export type MischArt = (typeof MISCH_ARTEN)[number];
export const MISCH_STANDARD: readonly MischArt[] = ['KQ', 'KQ-', 'Q-', 'KQ', 'K-', 'KQ-'];

/**
 * Je Mischfeld eine Form dieser Partie. Jedes erlaubte Element kommt darin vor, und keine ist so wie eine Zielform:
 * die ließe sich sonst unbearbeitet liefern. K und Q tauschen mit den Grundformen der Partie ihre Stellen.
 */
export function zieheMisch(seed: number, satz: Satz, arten: readonly MischArt[] = MISCH_STANDARD): number[] {
  const zufall = rng(seed ^ 0x6d15);
  const ziele = new Set(stufenWaren(satz).map(canon)), schon = new Set<number>();
  const form = { K: satz.formen[0], Q: satz.formen[1] };
  return MISCHZEICHEN.map((_, i) => {
    const elemente = [...(arten[i] ?? MISCH_STANDARD[i])] as ('K' | 'Q' | '-')[];
    let folgen: string[][] = [[]];
    for (let v = 0; v < 4; v++) folgen = folgen.flatMap((f) => elemente.map((e) => [...f, e]));
    const waren = folgen.filter((f) => elemente.every((e) => e === '-' || f.includes(e)))
      .map((f) => parse(f.map((e) => (e === '-' ? '--' : `${form[e as 'K' | 'Q']}u`)).join('')))
      .filter((w) => w && !ziele.has(canon(w)));
    // möglichst lauter verschiedene
    const neu = waren.filter((w) => !schon.has(canon(w)));
    const wahl = neu.length ? neu : waren;
    const ware = wahl[Math.floor(zufall() * wahl.length)];
    schon.add(canon(ware));
    return ware;
  });
}
