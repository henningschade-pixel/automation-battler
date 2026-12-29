// Die Baupläne der KI: ein fester Grundriss je Bauart, und parallel() stellt mehrere davon zu einem Block
// zusammen. Eingänge sind Bandstummel, der Ausgang ist ein Verteiler, von dem die KI zu den Abnehmern weiterbaut.
import { TICKS_PRO_SEKUNDE } from '../config';
import { canon, cut, istForm, paint, parse, quarter, rotate, stack, toLayers } from './formen';
import type { Art } from './raster';
import { mische, Satz, stueck } from './satz';
import type { Bauart, Ecke, Stueck } from './satz';
import { STANDARD, Werte } from './werte';

export interface Teil { art: Art; x: number; y: number; dir: number; spiegel?: boolean }
/** vorstufe: die Ware der vorigen Stufe; form und farbe: was der Schritt der Partie verlangt; farbe2: die zweite Grundfarbe für den Mischer */
export type Zutat = 'vorstufe' | 'form' | 'farbe' | 'farbe2';
export interface Bruecke { x0: number; y0: number; x1: number; y1: number; dir: number }
export interface Bauplan {
  breit: number;
  hoch: number;
  teile: Teil[];
  bruecken: Bruecke[];
  // Feld des Stummels und Laufrichtung der Ware; ware: steht fest, sonst folgt sie aus Stufe und Satz
  eingaenge: { x: number; y: number; dir: number; zutat: Zutat; ware?: number }[];
  ausgang: { x: number; y: number }; // der Verteiler
}

const t = (art: Art, x: number, y: number, dir = 0, spiegel = false): Teil => ({ art, x, y, dir, ...(spiegel ? { spiegel } : {}) });
const band = (x: number, y: number, dir = 0) => t('band', x, y, dir);
const ein = (y: number, zutat: Zutat) => ({ x: 0, y, dir: 0, zutat });

/**
 * Ein Stück (Hälfte) auf die Vorstufe: Die Vorstufe läuft oben in den linken Eingang des Staplers (unten im Stapel),
 * darunter wird die Form bei Bedarf gefärbt, zerschnitten und bei Bedarf gedreht. Für die Westhälfte ist der
 * Zerschneider gespiegelt, dann kommt sie auf derselben Zeile heraus wie sonst die Osthälfte.
 */
function haelfte(seite: 'ost' | 'west' | 'sued', farbig: boolean): Bauplan {
  const w = seite === 'west', zeile = w ? 2 : 1; // Zeile, auf der die Form ankommt
  const x = farbig ? 2 : 1; // Spalte des Zerschneiders
  const ende = x + (seite === 'sued' ? 3 : 2); // Spalte des Staplers
  const teile = [t('zerschneider', x, zeile, 0, w), t('muell', x + 1, 2), band(x + 1, 1), t('stapler', ende, 0), t('verteiler', ende + 1, 0), band(0, zeile)];
  // die Farbe kommt immer in der untersten Zeile an: dort hängt auf Stufe 5 der Mischer (mitMischer)
  for (let i = 0; i < ende; i++) teile.push(band(i, 0));
  if (seite === 'sued') teile.push(t('rotor', x + 2, 1));
  const eingaenge = [ein(0, 'vorstufe'), ein(zeile, 'form')];
  if (farbig) {
    teile.push(t('faerber', 1, zeile), band(0, zeile + 1));
    eingaenge.push(ein(zeile + 1, 'farbe'));
  }
  return { breit: ende + 2, hoch: farbig && w ? 4 : 3, teile, bruecken: [], eingaenge, ausgang: { x: ende + 1, y: 0 } };
}

/** n Rotoren ab Spalte x in der Zeile der Form, mindestens ein Feld; liefert die Spalte dahinter */
function dreher(teile: Teil[], x: number, n: number): number {
  if (!n) teile.push(band(x, 1));
  for (let i = 0; i < n; i++) teile.push(t('rotor', x + i, 1));
  return x + Math.max(1, n);
}
/** das fertige Stück läuft in Zeile 1 an, die Vorstufe oben vorbei: beide in den Stapler */
function aufsetzen(teile: Teil[], ende: number): Bauplan {
  for (let i = 0; i < ende; i++) teile.push(band(i, 0));
  teile.push(t('stapler', ende, 0), t('verteiler', ende + 1, 0), band(0, 1));
  const hoch = Math.max(...teile.map((q) => q.y + (q.art === 'zerschneider' || q.art === 'stapler' ? 2 : 1)));
  return { breit: ende + 2, hoch, teile, bruecken: [], eingaenge: [ein(0, 'vorstufe'), ein(1, 'form')], ausgang: { x: ende + 1, y: 0 } };
}

/** Viertel an Lage k: zweimal zerschneiden, dann drehen (aus dem Zerschneider kommt es an Lage 1) */
function viertelEcke(k: number): Bauplan {
  const teile = [t('zerschneider', 1, 1), t('muell', 2, 2), t('rotor', 2, 1), t('zerschneider', 3, 1), t('muell', 4, 2)];
  return aufsetzen(teile, dreher(teile, 4, (k + 3) % 4));
}

/** Dreiviertel: die rechte Hälfte drehen und noch einmal zerschneiden, ihr Viertel auf die linke Hälfte stapeln */
function dreiviertel(n: number): Bauplan {
  const teile = [
    t('zerschneider', 1, 1), band(2, 1), band(3, 1), band(4, 1), band(5, 1),
    t('rotor', 2, 2), t('zerschneider', 3, 2), t('muell', 4, 2), band(4, 3), band(5, 3, 3), band(5, 2), t('stapler', 6, 1),
  ];
  return aufsetzen(teile, dreher(teile, 7, n));
}

export const BAUPLAENE: Record<Bauart, Bauplan> = {
  eck0: viertelEcke(0), eck1: viertelEcke(1), eck2: viertelEcke(2), eck3: viertelEcke(3),
  drei0: dreiviertel(0), drei1: dreiviertel(1), drei2: dreiviertel(2), drei3: dreiviertel(3),
  roh: {
    breit: 2, hoch: 1,
    bruecken: [],
    teile: [band(0, 0), t('verteiler', 1, 0)],
    eingaenge: [ein(0, 'form')],
    ausgang: { x: 1, y: 0 },
  },
  halb: {
    breit: 3, hoch: 2,
    bruecken: [],
    teile: [band(0, 0), t('zerschneider', 1, 0), t('muell', 2, 1), t('verteiler', 2, 0)],
    eingaenge: [ein(0, 'vorstufe')],
    ausgang: { x: 2, y: 0 },
  },
  viertel: {
    breit: 5, hoch: 2,
    bruecken: [],
    teile: [band(0, 0), t('zerschneider', 1, 0), t('muell', 2, 1), t('rotor', 2, 0), t('zerschneider', 3, 0), t('muell', 4, 1), t('verteiler', 4, 0)],
    eingaenge: [ein(0, 'vorstufe')],
    ausgang: { x: 4, y: 0 },
  },
  faerben: {
    breit: 3, hoch: 2,
    bruecken: [],
    teile: [band(0, 0), band(0, 1), t('faerber', 1, 0), t('verteiler', 2, 0)],
    eingaenge: [ein(0, 'vorstufe'), ein(1, 'farbe')],
    ausgang: { x: 2, y: 0 },
  },
  ost: haelfte('ost', false),
  ostFarbig: haelfte('ost', true),
  west: haelfte('west', false),
  westFarbig: haelfte('west', true),
  sued: haelfte('sued', false),
  suedFarbig: haelfte('sued', true),
  ganz: {
    breit: 3, hoch: 2,
    bruecken: [],
    teile: [band(0, 0), band(0, 1), t('stapler', 1, 0), t('verteiler', 2, 0)],
    eingaenge: [ein(0, 'vorstufe'), ein(1, 'form')],
    ausgang: { x: 2, y: 0 },
  },
  ganzFarbig: {
    breit: 4, hoch: 3,
    bruecken: [],
    teile: [band(0, 0), band(1, 0), band(0, 1), band(0, 2), t('faerber', 1, 1), t('stapler', 2, 0), t('verteiler', 3, 0)],
    eingaenge: [ein(0, 'vorstufe'), ein(1, 'form'), ein(2, 'farbe')],
    ausgang: { x: 3, y: 0 },
  },
};

// ---------- Rezepte der Missionen (rezepte.ts) ----------
type Knoten =
  | { op: 'form'; ware: number; zutat?: 'vorstufe' }
  | { op: 'farbe'; ware: number }
  | { op: 'misch'; a: Knoten; b: Knoten }
  | { op: 'dreh'; n: number; a: Knoten }
  | { op: 'schnitt'; haelfte: 0 | 1; a: Knoten }
  | { op: 'faerben'; a: Knoten; b: Knoten }
  | { op: 'stapeln'; a: Knoten; b: Knoten };

/** nah: die nahe Grundfarbe der Partie; gelb: die zweite für den Mischer */
function baum(rezept: string, nah: number, gelb: number): Knoten {
  const st: Knoten[] = [], farbe = (ware: number): Knoten => ({ op: 'farbe', ware });
  for (const z of rezept) {
    if (z === 'k' || z === 'q') st.push({ op: 'form', ware: parse(z === 'k' ? 'CuCuCuCu' : 'RuRuRuRu') });
    else if (z === 's') { const b = st.pop()!, a = st.pop()!; st.push({ op: 'stapeln', a, b }); }
    else if (z === 'f') st.push({ op: 'faerben', a: st.pop()!, b: farbe(nah) });
    else if (z === 'm') st.push({ op: 'faerben', a: st.pop()!, b: { op: 'misch', a: farbe(nah), b: farbe(gelb) } });
    else if (z === 'o' || z === 'w') st.push({ op: 'schnitt', haelfte: z === 'o' ? 0 : 1, a: st.pop()! });
    else st.push({ op: 'dreh', n: +z, a: st.pop()! });
  }
  return st[0];
}

function wareVon(k: Knoten): number {
  switch (k.op) {
    case 'form': case 'farbe': return k.ware;
    case 'misch': return mische(wareVon(k.a), wareVon(k.b));
    case 'dreh': { let w = wareVon(k.a); for (let i = 0; i < k.n; i++) w = rotate(w); return w; }
    case 'schnitt': return cut(wareVon(k.a))[k.haelfte];
    case 'faerben': return paint(wareVon(k.a), wareVon(k.b));
    case 'stapeln': return stack(wareVon(k.a), wareVon(k.b));
  }
}

/** was am Ende eines Rezepts herauskommt */
export const rezeptWare = (rezept: string, nah: number, gelb: number) => wareVon(baum(rezept, nah, gelb));

/** ein Teil des Grundrisses: Ausgang rechts in Zeile zeile, hinter der letzten Spalte */
interface Block { breit: number; hoch: number; zeile: number; teile: Teil[]; eingaenge: Bauplan['eingaenge'] }

/**
 * Jeder Schritt des Rezepts ist eine Maschine, die Zutaten stehen übereinander und alle Eingänge am linken Rand:
 * so kreuzt sich nichts, und es braucht keine Brücken.
 */
function block(k: Knoten): Block {
  if (k.op === 'form' || k.op === 'farbe')
    return { breit: 1, hoch: 1, zeile: 0, teile: [band(0, 0)], eingaenge: [k.op === 'form' && k.zutat ? { x: 0, y: 0, dir: 0, zutat: k.zutat } : { x: 0, y: 0, dir: 0, zutat: k.op, ware: k.ware }] };
  if (k.op === 'dreh' || k.op === 'schnitt') {
    const a = block(k.a), { breit: x, zeile: y, teile } = a;
    if (k.op === 'dreh') {
      for (let i = 0; i < k.n; i++) teile.push(t('rotor', x + i, y));
      return { ...a, breit: x + k.n };
    }
    // die Osthälfte kommt in der Zeile heraus, die Westhälfte darunter: die andere geht in den Müll
    teile.push(t('zerschneider', x, y), t('muell', x + 1, y + 1 - k.haelfte), band(x + 1, y + k.haelfte));
    return { ...a, breit: x + 2, hoch: Math.max(a.hoch, y + 2), zeile: y + k.haelfte };
  }
  const a = block(k.a), b = block(k.b);
  const unten = a.hoch + 1, y = a.zeile, x = Math.max(a.breit, b.breit), yb = unten + b.zeile;
  const teile = [...a.teile, ...b.teile.map((q) => ({ ...q, y: q.y + unten }))];
  for (let i = a.breit; i <= x; i++) teile.push(band(i, y));
  for (let i = b.breit; i < x; i++) teile.push(band(i, yb));
  for (let j = yb; j > y + 1; j--) teile.push(band(x, j, 3));
  const art: Art = k.op === 'stapeln' ? 'stapler' : k.op === 'faerben' ? 'faerber' : 'mischer';
  teile.push(band(x, y + 1), t(art, x + 1, y), band(x + 2, y));
  const eingaenge = [...a.eingaenge, ...b.eingaenge.map((e) => ({ ...e, y: e.y + unten }))];
  return { breit: x + 3, hoch: unten + b.hoch, zeile: y, teile, eingaenge };
}

// ---------- aus Mischformen herausschneiden ----------
const viertelZahl = (w: number) => toLayers(w).reduce((n, l) => n + [0, 1, 2, 3].filter((i) => quarter(l, i)).length, 0);
const gedrehtUm = (k: Knoten, n: number): Knoten => (n ? { op: 'dreh', n, a: k } : k);

/** Der Weg mit den wenigsten Maschinen, die einlagige Form `ziel` aus diesen Vorkommen zu schneiden, oder null */
export function ausMischform(ziel: number, quellen: readonly number[]): Knoten | null {
  // die Suche ist teuer und hängt nur von den Vorkommen ab: je Vorrat einmal
  const schluessel = quellen.join();
  let alle = gefunden.get(schluessel);
  if (!alle) gefunden.set(schluessel, (alle = suche(quellen)));
  return alle.get(ziel)?.k ?? null;
}
const gefunden = new Map<string, Map<number, { k: Knoten; kosten: number }>>();
/** welche Viertel belegt sind, als Bits */
const belegung = (w: number) => [0, 1, 2, 3].reduce((n, i) => (quarter(toLayers(w)[0] ?? 0, i) ? n | (1 << i) : n), 0);

/** jede einlagige Form, die sich aus den Vorkommen bauen lässt, mit ihrem billigsten Weg */
function suche(quellen: readonly number[]) {
  const best = new Map<number, { k: Knoten; kosten: number }>();
  let neu = true;
  const merke = (w: number, kosten: number, k: () => Knoten) => {
    if (w && (best.get(w)?.kosten ?? Infinity) > kosten) best.set(w, { k: k(), kosten }), (neu = true);
  };
  for (const w of quellen) if (toLayers(w).length === 1) merke(w, 1, () => ({ op: 'form', ware: w }));
  while (neu) {
    neu = false;
    for (const [a, x] of [...best]) {
      for (let r = 0, w = a; r < 4; r++, w = rotate(w)) {
        merke(w, x.kosten + r, () => gedrehtUm(x.k, r));
        cut(w).forEach((h, i) => merke(h, x.kosten + r + 2, () => ({ op: 'schnitt', haelfte: i as 0 | 1, a: gedrehtUm(x.k, r) })));
      }
      for (const [b, y] of [...best])
        for (let r = 0, w = b; r < 4; r++, w = rotate(w)) {
          // nur nebeneinander: eine zweite Ebene bringt nichts
          if (belegung(a) & belegung(w)) continue;
          const n = stack(a, w);
          if (toLayers(n).length === 1 && viertelZahl(n) === viertelZahl(a) + viertelZahl(w))
            merke(n, x.kosten + y.kosten + r + 1, () => ({ op: 'stapeln', a: x.k, b: gedrehtUm(y.k, r) }));
        }
    }
  }
  return best;
}

/** Formen im Rezept, die nirgends rein liegen, werden aus den Mischformen geschnitten */
function ersetze(k: Knoten, vorrat: readonly number[]): Knoten {
  if (k.op === 'form') return vorrat.includes(k.ware) ? k : (ausMischform(k.ware, vorrat) ?? k);
  if (k.op === 'farbe') return k;
  if (k.op === 'dreh' || k.op === 'schnitt') return { ...k, a: ersetze(k.a, vorrat) };
  return { ...k, a: ersetze(k.a, vorrat), b: ersetze(k.b, vorrat) };
}

/** der Grundriss, mit dem die KI eine Mission baut; vorrat: die Formen, die auf der Karte liegen */
export function rezeptPlan(rezept: string, nah: number, gelb: number, vorrat?: readonly number[]): Bauplan {
  const k = baum(rezept, nah, gelb);
  return planAus(vorrat ? ersetze(k, vorrat.filter(istForm)) : k);
}

function planAus(knoten: Knoten): Bauplan {
  const b = block(knoten);
  // zwei Farbeingänge eines Mischers sind für die KI verschiedene Zutaten
  let farben = 0;
  return {
    breit: b.breit + 1,
    hoch: b.hoch,
    teile: [...b.teile, t('verteiler', b.breit, b.zeile)],
    bruecken: [],
    eingaenge: b.eingaenge.map((e) => (e.zutat === 'farbe' && farben++ ? { ...e, zutat: 'farbe2' as const } : e)),
    ausgang: { x: b.breit, y: b.zeile },
  };
}

/** Stück je Minute bei Grundtempo */
export const jeMinute = (art: Art, w: Werte = STANDARD) => (60 * TICKS_PRO_SEKUNDE) / w.takt[art];
/** So viel liefert ein Grundriss je Minute: seine langsamste Maschine bestimmt */
// der Mischer muss so viel liefern, wie der Färber je Form schluckt
export const planRate = (p: Bauplan, w: Werte = STANDARD) => {
  const raten = p.teile.filter((q) => w.takt[q.art] > 0).map((q) => jeMinute(q.art, w) / (q.art === 'mischer' ? w.menge.faerber![1] : 1));
  // Stufe 1 hat keine Maschine: ein Modul schafft, was ein Extraktor fördert
  return raten.length ? Math.min(...raten) : jeMinute('extraktor', w);
};

/** Stücke einer Zutat je Stück Ausstoß: Farbe geht in den Färber, und der braucht mehrere */
export const bedarf = (p: Bauplan, zutat: Zutat, w: Werte = STANDARD) =>
  (zutat === 'farbe' || zutat === 'farbe2') && p.teile.some((q) => q.art === 'faerber') ? w.menge.faerber![1] : 1;
export const groessterBedarf = (p: Bauplan, w: Werte = STANDARD) => Math.max(...p.eingaenge.map((e) => bedarf(p, e.zutat, w)));

/**
 * Auf Stufe 5 wird die Farbe gemischt: ein Mischer vor dem Farbeingang. Der liegt in jedem Grundriss in der untersten
 * Zeile, darunter ist also Platz für das zweite Feld und den zweiten Eingang.
 */
export function mitMischer(p: Bauplan): Bauplan {
  const y = p.eingaenge.find((e) => e.zutat === 'farbe')!.y, k = 2;
  return {
    breit: p.breit + k,
    hoch: Math.max(p.hoch, y + 2),
    teile: [
      ...p.teile.map((q) => ({ ...q, x: q.x + k })),
      ...p.eingaenge.filter((e) => e.y !== y).flatMap((e) => [band(0, e.y), band(1, e.y)]),
      band(0, y), band(0, y + 1), t('mischer', 1, y),
    ],
    bruecken: p.bruecken,
    eingaenge: [...p.eingaenge, ein(y + 1, 'farbe2')],
    ausgang: { x: p.ausgang.x + k, y: p.ausgang.y },
  };
}

/**
 * der Grundriss eines Schritts auf dieser Stufe. vorrat: die Formen, die auf der Karte liegen. Fehlt die verlangte
 * rein, wird das Stück aus den Mischformen geschnitten und auf die Vorstufe gestapelt.
 */
export const planDerStufe = ({ schritte, formen }: Satz, stufe: number, vorrat?: readonly number[]): Bauplan => {
  const { bau, form } = schritte[stufe - 1];
  if (vorrat && form !== undefined && bau !== 'roh' && !bau.endsWith('Farbig')) {
    const ganz = parse(`${formen[form]}u`.repeat(4));
    if (!vorrat.some((w) => canon(w) === canon(ganz))) {
      const teil = ausMischform(stueck(bau as Stueck | Ecke, ganz), vorrat.filter(istForm));
      if (teil) return planAus({ op: 'stapeln', a: { op: 'form', ware: 0, zutat: 'vorstufe' }, b: teil });
    }
  }
  const p = BAUPLAENE[bau];
  return stufe > 4 ? mitMischer(p) : p;
};

/**
 * k gleiche Grundrisse untereinander. Jede Zutat kommt auf einem eigenen senkrechten Band von oben, ein Verteiler
 * je Maschine zweigt ab (über fremde Zubänder per Brücke); die Ausgänge münden rechts in ein gemeinsames Band.
 */
export function parallel(p: Bauplan, k: number): Bauplan {
  const h = p.hoch, spalte = (i: number) => 3 * i; // Zubänder mit zwei Feldern Abstand: Platz für die Brücken
  const links = spalte(p.eingaenge.length - 1) + 2; // hier beginnen die Maschinen
  const rechts = links + p.ausgang.x + 1; // Sammelband
  const teile: Teil[] = [], bruecken: Bruecke[] = [];
  for (let c = 0; c < k; c++)
    for (const q of p.teile) {
      const ausgabe = q.x === p.ausgang.x && q.y === p.ausgang.y;
      teile.push(ausgabe ? band(links + q.x, 1 + c * h + q.y) : { ...q, x: links + q.x, y: 1 + c * h + q.y });
    }
  const unten = p.eingaenge.map((e) => 1 + (k - 1) * h + e.y); // letzte Zeile je Zuband
  p.eingaenge.forEach((e, i) => {
    teile.push(band(spalte(i), 0, 1));
    for (let y = 1; y <= unten[i]; y++) {
      const abzweig = y >= 1 + e.y && (y - 1 - e.y) % h === 0;
      if (!abzweig) { teile.push(band(spalte(i), y, 1)); continue; }
      teile.push(y < unten[i] ? t('verteiler', spalte(i), y) : band(spalte(i), y));
      for (let x = spalte(i) + 1; x < links; x++) {
        const j = p.eingaenge.findIndex((_, j) => j > i && spalte(j) === x + 1 && y <= unten[j]);
        if (j < 0) teile.push(band(x, y));
        else {
          bruecken.push({ x0: x, y0: y, x1: x + 2, y1: y, dir: 0 });
          x += 2;
        }
      }
    }
  });
  const ende = 2 + (k - 1) * h;
  for (let y = 1; y < ende; y++) teile.push(band(rechts, y, 1));
  teile.push(t('verteiler', rechts, ende));
  return {
    breit: rechts + 1,
    hoch: Math.max(ende, ...unten) + 1,
    teile, bruecken,
    eingaenge: p.eingaenge.map((e, i) => ({ ...e, x: spalte(i), y: 0, dir: 1 })),
    ausgang: { x: rechts, y: ende },
  };
}

/**
 * Die Grundrisse rechnen am Zerschneider mit „erstes Feld Osthälfte, zweites Westhälfte“ (cut). Das liefert er nach
 * Süden gebaut, gespiegelt nach Norden. Andere Drehungen eines Plans mit Zerschneider gäben andere Teile.
 */
export const passtGedreht = (p: Bauplan, n: number): boolean =>
  p.teile.every((q) => q.art !== 'zerschneider' || (q.dir + n) % 4 === (q.spiegel ? 3 : 1));

/** n Vierteldrehungen im Uhrzeigersinn, danach wieder an (0, 0) geschoben */
export function gedreht(p: Bauplan, n: number): Bauplan {
  for (let i = 0; i < n; i++) {
    const punkt = <Q extends { x: number; y: number }>(q: Q): Q => ({ ...q, x: p.hoch - 1 - q.y, y: q.x });
    p = {
      breit: p.hoch, hoch: p.breit,
      teile: p.teile.map((q) => ({ ...punkt(q), dir: (q.dir + 1) % 4 })),
      bruecken: p.bruecken.map((q) => {
        const a = punkt({ x: q.x0, y: q.y0 }), e = punkt({ x: q.x1, y: q.y1 });
        return { x0: a.x, y0: a.y, x1: e.x, y1: e.y, dir: (q.dir + 1) % 4 };
      }),
      eingaenge: p.eingaenge.map((e) => ({ ...punkt(e), dir: (e.dir + 1) % 4 })),
      ausgang: punkt(p.ausgang),
    };
  }
  return p;
}
