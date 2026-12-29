// Ware: 0 = nichts, 1..6 = Farbe (siehe FARBE in config.ts), ab FORM_AB oder negativ = Form.
// Gerechnet wird je Ebene mit Bits: vier Viertel zu je 5 Bit, Viertel: Typ << 3 | Anstrich (Typ 1 C, 2 R, 3 S;
// Anstrich 0 u, 1 r, 2 b, 3 y gelb, 4 v lila, 5 o orange, 6 g grün). Als Ware ist jedes Viertel eine Ziffer zur Basis 22
// (leer oder 3 Typen × 7 Anstriche), Ebene 0 zuerst. Drei Ebenen sind mehr als 2^53 Möglichkeiten: die oberste Ebene
// zählt deshalb in der oberen Hälfte als negative Ziffer, so bleibt jede Ware eine exakte ganze Zahl.
const TYPES = '-CRS', COLORS = 'urbyvog', MAX_LAYERS = 3;
export const FORM_AB = 8;
export const istForm = (w: number) => w >= FORM_AB || w < 0;
/** Ware ist eine Farbe, gleich ob Grundfarbe oder gemischt */
export const istFarbe = (w: number) => w >= 1 && w < FORM_AB;
/** Viertel i einer Ebene aus toLayers: Typ << 3 | Anstrich, 0 = leer */
export const quarter = (layer: number, i: number) => (layer >> (5 * i)) & 31;

const EBENE = 22 ** 4, HALB = EBENE / 2;
const rest = (n: number) => ((n % EBENE) + EBENE) % EBENE;
const ziffer = (v: number) => (v ? 1 + ((v >> 3) - 1) * COLORS.length + (v & 7) : 0);
const viertel = (z: number) => (z ? ((1 + Math.floor((z - 1) / COLORS.length)) << 3) | ((z - 1) % COLORS.length) : 0);

export function toLayers(n: number): number[] {
  if (!istForm(n)) return [];
  const m = n < 0 ? n : n - FORM_AB;
  const z0 = rest(m), q = (m - z0) / EBENE, z1 = rest(q), d = (q - z1) / EBENE;
  const ziffern = [z0, z1, d < 0 ? d + EBENE : d];
  while (ziffern.length && !ziffern[ziffern.length - 1]) ziffern.pop();
  return ziffern.map((z) => {
    let l = 0;
    for (let i = 0; i < 4; i++, z = Math.floor(z / 22)) l |= viertel(z % 22) << (5 * i);
    return l;
  });
}
export const fromLayers = (ls: number[]) => {
  const [z0 = 0, z1 = 0, z2 = 0] = ls.map((l) => [3, 2, 1, 0].reduce((b, i) => b * 22 + ziffer(quarter(l, i)), 0));
  const d = z2 > HALB ? z2 - EBENE : z2;
  const m = (d * EBENE + z1) * EBENE + z0;
  return m > 0 ? FORM_AB + m : m;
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
/**
 * Der Zerschneider schneidet entlang seiner Laufrichtung: [linker, rechter] Ausgang bekommt die Hälfte auf seiner Seite.
 * Nach Süden gebaut sind das Ost und West wie bei cut. Gespiegelt liegt das erste Feld rechts.
 */
export function schneide(n: number, dir: number, spiegel: boolean): number[] {
  const drehe = (w: number, k: number) => { for (let i = 0; i < k % 4; i++) w = rotate(w); return w; };
  const halb = cut(drehe(n, 5 - dir)).map((h) => (h ? drehe(h, dir + 3) : 0));
  return spiegel ? halb.reverse() : halb;
}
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
