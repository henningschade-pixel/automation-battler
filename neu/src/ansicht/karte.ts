// Zeichnet Karte, Gebäude, Waren und die Bauvorschau.
import { Application, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { FRONTPOSTEN, GEBIET, KARTE } from '../config';
import type { BauBild, Lage } from '../protokoll';
import { DX, DY, feld, H, inKarte, nachbar, W } from '../sim/raster';
import { kurveVon, zulauf } from './bauen';
import { bandBild, bauBild, KACHEL } from './grafik';
import { FARBTOENE, vorkommenName } from './texte';
import { warenTextur } from './waren';

export const T = 32; // Weltmaß je Feld
const MASS = T / KACHEL;

export interface Geist { art: BauBild['art']; x: number; y: number; dir: number; ok: boolean; einstieg?: boolean; spiegel?: boolean; kurve?: -1 | 0 | 1 }

export class Karte {
  app = new Application();
  welt = new Container();
  bauten = new Map<number, BauBild>();
  belegt = new Map<number, BauBild>();
  vorkommen: number[] = [];
  private grund = new Container();
  private land = new Graphics();
  private warnt = new Graphics();
  private landStand = '';
  herr: number[] = [];
  private unten = new Graphics();
  private gebaeude = new Container();
  private warenEbene = new Container();
  private marken = new Graphics();
  private oben = new Container();
  private warenSprites: Sprite[] = [];
  // Bilder laden nachträglich: diese Sprites bekommen ihres, sobald es da ist
  private offen: { s: Sprite; ware: number; groesse: number }[] = [];
  private namen: Text[] = [];
  private zulaeufe = new Map<number, number>();
  private tex = new Map<string, Texture>();
  private waren: Float64Array = new Float64Array(0);
  private takt = 20;
  private tempo = 1;
  private empfangen = 0;
  untergrund = false;
  private hervor = 0;

  async init(host: HTMLElement) {
    await this.app.init({ resizeTo: host, background: '#12161a', antialias: true, autoDensity: true, resolution: devicePixelRatio || 1 });
    host.appendChild(this.app.canvas);
    // Kopf- und Fußzeile füllen sich erst nach dem Start: die Fläche folgt ihrem Rahmen, nicht nur dem Fenster
    new ResizeObserver(() => this.app.resize()).observe(host);
    this.welt.addChild(this.grund, this.land, this.gebaeude, this.warenEbene, this.unten, this.marken, this.warnt, this.oben);
    this.app.stage.addChild(this.welt);
    this.app.ticker.add(() => {
      this.ladeBilder();
      this.zeichneWaren();
    });
  }

  private textur(name: string, male: () => HTMLCanvasElement) {
    let t = this.tex.get(name);
    if (!t) this.tex.set(name, (t = Texture.from(male())));
    return t;
  }

  setzeKarte(vorkommen: number[]) {
    this.vorkommen = vorkommen;
    this.grund.removeChildren().forEach((c) => c.destroy());
    this.offen = [];
    this.namen = [];
    const g = new Graphics();
    g.rect(0, 0, W * T, H * T).fill(0x1a2027);
    for (let x = 0; x <= W; x++) g.moveTo(x * T, 0).lineTo(x * T, H * T);
    for (let y = 0; y <= H; y++) g.moveTo(0, y * T).lineTo(W * T, y * T);
    g.stroke({ width: 1, color: 0x262e37 });
    this.grund.addChild(g);
    vorkommen.forEach((w, f) => {
      if (!w) return;
      const x = (f % W) * T, y = Math.floor(f / W) * T;
      g.rect(x + 1, y + 1, T - 2, T - 2).fill({ color: w < 4 ? FARBTOENE[w] : '#c3cad3', alpha: w < 4 ? 0.3 : 0.14 });
      this.grund.addChild(this.warenSprite(w, x + T / 2, y + T / 2, T * 0.72));
    });
    // Namen an jedem Vorkommen, auch auf der gedrehten Hälfte
    for (const v of KARTE.vorkommen)
      for (const [x, y] of [[v.x, v.y], [W - 1 - v.x, H - 1 - v.y]]) {
        const t = new Text({ text: vorkommenName(vorkommen[feld(x, y)]), style: { fill: '#ffffff', fontSize: 14, fontWeight: '700', stroke: { color: '#0b0e12', width: 4 } } });
        t.anchor.set(0.5, 1);
        t.position.set((x + 0.5) * T, (y - Math.floor(v.r)) * T);
        this.grund.addChild(t);
        this.namen.push(t);
      }
  }

  private warenSprite(ware: number, x: number, y: number, groesse: number) {
    const s = new Sprite();
    s.anchor.set(0.5);
    s.position.set(x, y);
    s.visible = false;
    this.offen.push({ s, ware, groesse });
    return s;
  }

  private ladeBilder() {
    this.offen = this.offen.filter(({ s, ware, groesse }) => {
      if (s.destroyed) return false;
      const t = warenTextur(ware);
      if (t === Texture.EMPTY) return true;
      s.texture = t;
      s.width = s.height = groesse;
      s.visible = true;
      return false;
    });
    // Namen bleiben beim Herauszoomen lesbar
    const mass = Math.max(1, 0.9 / this.welt.scale.x);
    for (const t of this.namen) t.scale.set(mass);
  }

  private lege(s: Sprite, art: BauBild['art'], felder: number[], dir: number, spiegel = false) {
    const xs = felder.map((f) => f % W), ys = felder.map((f) => Math.floor(f / W));
    s.anchor.set(0.5);
    s.position.set(((Math.min(...xs) + Math.max(...xs) + 1) * T) / 2, ((Math.min(...ys) + Math.max(...ys) + 1) * T) / 2);
    s.rotation = art === 'vortex' || art === 'posten' ? 0 : (dir * Math.PI) / 2;
    s.scale.set(MASS, spiegel ? -MASS : MASS); // die Vorlage zeigt nach Osten, gespiegelt also oben und unten getauscht
  }

  private bild(art: BauBild['art'], einstieg: boolean) {
    return this.textur(`${art}${art === 'untergrund' ? +einstieg : ''}`, () => bauBild(art, einstieg));
  }

  setzeBauten(liste: BauBild[]) {
    this.bauten = new Map(liste.map((b) => [b.id, b]));
    this.belegt = new Map(liste.flatMap((b) => b.felder.map((f) => [f, b] as const)));
    this.zulaeufe.clear();
    this.gebaeude.removeChildren().forEach((c) => c.destroy());
    for (const b of liste) {
      let t: Texture;
      if (b.art === 'band') {
        const z = zulauf(b.dir, (d) => this.liefert(b.felder[0], d));
        this.zulaeufe.set(b.id, z);
        const kurve = kurveVon(b.dir, z); // Ware läuft nach Süden = kommt von Norden
        t = this.textur(`band${kurve}`, () => bandBild(kurve));
      } else t = this.bild(b.art, b.einstieg);
      const s = new Sprite(t);
      this.lege(s, b.art, b.felder, b.dir, b.spiegel);
      if (b.p === 1) s.tint = 0xff9a88;
      this.gebaeude.addChild(s);
      if (b.art === 'extraktor') {
        const f = b.felder[0];
        this.gebaeude.addChild(this.warenSprite(this.vorkommen[f], ((f % W) + 0.5) * T, (Math.floor(f / W) + 0.5) * T, T * 0.55));
      }
    }
    this.zeichneUnter();
  }

  setzeLand(herr: number[], wert: number[]) {
    this.herr = herr;
    // nur neu zeichnen, wenn sich sichtbar etwas geändert hat
    const stand = herr.join('') + wert.map((v) => Math.round(v / 100)).join();
    if (stand === this.landStand) return;
    this.landStand = stand;
    const g = this.land.clear(), z = GEBIET.zone * T, zw = W / GEBIET.zone;
    const farbe = [0, 0x3aa0ff, 0xff5b45];
    herr.forEach((h, i) => {
      const x = (i % zw) * z, y = Math.floor(i / zw) * z;
      if (h) g.rect(x, y, z, z).fill({ color: farbe[h], alpha: 0.13 });
      else if (wert[i]) g.rect(x, y, z, z).fill({ color: farbe[wert[i] > 0 ? 1 : 2], alpha: (0.1 * Math.abs(wert[i])) / GEBIET.kritisch });
    });
    // Grenzen
    herr.forEach((h, i) => {
      const x = (i % zw) * z, y = Math.floor(i / zw) * z;
      for (const [j, x0, y0, x1, y1] of [[(i + 1) % zw ? i + 1 : -1, x + z, y, x + z, y + z], [i + zw, x, y + z, x + z, y + z]]) {
        const n = herr[j];
        if (n === undefined || n === h) continue;
        g.moveTo(x0, y0).lineTo(x1, y1).stroke({ width: 3, color: farbe[h || n], alpha: 0.8 });
      }
    });
  }

  /** Gelbe Warndreiecke: diese Form zählt am Ziel nicht */
  setzeWarnungen(felder: number[]) {
    const g = this.warnt.clear();
    for (const f of felder) {
      const x = ((f % W) + 0.5) * T, y = (Math.floor(f / W) + 0.5) * T;
      g.poly([x, y - 13, x + 13, y + 10, x - 13, y + 10]).fill(0xffd23f).stroke({ width: 2, color: 0x0b0e12 });
      g.rect(x - 1.5, y - 5, 3, 8).rect(x - 1.5, y + 5, 3, 3).fill(0x0b0e12);
    }
  }

  /** Kommt von hinter dem Feld (in Richtung d laufend) Ware an? */
  liefert(f: number, d: number): boolean {
    const q = nachbar(f, (d + 2) % 4);
    const b = q < 0 ? undefined : this.belegt.get(q);
    if (!b || b.art === 'muell' || b.art === 'vortex') return false;
    if (b.art === 'verteiler') return true;
    if (b.art === 'untergrund') return !b.einstieg && b.dir === d;
    return b.dir === d;
  }

  setzeStand(waren: Float64Array, takt: number, tempo: number, lagen: [number, Lage][]) {
    this.waren = waren;
    this.takt = takt;
    this.tempo = tempo;
    this.empfangen = performance.now();
    this.marken.clear();
    for (const [id, lage] of lagen) {
      const b = this.bauten.get(id);
      if (!b || !lage) continue;
      const f = b.felder[0];
      this.marken.circle((f % W) * T + 6, Math.floor(f / W) * T + 6, 4).fill(lage === 1 ? 0xff5b45 : 0xffd23f).stroke({ width: 1, color: 0x0b0e12 });
    }
  }

  private zeichneWaren() {
    // zwischen zwei Abbildern weiterrechnen, damit die Waren gleiten
    const seit = Math.min(1, (performance.now() - this.empfangen) / 50) * this.tempo;
    const w = this.waren;
    let n = 0;
    const links = -this.welt.x / this.welt.scale.x - T, oben = -this.welt.y / this.welt.scale.y - T;
    const rechts = links + this.app.screen.width / this.welt.scale.x + 2 * T, unten = oben + this.app.screen.height / this.welt.scale.y + 2 * T;
    for (let i = 0; i < w.length; i += 3) {
      const b = this.bauten.get(w[i]);
      if (!b) continue;
      const f = b.felder[0];
      let x = ((f % W) + 0.5) * T, y = (Math.floor(f / W) + 0.5) * T;
      if (x < links || x > rechts || y < oben || y > unten) continue;
      const p = Math.min(1, (w[i + 2] + seit) / this.takt);
      if (b.art !== 'verteiler') {
        // erste Hälfte vom Zulauf zur Mitte, zweite von der Mitte zum Ausgang
        const d = p < 0.5 ? (this.zulaeufe.get(b.id) ?? b.dir) : b.dir;
        x += DX[d] * (p - 0.5) * T;
        y += DY[d] * (p - 0.5) * T;
      }
      let s = this.warenSprites[n];
      if (!s) {
        s = this.warenSprites[n] = new Sprite();
        s.anchor.set(0.5);
        this.warenEbene.addChild(s);
      }
      const t = warenTextur(w[i + 1]);
      if (s.texture !== t) s.texture = t;
      s.width = s.height = T * 0.62;
      s.position.set(x, y);
      s.visible = true;
      n++;
    }
    for (let i = n; i < this.warenSprites.length; i++) this.warenSprites[i].visible = false;
  }

  zeigeUnter(an: boolean, hervor = 0) {
    if (an === this.untergrund && hervor === this.hervor) return;
    this.untergrund = an;
    this.hervor = hervor;
    this.zeichneUnter();
  }

  private zeichneUnter() {
    const g = this.unten.clear();
    this.gebaeude.alpha = this.warenEbene.alpha = this.untergrund ? 0.35 : 1;
    for (const b of this.bauten.values()) {
      const an = b.id === this.hervor || b.partner === this.hervor;
      if (b.art !== 'untergrund' || !b.einstieg || (!this.untergrund && !an)) continue;
      const ziel = this.bauten.get(b.partner);
      const punkte = [b.felder[0], ...b.weg, ...(ziel ? [ziel.felder[0]] : [])];
      punkte.forEach((f, i) => {
        const x = ((f % W) + 0.5) * T, y = (Math.floor(f / W) + 0.5) * T;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.stroke({ width: 8, color: an ? 0xffffff : 0x3aa0ff, alpha: 0.75 });
    }
  }

  /** Bauvorschau: halbtransparente Gebäude, Untergrundweg und Abriss-Markierung */
  vorschau(geister: Geist[], weg: number[] = [], abriss: BauBild | null = null, reichweite: [number, number] | null = null, markiert: number[] = [], rahmen: [number, number, number, number] | null = null) {
    this.oben.removeChildren().forEach((c) => c.destroy());
    const g = new Graphics();
    this.oben.addChild(g);
    if (reichweite) g.circle((reichweite[0] + 0.5) * T, (reichweite[1] + 0.5) * T, FRONTPOSTEN.reichweite * T).stroke({ width: 3, color: 0x3aa0ff, alpha: 0.5 });
    for (const f of weg) g.circle(((f % W) + 0.5) * T, (Math.floor(f / W) + 0.5) * T, 5).fill({ color: 0x3aa0ff, alpha: 0.9 });
    for (const q of geister) {
      const breit = q.art === 'zerschneider' || q.art === 'stapler' || q.art === 'faerber' ? 2 : 1;
      const felder: number[] = [];
      if (q.art === 'posten') {
        for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (inKarte(q.x + i, q.y + j)) felder.push(feld(q.x + i, q.y + j));
      } else
        for (let i = 0; i < breit; i++) {
          const seite = (q.dir + (q.spiegel ? 3 : 1)) % 4, x = q.x + i * DX[seite], y = q.y + i * DY[seite];
          if (inKarte(x, y)) felder.push(feld(x, y));
        }
      if (!felder.length) continue;
      const kurve = q.kurve ?? 0;
      const s = new Sprite(q.art === 'band' ? this.textur(`band${kurve}`, () => bandBild(kurve)) : this.bild(q.art, q.einstieg ?? true));
      this.lege(s, q.art, felder, q.dir, q.spiegel && breit === 2);
      s.alpha = 0.65;
      if (!q.ok) s.tint = 0xff4a4a;
      this.oben.addChild(s);
    }
    if (abriss) for (const f of abriss.felder) g.rect((f % W) * T, Math.floor(f / W) * T, T, T).fill({ color: 0xff4a4a, alpha: 0.4 });
    for (const f of markiert) g.rect((f % W) * T, Math.floor(f / W) * T, T, T).fill({ color: 0xffd23f, alpha: 0.35 });
    if (rahmen) {
      const [ax, ay, bx, by] = rahmen;
      g.rect(Math.min(ax, bx) * T, Math.min(ay, by) * T, (Math.abs(bx - ax) + 1) * T, (Math.abs(by - ay) + 1) * T).fill({ color: 0xffd23f, alpha: 0.08 }).stroke({ width: 2, color: 0xffd23f });
    }
  }
}
