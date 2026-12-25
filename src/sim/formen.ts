// Ware: 0 = nichts, 1..6 = Farbe (siehe FARBE in config.ts), ab FORM_AB = Form.
// Gerechnet wird je Ebene mit Bits: vier Viertel zu je 5 Bit, Viertel: Typ << 3 | Anstrich (Typ 1 C, 2 R, 3 S;
// Anstrich 0 u, 1 r, 2 b, 3 v violett, 4 o orange, 5 g grün). Als Ware ist jedes Viertel eine Ziffer zur Basis 19
// (leer oder 3 Typen × 6 Anstriche), Ebene 0 zuerst: so bleiben drei Ebenen eine ganze Zahl unter 2^53.
const TYPES = '-CRS', COLORS = 'urbvog', MAX_LAYERS = 3;
export const FORM_AB = 8;
export const istForm = (w: number) => w >= FORM_AB;
/** Ware ist eine Farbe, gleich ob Grundfarbe oder gemischt */
export const istFarbe = (w: number) => w >= 1 && w < FORM_AB;
/** Viertel i einer Ebene aus toLayers: Typ << 3 | Anstrich, 0 = leer */
export const quarter = (layer: number, i: number) => (layer >> (5 * i)) & 31;

const EBENE = 19 ** 4;
const ziffer = (v: number) => (v ? 1 + ((v >> 3) - 1) * COLORS.length + (v & 7) : 0);
const viertel = (z: number) => (z ? ((1 + Math.floor((z - 1) / COLORS.length)) << 3) | ((z - 1) % COLORS.length) : 0);

export function toLayers(n: number): number[] {
  const out: number[] = [];
  for (let m = n - FORM_AB; m > 0; m = Math.floor(m / EBENE)) {
    let l = 0;
    for (let i = 0, z = m % EBENE; i < 4; i++, z = Math.floor(z / 19)) l |= viertel(z % 19) << (5 * i);
    out.push(l);
  }
  return out;
}
export const fromLayers = (ls: number[]) => {
  const m = ls.reduceRight((a, l) => a * EBENE + [3, 2, 1, 0].reduce((b, i) => b * 19 + ziffer(quarter(l, i)), 0), 0);
  return m ? FORM_AB + m : 0;
};

export const parse = (s: string) =>
  fromLayers(s.split(':').map((part) => {
    let l = 0;
    for (let i = 0; i < 4; i++) {
      const t = TYPES.indexOf(part[2 * i]);
      if (t > 0) l |= ((t << 3) | COLORS.indexOf(part[2 * i + 1])) << (5 * i);
    }
    return l;
  }));
export const code = (n: number) =>
  toLayers(n).map((l) => [0, 1, 2, 3].map((i) => {
    const v = quarter(l, i);
    return v ? TYPES[v >> 3] + COLORS[v & 7] : '--';
  }).join('')).join(':');

/** Schwerkraft: waagrecht verbundene Viertel fallen gemeinsam, von unten nach oben. */
function settle(layers: number[]): number[] {
  const out: number[] = [];
  for (const l of layers) {
    const seen = new Set<number>();
    for (let i = 0; i < 4; i++) {
      if (!quarter(l, i) || seen.has(i)) continue;
      const group = [i];
      seen.add(i);
      for (let k = 0; k < group.length; k++)
        for (const j of [(group[k] + 1) % 4, (group[k] + 3) % 4])
          if (quarter(l, j) && !seen.has(j)) { seen.add(j); group.push(j); }
      let h = out.length;
      while (h > 0 && group.every((j) => !quarter(out[h - 1], j))) h--;
      let bits = 0;
      for (const j of group) bits |= quarter(l, j) << (5 * j);
      out[h] = (out[h] ?? 0) | bits;
    }
  }
  return out;
}

export const rotate = (n: number) => fromLayers(toLayers(n).map((l) => ((l << 5) | (l >> 15)) & 0xfffff));
/** [Osthälfte, Westhälfte]; 0 = leer */
export const cut = (n: number) => [0x003ff, 0xffc00].map((m) => fromLayers(settle(toLayers(n).map((l) => l & m))));
export const stack = (bottom: number, top: number) =>
  fromLayers(settle([...toLayers(bottom), ...toLayers(top)]).slice(0, MAX_LAYERS));
export function paint(n: number, color: number) {
  const ls = toLayers(n), l = ls[ls.length - 1];
  let bits = 0;
  for (let i = 0; i < 4; i++) if (quarter(l, i)) bits |= ((quarter(l, i) & 24) | color) << (5 * i);
  ls[ls.length - 1] = bits;
  return fromLayers(ls);
}
/** Kleinster Wert aller vier Drehungen: zum Vergleich an Front und Vortex */
export function canon(n: number) {
  let best = n;
  for (let i = 0; i < 3; i++) { n = rotate(n); if (n < best) best = n; }
  return best;
}
