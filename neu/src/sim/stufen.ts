import { STUFEN } from '../config';
import { canon, parse } from './formen';

const ZIELE = STUFEN.map((s) => canon(parse(s.form)));

/** Stufe 1..5 einer Ware, 0 = wird weder an der Front noch im Vortex angenommen. */
export const stufeVon = (ware: number): number => ZIELE.indexOf(canon(ware)) + 1;
