import { STUFEN } from '../config';
import { canon, parse } from './formen';

const KLASSISCHE = STUFEN.map((s) => parse(s.form));

/** Stufe 1..5 einer Ware unter den Zielen der Partie, 0 = wird weder an der Front noch im Vortex angenommen. */
export const stufeVon = (ware: number, ziele: readonly number[] = KLASSISCHE): number => {
  const c = canon(ware);
  return ziele.findIndex((z) => canon(z) === c) + 1;
};
