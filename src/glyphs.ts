// Symbole je Gebäudeart. Dieselben Zeichenbefehle laufen auf der Karte (Pixi Graphics) und in der Bauleiste
// und Infokarte (Canvas 2D), damit ein Gebäude überall gleich aussieht.

export interface Pen {
  poly(p: number[]): Pen;
  circle(x: number, y: number, r: number): Pen;
  rect(x: number, y: number, w: number, h: number): Pen;
  moveTo(x: number, y: number): Pen;
  lineTo(x: number, y: number): Pen;
  fill(o: { color: number; alpha?: number }): Pen;
  stroke(o: { color: number; width: number; alpha?: number }): Pen;
}

/** Kategorie einer Gebäudeart: bestimmt Grundfläche und Farbe */
export type Cat = 'hq' | 'logistik' | 'gewinnung' | 'verarbeitung' | 'druck';

const ell = (cx: number, cy: number, rx: number, ry: number, rot: number, n = 20) => {
  const p: number[] = [];
  const c = Math.cos(rot),
    s = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx,
      y = Math.sin(a) * ry;
    p.push(cx + x * c - y * s, cy + x * s + y * c);
  }
  p.push(p[0], p[1]);
  return p;
};
const star = (cx: number, cy: number, n: number, ro: number, ri: number, rot = -Math.PI / 2) => {
  const p: number[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro;
    const a = rot + (i * Math.PI) / n;
    p.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  return p;
};

/** Zeichnet das Symbol der Gebäudeart kind, Mittelpunkt (cx, cy), Halbgröße s (Symbol passt in 2s x 2s). */
export function glyph(g: Pen, kind: string, cx: number, cy: number, s: number, color = 0xffffff, alpha = 1) {
  const u = s / 10;
  const P = (pts: number[]) => pts.map((v, i) => (i % 2 ? cy + v * u : cx + v * u));
  const F = { color, alpha };
  const L = (w: number) => ({ color, width: w * u, alpha });
  switch (kind) {
    case 'hq':
      g.poly(star(cx, cy, 5, 10 * u, 4.2 * u)).fill(F);
      break;
    case 'miner':
      // Bohrkopf: Spitze nach unten mit Gewinde
      g.poly(P([-6, -8, 6, -8, 0, 9])).fill(F);
      g.moveTo(cx - 4 * u, cy - 3 * u).lineTo(cx + 4 * u, cy - 5 * u).moveTo(cx - 2 * u, cy + 2 * u).lineTo(cx + 2.5 * u, cy + 0.5 * u).stroke({ color: 0x000000, width: 1.6 * u, alpha: 0.55 * alpha });
      break;
    case 'smelter':
      // Tiegel mit Flamme
      g.poly(P([-8, 0, 8, 0, 6, 9, -6, 9])).fill(F);
      g.poly(P([0, -10, 4.5, -4, 2.5, -1.5, 0, -4, -2.5, -1.5, -4.5, -4])).fill(F);
      break;
    case 'mill':
      // Mühlrad: vier Flügel
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        const c = Math.cos(a),
          sn = Math.sin(a);
        const pt = (r: number, t: number) => [cx + (c * r - sn * t) * u, cy + (sn * r + c * t) * u];
        g.poly([...pt(2, -1.2), ...pt(10, -3.5), ...pt(10, 1.5), ...pt(2, 1.2)]).fill(F);
      }
      g.circle(cx, cy, 2.6 * u).fill(F);
      break;
    case 'coker':
      // zwei Schlote auf einem Ofenblock
      g.rect(cx - 9 * u, cy + 1 * u, 18 * u, 8 * u).fill(F);
      g.rect(cx - 6 * u, cy - 9 * u, 4 * u, 10 * u).fill(F);
      g.rect(cx + 2 * u, cy - 5 * u, 4 * u, 6 * u).fill(F);
      break;
    case 'furnace':
      // Hochofen: Kegel mit Schornstein und Glut
      g.poly(P([-8, 9, 8, 9, 4, -4, -4, -4])).fill(F);
      g.rect(cx - 2 * u, cy - 10 * u, 4 * u, 6 * u).fill(F);
      g.circle(cx, cy + 4 * u, 2.4 * u).fill({ color: 0xff8a2a, alpha });
      break;
    case 'glassworks':
      // Linse mit Lichtreflex
      g.poly(ell(cx, cy, 5.5 * u, 9.5 * u, 0)).fill(F);
      g.poly(ell(cx - 1.8 * u, cy - 3 * u, 1.2 * u, 3 * u, 0.3, 10)).fill({ color: 0x000000, alpha: 0.35 * alpha });
      break;
    case 'enricher':
      // Atom: drei Bahnen um einen Kern
      for (let k = 0; k < 3; k++) g.poly(ell(cx, cy, 9.5 * u, 3.4 * u, (k * Math.PI) / 3)).stroke(L(1.6));
      g.circle(cx, cy, 2.6 * u).fill(F);
      break;
    case 'reactor':
      // Kleeblatt
      for (let k = 0; k < 3; k++) {
        const a0 = -Math.PI / 2 + (k * 2 * Math.PI) / 3 - 0.5,
          a1 = a0 + 1;
        const pts = [cx + Math.cos(a0) * 3.5 * u, cy + Math.sin(a0) * 3.5 * u];
        for (let i = 0; i <= 6; i++) {
          const a = a0 + ((a1 - a0) * i) / 6;
          pts.push(cx + Math.cos(a) * 10 * u, cy + Math.sin(a) * 10 * u);
        }
        pts.push(cx + Math.cos(a1) * 3.5 * u, cy + Math.sin(a1) * 3.5 * u);
        g.poly(pts).fill(F);
      }
      g.circle(cx, cy, 2.2 * u).fill(F);
      break;
    case 'refR':
    case 'refG':
    case 'refB':
      // geschliffener Edelstein
      g.poly(P([-9, -3, -5, -8, 5, -8, 9, -3, 0, 9])).fill(F);
      g.poly(P([-9, -3, 9, -3, 0, 9])).fill({ color: 0x000000, alpha: 0.25 * alpha });
      g.poly(P([-5, -8, -2, -3, 2, -3, 5, -8])).fill({ color: 0xffffff, alpha: 0.35 * alpha });
      break;
    case 'mixRG':
    case 'mixRB':
    case 'mixGB':
      // zwei Steine verschmelzen
      g.circle(cx - 3.5 * u, cy, 6 * u).stroke(L(2.2));
      g.circle(cx + 3.5 * u, cy, 6 * u).stroke(L(2.2));
      g.poly(ell(cx, cy, 2.2 * u, 4.6 * u, 0, 12)).fill(F);
      break;
    case 'mixRGB':
      // drei Steine zu einem Prisma
      g.circle(cx, cy - 4 * u, 5 * u).stroke(L(2));
      g.circle(cx - 4 * u, cy + 3 * u, 5 * u).stroke(L(2));
      g.circle(cx + 4 * u, cy + 3 * u, 5 * u).stroke(L(2));
      g.poly(P([0, -3, 3, 2.5, -3, 2.5])).fill(F);
      break;
    case 'outpost':
      // Fahne
      g.rect(cx - 6 * u, cy - 9 * u, 2.2 * u, 19 * u).fill(F);
      g.poly(P([-4, -9, 8, -5, -4, 1])).fill(F);
      break;
    case 'tower':
      // Burgturm mit Zinnen
      g.poly(P([-7, 10, -7, -5, -7, -9, -4, -9, -4, -6, -1.5, -6, -1.5, -9, 1.5, -9, 1.5, -6, 4, -6, 4, -9, 7, -9, 7, 10])).fill(F);
      g.rect(cx - 2 * u, cy + 3 * u, 4 * u, 7 * u).fill({ color: 0x000000, alpha: 0.45 * alpha });
      break;
    case 'siege':
      // Rammbock: gezackter Ring
      g.poly(star(cx, cy, 8, 10 * u, 5.5 * u, 0)).fill(F);
      g.circle(cx, cy, 3 * u).fill({ color: 0x000000, alpha: 0.45 * alpha });
      break;
    case 'beacon':
      // Leuchtfeuer: Strahlenkranz
      g.poly(star(cx, cy, 8, 10.5 * u, 4 * u)).fill(F);
      g.circle(cx, cy, 3 * u).fill({ color: 0x000000, alpha: 0.4 * alpha });
      break;
    case 'splitter':
      for (let k = 0; k < 3; k++) {
        const a = -Math.PI / 2 + (k * 2 * Math.PI) / 3;
        g.moveTo(cx, cy).lineTo(cx + Math.cos(a) * 8 * u, cy + Math.sin(a) * 8 * u);
      }
      g.stroke(L(2));
      g.circle(cx, cy, 3 * u).fill(F);
      break;
    case 'filter':
      // Trichter
      g.poly(P([-8, -7, 8, -7, 2, 1, 2, 8, -2, 8, -2, 1])).fill(F);
      break;
    case 'trash':
      // Eimer mit Deckel
      g.rect(cx - 7 * u, cy - 7 * u, 14 * u, 2.5 * u).fill(F);
      g.poly(P([-6, -3, 6, -3, 4.5, 8, -4.5, 8])).fill(F);
      break;
    case 'tunnel':
      g.poly(P([-8, 6, -8, 0, -5, -5, 0, -7, 5, -5, 8, 0, 8, 6, 4, 6, 4, 1, 2, -2, 0, -3, -2, -2, -4, 1, -4, 6])).fill(F);
      break;
    case 'belt':
      for (let k = -1; k <= 1; k++) g.poly(P([-6 + k * 6, -6, -1 + k * 6, 0, -6 + k * 6, 6, -3.5 + k * 6, 6, 1.5 + k * 6, 0, -3.5 + k * 6, -6])).fill(F);
      break;
    case 'remove':
      g.moveTo(cx - 7 * u, cy - 7 * u).lineTo(cx + 7 * u, cy + 7 * u).moveTo(cx + 7 * u, cy - 7 * u).lineTo(cx - 7 * u, cy + 7 * u).stroke({ color: 0xff6b6b, width: 3 * u, alpha });
      break;
  }
}

/** Pen für ein Canvas 2D (Bauleiste, Infokarte). Wie bei Pixi gilt fill/stroke für alle Formen seit dem letzten fill/stroke. */
export class CanvasPen implements Pen {
  path = new Path2D();
  used = false;
  constructor(private ctx: CanvasRenderingContext2D) {}
  private start() {
    if (this.used) {
      this.path = new Path2D();
      this.used = false;
    }
    return this.path;
  }
  poly(p: number[]) {
    const pa = this.start();
    pa.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) pa.lineTo(p[i], p[i + 1]);
    pa.closePath();
    return this;
  }
  circle(x: number, y: number, r: number) {
    const pa = this.start();
    pa.moveTo(x + r, y);
    pa.arc(x, y, r, 0, Math.PI * 2);
    return this;
  }
  rect(x: number, y: number, w: number, h: number) {
    this.start().rect(x, y, w, h);
    return this;
  }
  moveTo(x: number, y: number) {
    this.start().moveTo(x, y);
    return this;
  }
  lineTo(x: number, y: number) {
    this.start().lineTo(x, y);
    return this;
  }
  fill(o: { color: number; alpha?: number }) {
    this.ctx.globalAlpha = o.alpha ?? 1;
    this.ctx.fillStyle = '#' + o.color.toString(16).padStart(6, '0');
    this.ctx.fill(this.path);
    this.used = true;
    return this;
  }
  stroke(o: { color: number; width: number; alpha?: number }) {
    this.ctx.globalAlpha = o.alpha ?? 1;
    this.ctx.strokeStyle = '#' + o.color.toString(16).padStart(6, '0');
    this.ctx.lineWidth = o.width;
    this.ctx.lineCap = 'round';
    this.ctx.stroke(this.path);
    this.used = true;
    return this;
  }
}

/** Mischt zwei Farben: t = 0 -> a, t = 1 -> b */
export function mix(a: number, b: number, t: number) {
  const ch = (c: number, s: number) => (c >> s) & 255;
  const m = (s: number) => Math.round(ch(a, s) * (1 - t) + ch(b, s) * t) << s;
  return m(16) | m(8) | m(0);
}
