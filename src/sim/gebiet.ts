// Druck, Zonen, Sieg. Rechnet nur mit ganzen Zahlen.
import { FRONTPOSTEN, FRONTPOSTEN_REICHWEITE, FRONTPOSTEN_TAKT, GEBIET, MAX_SPIELER, STUFEN, TICKS_PRO_SEKUNDE, TURM, UEBERNAHME, VORTEX_DRUCK } from '../config';
import { W, ZH, ZW } from './raster';

export { ZH, ZW };
import { Bau, Sim, UNENTSCHIEDEN } from './sim';

export const zoneVon = (f: number) => Math.floor(Math.floor(f / W) / GEBIET.zone) * ZW + Math.floor((f % W) / GEBIET.zone);
/** Mittelpunkt einer Zone bzw. eines 3×3-Gebäudes in Feldern (Index des mittleren Feldes) */
const zonenMitte = (z: number): [number, number] => [(z % ZW) * GEBIET.zone + 1, Math.floor(z / ZW) * GEBIET.zone + 1];
const bauMitte = (b: Bau): [number, number] => [b.x + 1, b.y + 1];

/** die Zone, die ein Turm oder Siegpunkt füllt */
export const turmZone = ([x, y]: readonly [number, number]) => zoneVon(y * W + x);

/** Gebiet gehört Teams, nicht einzelnen Spielern */
export class Gebiet {
  wert = new Array<number>(ZW * ZH).fill(0); // wie fest der Anspruch ist, 0 bis GEBIET.max
  anspruch = new Array<number>(ZW * ZH).fill(0); // Team + 1, das gerade an der Zone baut
  herr = new Array<number>(ZW * ZH).fill(0); // 0 niemand, sonst Team + 1

  private startNah = new Array<number>(ZW * ZH).fill(Infinity);

  besitzer(f: number) {
    return this.herr[zoneVon(f)];
  }

  /** Startgebiet rund um den Vortex */
  start(vortex: Bau, team: number) {
    const [x, y] = bauMitte(vortex), r = GEBIET.startRadius;
    for (let z = 0; z < ZW * ZH; z++) {
      const [a, b] = zonenMitte(z);
      const d2 = (a - x) ** 2 + (b - y) ** 2;
      // liegen Vortexe dicht beieinander (eigene Karten), gehört die Zone dem näheren, bei Gleichstand keinem
      if (d2 > r * r || d2 > this.startNah[z]) continue;
      const streit = d2 === this.startNah[z] && this.herr[z] !== team + 1;
      this.startNah[z] = d2;
      this.wert[z] = streit ? 0 : GEBIET.max;
      this.anspruch[z] = this.herr[z] = streit ? 0 : team + 1;
    }
  }

  /** Zonen je Team */
  anteile(): number[] {
    const out = new Array<number>(MAX_SPIELER).fill(0);
    for (const h of this.herr) if (h) out[h - 1]++;
    return out;
  }
}

/** invers-quadratischer Abfall: staerke * halbwert² / (halbwert² + d²), d2 = Abstand² in Feldern. Nur ganze Zahlen */
export const abfall = (staerke: number, halbwert: number, d2: number) => Math.trunc((staerke * halbwert * halbwert) / (halbwert * halbwert + d2));

function isqrt(n: number) {
  let x = Math.floor(Math.sqrt(n));
  while (x * x > n) x--;
  while ((x + 1) * (x + 1) <= n) x++;
  return x;
}
/** Überproportionaler Druck: P * sqrt(P / 100), damit sich Konzentration lohnt */
const wucht = (p: number) => (p > 0 ? Math.trunc((p * isqrt(p * 100)) / 100) : 0);

/** Druck eines Gebäudes in seiner Mitte (mal 10) und sein Halbwertsabstand */
export function druckVon(s: Sim, b: Bau): [number, number] {
  if (b.art === 'vortex' && !s.lebt[b.p]) return [0, VORTEX_DRUCK.halbwert];
  if (b.art === 'vortex') return [VORTEX_DRUCK.staerke * 10, VORTEX_DRUCK.halbwert];
  if (b.art !== 'posten' || !b.schub) return [0, FRONTPOSTEN.halbwert];
  return [Math.trunc((FRONTPOSTEN.staerke * 10 * b.schub * b.aufbau) / (1000 * FRONTPOSTEN.aufbau)), FRONTPOSTEN.halbwert];
}

/** Frontposten verbrauchen Formen; die beste zuerst */
export function postenSchritt(s: Sim) {
  for (const b of s.bauten.values()) {
    if (b.art !== 'posten') continue;
    const tempo = s.seiten[b.p].forschung.frontTempo;
    // mit Boost verbraucht der Posten schneller und drückt entsprechend stärker (Henning: Durchbrüche)
    const takt = Math.floor((FRONTPOSTEN_TAKT[tempo] * 100) / (100 + s.plus(b.p)));
    if (b.brennt > 0) b.brennt--;
    if (!b.brennt) {
      let stufe = b.uebung;
      if (!stufe && b.vorrat.length) {
        stufe = Math.max(...b.vorrat);
        b.vorrat.splice(b.vorrat.indexOf(stufe), 1);
      }
      b.kraft = stufe ? STUFEN[stufe - 1].wert : 0;
      if (stufe) b.brennt = takt, b.reich = FRONTPOSTEN_REICHWEITE[stufe - 1];
    }
    if (b.kraft && b.aufbau < FRONTPOSTEN.aufbau) b.aufbau = Math.min(FRONTPOSTEN.aufbau, b.aufbau + s.zaehltakte(b.p));
    // wer doppelt so schnell verbraucht, drückt doppelt so stark
    const ziel = Math.trunc((1000 * b.kraft * FRONTPOSTEN_TAKT[0]) / takt);
    // ausgebautes Tempo ohne genug Nachschub liefe stoßweise: geglättet zählt nur, was wirklich verbraucht wird
    b.schub += tempo ? Math.trunc((ziel - b.schub) / 32) : ziel - b.schub;
  }
}

export function gebietSchritt(s: Sim) {
  const g = s.gebiet;
  // einmal lesen: in den Schleifen zählt jeder Zugriff
  const zonen = ZW * ZH, mitten = Array.from({ length: zonen }, (_, z) => zonenMitte(z));
  const teams = [...new Set(s.teams)].sort();
  const druck = Array.from({ length: MAX_SPIELER }, () => new Array<number>(zonen).fill(0));
  for (const b of s.bauten.values()) {
    if (b.art !== 'vortex' && b.art !== 'posten') continue;
    const [staerke, halbwert] = druckVon(s, b);
    if (!staerke) continue;
    const [x, y] = bauMitte(b), eigener = druck[s.teams[b.p]];
    const grenze = b.art === 'posten' ? b.reich * b.reich : Infinity;
    for (let z = 0; z < zonen; z++) {
      const [a, c] = mitten[z];
      const d2 = (a - x) ** 2 + (c - y) ** 2;
      if (d2 <= grenze) eigener[z] += abfall(staerke, halbwert, d2);
    }
  }
  // Türme: wer ihn übernommen hat, lässt von fremdem Druck im Umkreis nur einen Teil durch
  const gedaempft = teams.map(() => new Uint8Array(zonen));
  for (const { art, x: tx, y: ty, herr } of s.staetten) {
    if (art !== 'turm' || !herr) continue;
    const [x, y] = mitten[turmZone([tx, ty])];
    for (let z = 0; z < zonen; z++) {
      const [a, c] = mitten[z];
      if ((a - x) ** 2 + (c - y) ** 2 > TURM.radius ** 2) continue;
      teams.forEach((t, i) => { if (t !== herr - 1) gedaempft[i][z] = 1; });
    }
  }
  teams.forEach((t, i) => {
    for (let z = 0; z < zonen; z++) if (gedaempft[i][z]) druck[t][z] = Math.trunc((druck[t][z] * TURM.rest) / 100);
  });
  let gewechselt = false;
  for (let z = 0; z < zonen; z++) {
    const herr = g.herr[z];
    // das stärkste Team gegen das zweitstärkste: Verbündete zählen zusammen
    let vorn = 0, erster = 0, zweiter = 0;
    for (const t of teams) {
      const w = wucht(herr === t + 1 ? Math.trunc((druck[t][z] * GEBIET.verteidigung) / 100) : druck[t][z]);
      if (w > erster) zweiter = erster, erster = w, vorn = t + 1;
      else if (w > zweiter) zweiter = w;
    }
    const zug = Math.trunc((erster - zweiter) / 10);
    if (zug) {
      if (g.anspruch[z] === vorn) g.wert[z] = Math.min(GEBIET.max, g.wert[z] + zug);
      else if (g.wert[z] >= zug) g.wert[z] -= zug; // erst den fremden Anspruch abbauen
      else {
        g.wert[z] = Math.min(GEBIET.max, zug - g.wert[z]);
        g.anspruch[z] = vorn;
      }
    }
    if (g.wert[z] >= GEBIET.kritisch && g.anspruch[z] && g.anspruch[z] !== herr) {
      g.herr[z] = g.anspruch[z];
      gewechselt = true;
    }
  }
  if (gewechselt) verliere(s);
  uebernimm(s);
  entscheide(s);
}

/** Türme und Siegpunkte: wem die Zone lange genug gehört, dem gehört danach das Gebäude */
function uebernimm(s: Sim) {
  for (const q of s.staetten) {
    const herr = s.gebiet.herr[turmZone([q.x, q.y])];
    if (herr && herr !== q.herr) {
      if (q.anspruch !== herr) q.anspruch = herr, q.zeit = 0; // jeder beginnt von vorn
      q.zeit += GEBIET.alle;
      if (q.zeit >= UEBERNAHME.dauer) q.herr = herr, q.anspruch = q.zeit = 0;
    } else if (q.anspruch) {
      q.zeit = Math.max(0, q.zeit - GEBIET.alle);
      if (!q.zeit) q.anspruch = 0;
    }
  }
}

/** Gebäude auf verlorenem Gebiet verschwinden */
function verliere(s: Sim) {
  for (const b of [...s.bauten.values()]) {
    if (b.art === 'vortex' || !s.bauten.has(b.id)) continue;
    const eigen = s.teams[b.p] + 1;
    if (b.felder.some((f) => { const h = s.gebiet.besitzer(f); return h && h !== eigen; })) s.entferne(b);
  }
}

/** Wer seinen Vortex verliert, scheidet aus: Gebäude weg, ohne Mitspieler im Team auch das Gebiet */
function scheideAus(s: Sim, p: number) {
  s.lebt[p] = false;
  s.stand++;
  for (const b of [...s.bauten.values()]) if (b.p === p && b.art !== 'vortex' && s.bauten.has(b.id)) s.entferne(b);
  const team = s.teams[p];
  if (s.teams.some((t, q) => t === team && s.lebt[q])) return;
  const g = s.gebiet;
  for (let z = 0; z < g.herr.length; z++) {
    if (g.herr[z] === team + 1) g.herr[z] = 0;
    if (g.anspruch[z] === team + 1) g.wert[z] = g.anspruch[z] = 0;
  }
  for (const q of s.staetten) {
    if (q.herr === team + 1) q.herr = 0;
    if (q.anspruch === team + 1) q.anspruch = q.zeit = 0;
  }
}

function entscheide(s: Sim) {
  const gefallen = s.teams.map((_, p) => p).filter((p) => s.lebt[p] && s.gebiet.besitzer(s.vortex(p).felder[0]) !== s.teams[p] + 1);
  if (gefallen.length) {
    for (const p of gefallen) scheideAus(s, p);
    const uebrig = [...new Set(s.teams.filter((_, p) => s.lebt[p]))];
    if (uebrig.length <= 1) {
      s.sieger = uebrig[0] ?? UNENTSCHIEDEN;
      s.grund = 'vortex';
      return;
    }
  }
  const { art, wert } = s.sieg;
  if (art === 'capture') {
    const hat = new Array<number>(MAX_SPIELER).fill(0);
    for (const q of s.staetten) if (q.art === 'punkt' && q.herr) hat[q.herr - 1]++;
    const meist = Math.max(...hat);
    if (meist >= wert) {
      s.sieger = hat.filter((n) => n === meist).length > 1 ? UNENTSCHIEDEN : hat.indexOf(meist);
      s.grund = 'punkte';
    }
    return;
  }
  const anteile = s.gebiet.anteile(), meist = Math.max(...anteile);
  const am = art === 'zeit' && s.tick >= wert * 60 * TICKS_PRO_SEKUNDE;
  const erreicht = art === 'gebiet' && meist * 100 >= wert * ZW * ZH;
  if (am || erreicht) {
    s.sieger = anteile.filter((n) => n === meist).length > 1 ? UNENTSCHIEDEN : anteile.indexOf(meist);
    s.grund = am ? 'zeit' : 'gebiet';
  }
}
