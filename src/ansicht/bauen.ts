// Reine Planung für die Eingabe: Welche Befehle ergibt ein Zug mit der Maus? Ohne Zeichnen, damit testbar.

import { GEBAEUDE } from '../config';
import { Art, felder } from '../sim/raster';

export interface Stueck { x: number; y: number; dir: number; ok: boolean }
export type Belegung = (x: number, y: number) => { art: string; dir: number } | undefined;

const nach = (dx: number, dy: number) => (dx > 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3);

/** Felder von a nach b in höchstens zwei geraden Stücken */
export function strecke(ax: number, ay: number, bx: number, by: number, xZuerst: boolean): [number, number][] {
  const out: [number, number][] = [[ax, ay]];
  let x = ax, y = ay;
  const laufeX = () => { while (x !== bx) out.push([(x += Math.sign(bx - x)), y]); };
  const laufeY = () => { while (y !== by) out.push([x, (y += Math.sign(by - y))]); };
  if (xZuerst) { laufeX(); laufeY(); } else { laufeY(); laufeX(); }
  return out;
}

export interface Anker { x: number; y: number; xZuerst: boolean }

/** Weg vom ersten Anker über alle weiteren zum Ziel. xZuerst jedes Ankers gilt für das Stück, das dort beginnt. */
export function wegUeber(anker: Anker[], ziel: [number, number], xZuerstLetztes: boolean): [number, number][] {
  const out: [number, number][] = [];
  anker.forEach((a, i) => {
    const n = anker[i + 1];
    const teil = strecke(a.x, a.y, n ? n.x : ziel[0], n ? n.y : ziel[1], n ? a.xZuerst : xZuerstLetztes);
    out.push(...(i ? teil.slice(1) : teil));
  });
  return out;
}

/** Bild eines Bandes: 0 gerade, 1 oder -1 Ecke, je nach Laufrichtung der ankommenden Ware */
export const kurveVon = (dir: number, zu: number): -1 | 0 | 1 => (zu === dir ? 0 : zu === (dir + 1) % 4 ? 1 : -1);

/**
 * Bandzug: Gebäude auf dem Weg werden übersprungen. Ein fremdes Band mitten im Weg oder am Ziel bleibt, wie es
 * ist (am Ziel mündet der Zug seitlich ein, mitten im Weg ist das Stück gesperrt: dafür ist der Untergrund da).
 * Nur das Anfangsfeld darf ein bestehendes Band umlenken, um es zu verlängern.
 */
export function planeBaender(weg: [number, number][], dirEinzeln: number, bei: Belegung): Stueck[] {
  const out: Stueck[] = [];
  const schon = new Set<string>();
  weg.forEach(([x, y], i) => {
    const vor = weg[i + 1], zurueck = weg[i - 1];
    const dir = vor ? nach(vor[0] - x, vor[1] - y) : zurueck ? nach(x - zurueck[0], y - zurueck[1]) : dirEinzeln;
    const alt = bei(x, y);
    if (alt && alt.art !== 'band') return;
    if (alt && i > 0 && alt.dir !== dir) {
      if (i < weg.length - 1) out.push({ x, y, dir, ok: false });
      return;
    }
    // ein Zug kreuzt sich nicht selbst: das zweite Mal auf demselben Feld bleibt gesperrt
    out.push({ x, y, dir, ok: !schon.has(`${x},${y}`) });
    schon.add(`${x},${y}`);
  });
  return out;
}

/**
 * Von welcher Seite wird ein Band gespeist? Liefert die Laufrichtung der ankommenden Ware: die eigene, wenn
 * von hinten gespeist wird oder unklar ist, sonst die des einzigen seitlichen Zulaufs (Kurve).
 */
export function zulauf(dir: number, liefert: (richtungDerWare: number) => boolean): number {
  if (liefert(dir)) return dir;
  const seiten = [(dir + 1) % 4, (dir + 3) % 4].filter(liefert);
  return seiten.length === 1 ? seiten[0] : dir;
}

/** Seiten, von denen Ware zusätzlich einmündet (Laufrichtung der Ware); der Zulauf z selbst ist schon gezeichnet */
export const muendungen = (dir: number, z: number, liefert: (richtungDerWare: number) => boolean): number[] =>
  [(dir + 1) % 4, (dir + 3) % 4].filter((d) => d !== z && liefert(d));

/** angehobenes Stück eines Zugs: E setzt an, Q setzt ab; ohne ab reicht es bis zum Ende des Zugs */
export interface Hub { an: [number, number]; ab: [number, number] | null }
export interface Bruecke { x0: number; y0: number; x1: number; y1: number; dir: number; einDir: number }

/** Ein Zug mit angehobenen Stücken: am Boden Bänder, dazwischen je eine Brücke */
export function planeZug(weg: [number, number][], hube: Hub[], dirEinzeln: number, bei: Belegung): { stuecke: Stueck[]; bruecken: Bruecke[] } {
  const stuecke: Stueck[] = [], bruecken: Bruecke[] = [];
  const richtung = (i: number) => nach(weg[i + 1][0] - weg[i][0], weg[i + 1][1] - weg[i][1]);
  const stelle = ([x, y]: [number, number], ab: number) => weg.findIndex((f, i) => i >= ab && f[0] === x && f[1] === y);
  let von = 0; // hier beginnt das nächste Stück am Boden
  const boden = (bis: number, vorn: boolean, hinten: boolean) => {
    const teil = weg.slice(von, bis + 1), schaechte = [vorn && teil[0], hinten && teil[teil.length - 1]];
    stuecke.push(...planeBaender(teil, dirEinzeln, bei).filter((s) => !schaechte.some((f) => f && f[0] === s.x && f[1] === s.y)));
  };
  for (const h of hube) {
    const a = stelle(h.an, bruecken.length ? von + 1 : 0), e = a < 0 ? -1 : h.ab ? stelle(h.ab, a + 1) : weg.length - 1;
    if (a < 0 || e <= a) continue;
    boden(a, bruecken.length > 0, true);
    bruecken.push({
      x0: weg[a][0], y0: weg[a][1], x1: weg[e][0], y1: weg[e][1],
      einDir: richtung(a > 0 ? a - 1 : a), dir: richtung(e < weg.length - 1 ? e : e - 1),
    });
    von = e;
  }
  boden(weg.length - 1, bruecken.length > 0, false);
  return { stuecke, bruecken };
}

/**
 * Richtung, in der ein neues Gebäude an einem Ausgang hängt. Die gewählte bleibt, wenn sie passt oder dort nichts
 * liefert; sonst die erste, in der ein Eingang gespeist wird und gebaut werden darf.
 */
export function passendeRichtung(
  art: Art, x: number, y: number, dir: number, spiegel: boolean,
  liefert: (f: number, richtungDerWare: number) => boolean, erlaubt: (d: number) => boolean = () => true,
): number {
  if (art === 'extraktor' || art === 'muell' || art === 'posten') return dir; // kein Eingang oder von allen Seiten
  const gespeist = (d: number) => !!felder(art, x, y, d, spiegel)?.some((f) => liefert(f, d));
  if (gespeist(dir) && erlaubt(dir)) return dir;
  return [0, 1, 2, 3].find((d) => gespeist(d) && erlaubt(d)) ?? dir;
}

/**
 * Ein Zug, der an einem Ausgang endet, wurde vom Ziel her gezogen: er läuft dann andersherum. Beginnt er selbst
 * an einer Quelle oder auf einem Band, bleibt er. Ein Verteiler gibt nach allen Seiten, am Ende zählt er nicht.
 */
export function richteWeg(
  weg: [number, number][], bei: Belegung, quelle: (x: number, y: number) => 'ausgang' | 'verteiler' | null,
): [number, number][] {
  const frei = weg.filter(([x, y]) => (bei(x, y)?.art ?? 'band') === 'band');
  if (frei.length < 2) return weg;
  const anfang = frei[0], ende = frei[frei.length - 1];
  // ein Zug in ein bestehendes Band mündet dort ein und bleibt, wie er gezogen wurde
  if (bei(...anfang) || bei(...ende) || quelle(...anfang) || quelle(...ende) !== 'ausgang') return weg;
  return [...weg].reverse();
}

/** wie passendeRichtung, aber zweibreite Maschinen werden gespiegelt, wenn sie sonst in keiner Drehung anschließen */
export function passendeLage(
  art: Art, x: number, y: number, dir: number, spiegel: boolean,
  liefert: (f: number, richtungDerWare: number) => boolean, erlaubt: (d: number, spiegel: boolean) => boolean = () => true,
): { dir: number; spiegel: boolean } {
  for (const sp of GEBAEUDE[art].breit === 2 ? [spiegel, !spiegel] : [spiegel]) {
    const d = passendeRichtung(art, x, y, dir, sp, liefert, (r) => erlaubt(r, sp));
    if (erlaubt(d, sp) && felder(art, x, y, d, sp)?.some((f) => liefert(f, d))) return { dir: d, spiegel: sp };
  }
  return { dir: passendeRichtung(art, x, y, dir, spiegel, liefert, (r) => erlaubt(r, spiegel)), spiegel };
}
