// Ware: 0 = nichts, 1..3 = Farbe r, g, b, ab 4 = Form.
// Form: Ebene 0 + Ebene 1 * 2^16 + Ebene 2 * 2^32. Ebene: vier Viertel zu je 4 Bit.
// Viertel: Typ << 2 | Farbe (Typ 1 C, 2 R, 3 S; Farbe 0 u, 1 r, 2 g, 3 b).
const TYPES = '-CRS', COLORS = 'urgb', MAX_LAYERS = 3;
const quarter = (layer: number, i: number) => (layer >> (4 * i)) & 15;

export function toLayers(n: number): number[] {
  const out: number[] = [];
  for (; n > 0; n = Math.floor(n / 65536)) out.push(n % 65536);
  return out;
}
export const fromLayers = (ls: number[]) => ls.reduceRight((a, l) => a * 65536 + l, 0);

export const parse = (s: string) =>
  fromLayers(s.split(':').map((part) => {
    let l = 0;
    for (let i = 0; i < 4; i++) {
      const t = TYPES.indexOf(part[2 * i]);
      if (t > 0) l |= ((t << 2) | COLORS.indexOf(part[2 * i + 1])) << (4 * i);
    }
    return l;
  }));
export const code = (n: number) =>
  toLayers(n).map((l) => [0, 1, 2, 3].map((i) => {
    const v = quarter(l, i);
    return v ? TYPES[v >> 2] + COLORS[v & 3] : '--';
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
      for (const j of group) bits |= quarter(l, j) << (4 * j);
      out[h] = (out[h] ?? 0) | bits;
    }
  }
  return out;
}

export const rotate = (n: number) => fromLayers(toLayers(n).map((l) => ((l << 4) | (l >> 12)) & 0xffff));
/** [Osthälfte, Westhälfte]; 0 = leer */
export const cut = (n: number) => [0x00ff, 0xff00].map((m) => fromLayers(settle(toLayers(n).map((l) => l & m))));
export const stack = (bottom: number, top: number) =>
  fromLayers(settle([...toLayers(bottom), ...toLayers(top)]).slice(0, MAX_LAYERS));
export function paint(n: number, color: number) {
  const ls = toLayers(n), l = ls[ls.length - 1];
  let bits = 0;
  for (let i = 0; i < 4; i++) if (quarter(l, i)) bits |= ((quarter(l, i) & 12) | color) << (4 * i);
  ls[ls.length - 1] = bits;
  return fromLayers(ls);
}
/** Kleinster Wert aller vier Drehungen: zum Vergleich an Front und Vortex */
export function canon(n: number) {
  let best = n;
  for (let i = 0; i < 3; i++) { n = rotate(n); if (n < best) best = n; }
  return best;
}
