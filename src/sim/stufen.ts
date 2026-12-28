import { STUFEN } from '../config';
import { parse } from './formen';

const KLASSISCHE = STUFEN.map((s) => parse(s.form));

/** Stufe 1..5 einer Ware unter den Zielen der Partie, 0 = wird weder an der Front noch im Vortex angenommen. */
export const stufeVon = (ware: number, ziele: readonly number[] = KLASSISCHE): number => {
  // gedreht ist eine andere Form (wie in Shapez 2); was gedreht gleich aussieht, ist dieselbe Zahl
  return ziele.indexOf(ware) + 1;
};
