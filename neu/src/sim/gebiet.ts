// Druck, Zonen, Sieg. Rechnet nur mit ganzen Zahlen.
import { FRONTPOSTEN, FRONTPOSTEN_TAKT, GEBIET, STUFEN, TICKS_PRO_SEKUNDE, VORTEX_DRUCK } from '../config';
import { W, ZH, ZW } from './raster';

export { ZH, ZW };
import type { Bau, Sim } from './sim';

export const zoneVon = (f: number) => Math.floor(Math.floor(f / W) / GEBIET.zone) * ZW + Math.floor((f % W) / GEBIET.zone);
/** Mittelpunkt einer Zone bzw. eines 3×3-Gebäudes in Feldern (Index des mittleren Feldes) */
const zonenMitte = (z: number): [number, number] => [(z % ZW) * GEBIET.zone + 1, Math.floor(z / ZW) * GEBIET.zone + 1];
const bauMitte = (b: Bau): [number, number] => [b.x + 1, b.y + 1];

export class Gebiet {
  wert = new Array<number>(ZW * ZH).fill(0);
  herr = new Array<number>(ZW * ZH).fill(0); // 0 niemand, 1 Seite 0, 2 Seite 1

  besitzer(f: number) {
    return this.herr[zoneVon(f)];
  }

  /** Startgebiet rund um den Vortex */
  start(vortex: Bau, p: number) {
    const [x, y] = bauMitte(vortex), r = GEBIET.startRadius;
    for (let z = 0; z < ZW * ZH; z++) {
      const [a, b] = zonenMitte(z);
      if ((a - x) ** 2 + (b - y) ** 2 > r * r) continue;
      this.wert[z] = p ? -GEBIET.max : GEBIET.max;
      this.herr[z] = p + 1;
    }
  }

  anteile(): [number, number] {
    return [1, 2].map((p) => this.herr.filter((h) => h === p).length) as [number, number];
  }
}

/** exp(-d / reichweite) in 16-Bit-Festkomma je Zehntelfeld. Der Faktor wird einmal gerundet, dann nur multipliziert. */
const TABELLEN = new Map<number, number[]>();
export function falloff(reichweite: number): number[] {
  let t = TABELLEN.get(reichweite);
  if (t) return t;
  const q = Math.round(Math.exp(-1 / (10 * reichweite)) * 16777216) / 16777216;
  t = [];
  for (let f = 1; Math.round(f * 65536) > 0; f *= q) t.push(Math.round(f * 65536));
  TABELLEN.set(reichweite, t);
  return t;
}

function isqrt(n: number) {
  let x = Math.floor(Math.sqrt(n));
  while (x * x > n) x--;
  while ((x + 1) * (x + 1) <= n) x++;
  return x;
}
/** Überproportionaler Druck: P * sqrt(P / 100), damit sich Konzentration lohnt */
const wucht = (p: number) => (p > 0 ? Math.trunc((p * isqrt(p * 100)) / 100) : 0);

/** Druck eines Gebäudes in seiner Mitte (mal 10) und seine Reichweite */
export function druckVon(s: Sim, b: Bau): [number, number] {
  if (b.art === 'vortex') return [VORTEX_DRUCK.staerke * 10, VORTEX_DRUCK.reichweite];
  if (b.art !== 'posten' || !b.schub) return [0, FRONTPOSTEN.reichweite];
  return [Math.trunc((FRONTPOSTEN.staerke * 10 * b.schub * b.aufbau) / (1000 * FRONTPOSTEN.aufbau)), FRONTPOSTEN.reichweite];
}

/** Frontposten verbrauchen Formen; die beste zuerst */
export function postenSchritt(s: Sim) {
  for (const b of s.bauten.values()) {
    if (b.art !== 'posten') continue;
    const tempo = s.seiten[b.p].forschung.frontTempo;
    if (b.brennt > 0) b.brennt--;
    if (!b.brennt) {
      let stufe = b.uebung;
      if (!stufe && b.vorrat.length) {
        stufe = Math.max(...b.vorrat);
        b.vorrat.splice(b.vorrat.indexOf(stufe), 1);
      }
      b.kraft = stufe ? STUFEN[stufe - 1].druck : 0;
      if (stufe) b.brennt = FRONTPOSTEN_TAKT[tempo];
    }
    if (b.kraft && b.aufbau < FRONTPOSTEN.aufbau) b.aufbau++;
    // wer doppelt so schnell verbraucht, drückt doppelt so stark
    const ziel = Math.trunc((1000 * b.kraft * FRONTPOSTEN_TAKT[0]) / FRONTPOSTEN_TAKT[tempo]);
    // ausgebautes Tempo ohne genug Nachschub liefe stoßweise: geglättet zählt nur, was wirklich verbraucht wird
    b.schub += tempo ? Math.trunc((ziel - b.schub) / 32) : ziel - b.schub;
  }
}

export function gebietSchritt(s: Sim) {
  const g = s.gebiet;
  // einmal lesen: in den Schleifen zählt jeder Zugriff
  const zonen = ZW * ZH, mitten = Array.from({ length: zonen }, (_, z) => zonenMitte(z));
  const druck = [new Array<number>(zonen).fill(0), new Array<number>(zonen).fill(0)];
  for (const b of s.bauten.values()) {
    if (b.art !== 'vortex' && b.art !== 'posten') continue;
    const [staerke, reichweite] = druckVon(s, b);
    if (!staerke) continue;
    const tabelle = falloff(reichweite), [x, y] = bauMitte(b);
    for (let z = 0; z < zonen; z++) {
      const [a, c] = mitten[z];
      const d = isqrt(100 * ((a - x) ** 2 + (c - y) ** 2)); // in Zehntelfeldern
      if (d < tabelle.length) druck[b.p][z] += Math.trunc((staerke * tabelle[d]) / 65536);
    }
  }
  let gewechselt = false;
  for (let z = 0; z < zonen; z++) {
    const herr = g.herr[z];
    const zaehlt = (p: number) => (herr === p + 1 ? Math.trunc((druck[p][z] * GEBIET.verteidigung) / 100) : druck[p][z]);
    const netto = wucht(zaehlt(0)) - wucht(zaehlt(1));
    const wert = Math.max(-GEBIET.max, Math.min(GEBIET.max, g.wert[z] + Math.trunc(netto / 10)));
    g.wert[z] = wert;
    const neu = wert >= GEBIET.kritisch ? 1 : wert <= -GEBIET.kritisch ? 2 : herr;
    if (neu !== herr) {
      g.herr[z] = neu;
      gewechselt = true;
    }
  }
  if (gewechselt) verliere(s);
  entscheide(s);
}

/** Gebäude auf verlorenem Gebiet verschwinden */
function verliere(s: Sim) {
  for (const b of [...s.bauten.values()]) {
    if (b.art === 'vortex' || !s.bauten.has(b.id)) continue;
    if (b.felder.some((f) => s.gebiet.besitzer(f) === 2 - b.p)) s.entferne(b);
  }
}

function entscheide(s: Sim) {
  const gefallen = [0, 1].map((p) => s.gebiet.besitzer(s.vortex(p).felder[0]) !== p + 1);
  if (gefallen[0] || gefallen[1]) {
    s.sieger = gefallen[0] && gefallen[1] ? 2 : gefallen[0] ? 1 : 0;
    s.grund = 'vortex';
    return;
  }
  const { art, wert } = s.sieg;
  const [a, b] = s.gebiet.anteile();
  const am = art === 'zeit' && s.tick >= wert * 60 * TICKS_PRO_SEKUNDE;
  const erreicht = art === 'gebiet' && Math.max(a, b) * 100 >= wert * ZW * ZH;
  if (am || erreicht) {
    s.sieger = a > b ? 0 : b > a ? 1 : 2;
    s.grund = am ? 'zeit' : 'gebiet';
  }
}
