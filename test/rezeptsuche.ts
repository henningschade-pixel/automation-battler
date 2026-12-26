// Sucht alle Formen, die mit genau n Schritten (Zerschneiden, Stapeln, Färben, Mischen; Drehen zählt nie) und nicht
// mit weniger entstehen. Daraus ist src/sim/rezepte.ts erzeugt; der Test in mission.test.ts hält beide gleich.
import { canon, cut, paint, parse, quarter, rotate, stack, toLayers } from '../src/sim/formen';

const K = parse('CuCuCuCu'), Q = parse('RuRuRuRu'), NAH = 1, MISCH = 5;
const rot = (w: number, n: number) => { for (let i = 0; i < n; i++) w = rotate(w); return w; };
const viertel = (w: number) => toLayers(w).reduce((n, l) => n + [0, 1, 2, 3].filter((i) => quarter(l, i)).length, 0);
const dreh = (r: number) => (r ? String(r) : '');

interface Ding { w: number; r: string }
interface Zustand { habe: Ding[]; misch: boolean }

/** je Form (kleinste Drehung) das erste Rezept mit den wenigsten Schritten */
function suche(farbe: boolean, mischer: boolean, max: number) {
  const best = new Map<number, { schritte: number; r: string }>();
  const roh: Ding[] = [{ w: K, r: 'k' }, { w: Q, r: 'q' }];
  for (const d of roh) best.set(canon(d.w), { schritte: 0, r: d.r });
  let stufe: Zustand[] = [{ habe: [], misch: false }];
  for (let k = 1; k <= max; k++) {
    const neu = new Map<string, Zustand>();
    const merke = (habe: Ding[], misch: boolean) => {
      if (k === max) return;
      const key = habe.map((d) => canon(d.w)).sort((x, y) => x - y).join() + misch;
      if (!neu.has(key)) neu.set(key, { habe, misch });
    };
    for (const z of stufe) {
      const geh = (aus: Ding[], weg: Ding[]) => {
        const c = aus.filter((d) => d.w);
        if (!c.length) return;
        for (const d of c) if (!best.has(canon(d.w))) best.set(canon(d.w), { schritte: k, r: d.r });
        const rest = [...z.habe];
        for (const d of weg) { const i = rest.indexOf(d); if (i >= 0) rest.splice(i, 1); }
        merke([...rest, ...c], z.misch);
      };
      if (mischer && !z.misch) merke(z.habe, true);
      const da = [...roh, ...z.habe.filter((d, i) => !roh.some((q) => q.w === d.w) && z.habe.findIndex((e) => e.w === d.w) === i)];
      for (const a of da) {
        for (let r = 0; r < 4; r++) {
          const [o, w] = cut(rot(a.w, r));
          geh([{ w: o, r: `${a.r}${dreh(r)}o` }, { w, r: `${a.r}${dreh(r)}w` }], [a]);
        }
        if (farbe) geh([{ w: paint(a.w, NAH), r: `${a.r}f` }], [a]);
        if (z.misch) geh([{ w: paint(a.w, MISCH), r: `${a.r}m` }], [a]);
      }
      for (const a of da)
        for (const b of da)
          for (let r = 0; r < 4; r++) {
            const n = stack(a.w, rot(b.w, r));
            // fiele ein Teil weg, ist es kein Stapeln
            if (viertel(n) === viertel(a.w) + viertel(b.w)) geh([{ w: n, r: `${a.r}${b.r}${dreh(r)}s` }], [a, b]);
          }
    }
    stufe = [...neu.values()];
  }
  return best;
}

/** die Rezepte je Stufe: genau 4 Schritte, und das neueste Gerät der Stufe kommt vor (Stapler, Färber, Mischer) */
export function rezepte(schritte = 4) {
  const nur = (farbe: boolean, mischer: boolean) => suche(farbe, mischer, schritte);
  const [grau, farbig, gemischt] = [nur(false, false), nur(true, false), nur(true, true)];
  const genau = (m: typeof grau, ohne?: typeof grau) => [...m].filter(([w, e]) => e.schritte === schritte && !ohne?.has(w)).map(([, e]) => e.r).sort();
  return { 3: genau(grau), 4: genau(farbig, grau), 5: genau(gemischt, farbig) };
}
