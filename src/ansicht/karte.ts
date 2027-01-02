// Zeichnet Karte, Gebäude, Waren und die Bauvorschau.
import { Application, Container, Graphics, Sprite, Texture, TilingSprite } from 'pixi.js';
import { FRONTPOSTEN, GEBAEUDE, GEBIET, TURM, UEBERNAHME } from '../config';
import type { BauBild, Lage } from '../protokoll';
import { Art, DX, DY, feld, H, inKarte, nachbar, W } from '../sim/raster';
import { istFarbe } from '../sim/formen';
import { kurveVon, muendungen, zulauf } from './bauen';
import { Farbe, farben } from './farben';
import { aktiv } from './design';
import { AUSGANG_DREH, ausgaenge, Weiche, ZIELFORMEN } from '../sim/weiche';
import { bandBild, bauBild, bodenBild, eingangBild, einlassBild, KACHEL, muendungBild, POSTEN_RINGE, ringBild, vorkommenBild, vortexLagen } from './grafik';
import { drehe, Drehung, neueDrehung } from './dreher';
import { buehne, sturz } from './maschinenbild';
import { FARBTOENE } from './texte';
import { warenTextur } from './waren';

export const T = 32; // Weltmaß je Feld
const MASS = T / KACHEL;

export interface Geist { art: BauBild['art']; x: number; y: number; dir: number; ok: boolean; einstieg?: boolean; spiegel?: boolean; kurve?: -1 | 0 | 1; filter?: number; weiche?: Weiche }

/** die Zahl aus dem Abbild: Ticks auf dem Feld und, wo nötig, Zulauf- und Ausgangsrichtung (protokoll.ts) */
function lauf(b: BauBild, n: number): { alter: number; zu?: number; ab?: number } {
  if (n >= 0) return { alter: n };
  const z = -1 - n;
  if (b.art === 'verteiler') return { alter: Math.floor(z / 16), zu: Math.floor(z / 4) % 4, ab: z % 4 };
  return { alter: Math.floor(z / 4), ab: (b.dir + (z % 4)) % 4 }; // Filter: die Seite zählt ab seiner Richtung
}

export class Karte {
  app = new Application();
  welt = new Container();
  bauten = new Map<number, BauBild>();
  belegt = new Map<number, BauBild>();
  vorkommen: number[] = [];
  loch: Uint8Array = new Uint8Array(0);
  vortex: { x: number; y: number; front: number }[] = [];
  private grund = new Container();
  private land = new Graphics();
  private streit = new Graphics(); // Marken an umkämpften Zonen
  private streitStand = '';
  private tuerme: readonly (readonly [number, number])[] = [];
  private punkte: readonly (readonly [number, number])[] = [];
  private turmBild = new Graphics();
  private reichweiten = new Graphics();
  /** Besitzer und Übernahme je Turm und Siegpunkt, in der Reihenfolge der Simulation */
  private staetten: [herr: number, anspruch: number, zeit: number][] = [];
  private staettenStand = '';
  private warnt = new Graphics();
  private sperren = new Graphics();
  private sperrBild = '';
  private landStand = '';
  herr: number[] = [];
  private landDaten: [number[], number[], number[]] = [[], [], []];
  private liste: BauBild[] = [];
  private ich = 0;
  farben = farben([0, 1]);
  private gebaeude = new Container();
  // Bewegung nur fürs Auge: drehende Lagen der Vortexe, pulsierende Kreise der Frontposten
  private dreher: { s: Sprite; dreh: number; lauf: Drehung }[] = [];
  private laeufe = new Map<string, Drehung>(); // Stand je Kreis, damit ein Neuaufbau nichts springen lässt
  private ringe: { s: Sprite; i: number }[] = [];
  // Animationen in den Maschinen: Unterlage, Ware, darüber der Schnittstrich
  private werkGrund = new Graphics();
  private werkWaren = new Container();
  private werkOben = new Graphics();
  private werkSprites: Sprite[] = [];
  private werke: Float64Array = new Float64Array(0);
  private warenEbene = new Container();
  // was gerade in Müll oder Vortex fällt: von (x, y) relativ zur Mitte (mx, my), t läuft von 0 bis 1
  private stuerze: { s: Sprite; ware: number; mx: number; my: number; x: number; y: number; t: number; dauer: number }[] = [];
  private sturzEbene = new Container();
  private decks = new Graphics(); // Brücken (in der Simulation "untergrund"): Fahrbahnen über allem, darauf die Ware
  private deckWaren = new Container();
  private deckSprites: Sprite[] = [];
  private unterwegs: number[] = [];
  private marken = new Graphics();
  private oben = new Container();
  private warenSprites: Sprite[] = [];
  // Bilder laden nachträglich: diese Sprites bekommen ihres, sobald es da ist
  private offen: { s: Sprite; ware: number; groesse: number }[] = [];
  private zulaeufe = new Map<number, number>();
  private tex = new Map<string, Texture>();
  private waren: Float64Array = new Float64Array(0);
  private takt = 20;
  private tempo = 1;
  private empfangen = 0;
  private hervor = 0; // Brücke unter der Maus

  async init(host: HTMLElement) {
    await this.app.init({ resizeTo: host, background: aktiv().hintergrund, antialias: true, autoDensity: true, resolution: devicePixelRatio || 1 });
    host.appendChild(this.app.canvas);
    // Kopf- und Fußzeile füllen sich erst nach dem Start: die Fläche folgt ihrem Rahmen, nicht nur dem Fenster
    new ResizeObserver(() => this.app.resize()).observe(host);
    this.welt.addChild(this.grund, this.land, this.streit, this.turmBild, this.reichweiten, this.gebaeude, this.werkGrund, this.werkWaren, this.werkOben, this.warenEbene, this.sturzEbene, this.decks, this.deckWaren, this.marken, this.sperren, this.warnt, this.oben);
    this.app.stage.addChild(this.welt);
    this.app.ticker.add(() => {
      this.ladeBilder();
      this.zeichneWaren();
      this.zeichneWerke();
      this.zeichneStuerze();
      this.bewege();
    });
  }

  private textur(name: string, male: () => HTMLCanvasElement) {
    const schluessel = `${aktiv().id}:${name}`;
    let t = this.tex.get(schluessel);
    if (!t) this.tex.set(schluessel, (t = Texture.from(male())));
    return t;
  }

  /** nach einem Wechsel des Designs alles Gezeichnete aus den gemerkten Abbildern neu aufbauen */
  zeichneNeu() {
    this.app.renderer.background.color = aktiv().hintergrund;
    if (!this.loch) return;
    const [herr, wert, anspruch] = this.landDaten, sperren = this.sperrBild;
    const sperrGrafik = this.sperren.context.clone();
    const staetten = this.staetten;
    this.setzeKarte(this.vorkommen, this.loch, this.vortex, this.tuerme, this.punkte);
    this.setzeStaetten(staetten);
    this.sperren.context = sperrGrafik;
    this.sperrBild = sperren;
    this.setzeBauten(this.liste, this.ich);
    if (herr.length) this.setzeLand(herr, wert, anspruch);
  }

  setzeKarte(vorkommen: number[], loch: Uint8Array, vortex: Karte['vortex'], tuerme: Karte['tuerme'] = [], punkte: Karte['punkte'] = []) {
    this.tuerme = tuerme;
    this.punkte = punkte;
    this.staetten = [];
    this.staettenStand = '';
    this.vorkommen = vorkommen;
    this.loch = loch;
    this.vortex = vortex;
    this.laeufe.clear();
    // bis zum ersten Abbild der neuen Partie nichts von der alten zeigen
    this.herr = [];
    this.landStand = '';
    this.sperrBild = '';
    this.sperren.clear();
    this.werke = new Float64Array(0);
    this.stuerze.splice(0).forEach(({ s }) => s.destroy());
    this.land.clear();
    this.streit.clear();
    this.streitStand = '';
    this.grund.removeChildren().forEach((c) => c.destroy());
    this.offen = [];
    const boden = new TilingSprite({ texture: this.textur('boden', bodenBild), width: W * T, height: H * T });
    boden.tileScale.set(MASS);
    this.grund.addChild(boden);
    // Löcher: dunkle Grube mit hellem Rand an den Kanten
    const grube = new Graphics();
    loch.forEach((l, f) => {
      if (!l || this.turmBei(f) || this.punktBei(f)) return;
      const x = (f % W) * T, y = Math.floor(f / W) * T;
      const { loch: tief, lochRand: rand } = aktiv().karte;
      grube.rect(x, y, T, T).fill(tief);
      if (!loch[f - W]) grube.rect(x, y, T, T * 0.22).fill(rand);
      if (!loch[f + W]) grube.rect(x, y + T - 2, T, 2).fill(rand);
      if (f % W === 0 || !loch[f - 1]) grube.rect(x, y, 3, T).fill(rand);
      if (f % W === W - 1 || !loch[f + 1]) grube.rect(x + T - 3, y, 3, T).fill(rand);
    });
    this.grund.addChild(grube);
    this.zeichneStaetten();
    vorkommen.forEach((w, f) => {
      if (!w) return;
      const x = (f % W) * T, y = Math.floor(f / W) * T;
      const ton = istFarbe(w) ? FARBTOENE[w] : '#c3cad3';
      const feldBild = new Sprite(this.textur(`vorkommen${ton}`, () => vorkommenBild(ton)));
      feldBild.position.set(x, y);
      feldBild.scale.set(MASS);
      this.grund.addChild(feldBild, this.warenSprite(w, x + T / 2, y + T / 2, T * 0.72));
    });
  }

  /** Steht auf diesem Feld ein Turm? */
  turmBei(f: number) {
    return this.bauwerkBei(this.tuerme, f);
  }

  punktBei(f: number) {
    return this.bauwerkBei(this.punkte, f);
  }

  private bauwerkBei(liste: readonly (readonly [number, number])[], f: number) {
    const x = f % W, y = Math.floor(f / W);
    return liste.some(([a, b]) => x >= a && y >= b && x < a + GEBIET.zone && y < b + GEBIET.zone);
  }

  setzeStaetten(q: [number, number, number][]) {
    const stand = q.join(';');
    if (stand === this.staettenStand) return;
    this.staetten = q;
    this.staettenStand = stand;
    this.zeichneStaetten();
  }

  /** Türme und Siegpunkte in der Farbe ihres Besitzers; läuft eine Übernahme, wächst ein Ring in der Farbe des neuen */
  private zeichneStaetten() {
    const g = this.turmBild.clear(), s = GEBIET.zone * T;
    const zahl = (team: number) => (team ? this.farben.team[team - 1].zahl : 0x9aa6b2);
    [...this.tuerme, ...this.punkte].forEach(([x, y], i) => {
      const turm = i < this.tuerme.length;
      const [herr, anspruch, zeit] = this.staetten[i] ?? [0, 0, 0];
      const farbe = zahl(herr), cx = x * T + s / 2, cy = y * T + s / 2;
      // der Turm dämpft im Kreis
      if (turm) g.circle(cx, cy, TURM.radius * T).fill({ color: farbe, alpha: herr ? 0.05 : 0 }).stroke({ width: 3, color: farbe, alpha: herr ? 0.6 : 0.2 });
      g.roundRect(x * T + 3, y * T + 3, s - 6, s - 6, turm ? 14 : s / 2).fill(aktiv().karte.turm).stroke({ width: 5, color: farbe });
      // Turm: ein Schild, er wehrt ab. Siegpunkt: eine Fahne
      if (turm) g.poly([cx - 24, cy - 26, cx + 24, cy - 26, cx + 24, cy + 4, cx, cy + 30, cx - 24, cy + 4]).fill(farbe).stroke({ width: 3, color: 0x0b0e12 });
      else {
        g.rect(cx - 18, cy - 30, 6, 60).fill(farbe).stroke({ width: 2, color: 0x0b0e12 });
        g.poly([cx - 12, cy - 30, cx + 26, cy - 17, cx - 12, cy - 4]).fill(farbe).stroke({ width: 3, color: 0x0b0e12 });
      }
      if (anspruch) {
        const von = -Math.PI / 2, bis = von + (2 * Math.PI * zeit) / UEBERNAHME.dauer, r = s / 2 + 7;
        g.circle(cx, cy, r).stroke({ width: 8, color: 0x0b0e12, alpha: 0.7 });
        g.moveTo(cx, cy - r).arc(cx, cy, r, von, bis).stroke({ width: 8, color: zahl(anspruch) });
      }
    });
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
  }

  private lege(s: Sprite, art: BauBild['art'], felder: number[], dir: number, spiegel = false) {
    const xs = felder.map((f) => f % W), ys = felder.map((f) => Math.floor(f / W));
    s.anchor.set(0.5);
    s.position.set(((Math.min(...xs) + Math.max(...xs) + 1) * T) / 2, ((Math.min(...ys) + Math.max(...ys) + 1) * T) / 2);
    s.rotation = art === 'vortex' ? 0 : (dir * Math.PI) / 2;
    s.scale.set(MASS, spiegel ? -MASS : MASS); // die Vorlage zeigt nach Osten, gespiegelt also oben und unten getauscht
  }

  /** Färber und Mischer haben zwei gleich aussehende Eingänge: ein Schild sagt, was wo hineingehört */
  private legeSchilder(art: BauBild['art'], felder: number[], dir: number, ziel: Container, deckung = 1) {
    const was = art === 'faerber' ? (['form', 'farbe'] as const) : art === 'mischer' ? (['farbe', 'farbe'] as const) : [];
    was.forEach((w, i) => {
      const f = felder[i];
      if (f === undefined) return;
      const s = new Sprite(this.textur(`einlass${w}`, () => einlassBild(w)));
      s.anchor.set(0.5);
      // zum Eingang hin gerückt, neben das grüne Dreieck
      s.position.set(((f % W) + 0.5 - 0.17 * DX[dir]) * T, (Math.floor(f / W) + 0.5 - 0.17 * DY[dir]) * T);
      s.width = s.height = T * 0.46;
      s.alpha = deckung;
      ziel.addChild(s);
    });
  }

  private bild(art: BauBild['art'], p = 0, dir = 0) {
    if (art === 'vortex') {
      const { farbe } = this.spielerFarbe(p);
      return this.textur(`vortex${farbe}`, () => bauBild(art, farbe));
    }
    const { farbe } = this.spielerFarbe(p);
    // die Enden einer Brücke sind ein Stück Band, über dem die Rampe beginnt
    if (art === 'untergrund') return this.bandTextur(0, p);
    // die Schnittlinie im Zerschneider steht senkrecht, auch wenn das Gebäude nach Süden oder Norden zeigt
    const quer = art === 'zerschneider' && dir % 2 === 1, name = quer ? `${art}Quer` : art;
    return this.textur(aktiv().toent ? name : `${name}${farbe}`, () => bauBild(art, farbe, false, quer));
  }

  private bandTextur(kurve: -1 | 0 | 1, p: number) {
    const { farbe } = this.spielerFarbe(p);
    return this.textur(aktiv().toent ? `band${kurve}` : `band${kurve}${farbe}`, () => bandBild(kurve, farbe));
  }

  /** Färbung eines Bildes in der Farbe seines Besitzers, falls das Design so färbt */
  private toenung(p: number) {
    return aktiv().toent ? this.spielerFarbe(p).toenung : 0xffffff;
  }


  setzeBauten(liste: BauBild[], ich = 0) {
    this.liste = liste;
    this.ich = ich;
    this.bauten = new Map(liste.map((b) => [b.id, b]));
    this.belegt = new Map(liste.flatMap((b) => b.felder.map((f) => [f, b] as const)));
    this.zulaeufe.clear();
    this.gebaeude.removeChildren().forEach((c) => c.destroy());
    this.reichweiten.clear();
    this.dreher = [];
    this.ringe = [];
    // Bänder zuerst: die Ein- und Ausgänge der Gebäude ragen über ihr Feld und sollen darauf liegen
    const unten = (b: BauBild) => (b.art === 'band' || b.art === 'untergrund' ? 0 : 1);
    for (const b of [...liste].sort((a, b) => unten(a) - unten(b))) {
      let t: Texture;
      if (b.art === 'band') {
        const z = zulauf(b.dir, (d) => this.liefert(b.felder[0], d));
        this.zulaeufe.set(b.id, z);
        const kurve = kurveVon(b.dir, z); // Ware läuft nach Süden = kommt von Norden
        t = this.bandTextur(kurve, b.p);
      } else if (b.art === 'vortex') {
        this.legeVortex(b);
        t = Texture.EMPTY;
      } else if (b.art === 'posten') {
        const { farbe } = this.spielerFarbe(b.p);
        t = this.textur(aktiv().toent ? 'postenKern' : `postenKern${farbe}`, () => bauBild('posten', farbe, true));
      } else t = this.bild(b.art, b.p, b.dir);
      const s = new Sprite(t);
      this.lege(s, b.art, b.felder, b.dir, b.spiegel);
      if (b.art !== 'vortex') s.tint = this.toenung(b.p); // der Vortex ist schon in Spielerfarbe gemalt
      if (b.art === 'vortex') s.destroy();
      else this.gebaeude.addChild(s);
      this.legeSchilder(b.art, b.felder, b.dir, this.gebaeude);
      if (b.art === 'posten') {
        this.legeRinge(b, s.tint);
        const f = b.felder[0];
        this.reichweite(this.reichweiten, f % W, Math.floor(f / W), this.spielerFarbe(b.p).zahl, 0.03, 0.4);
      }
      if (b.art === 'band')
        for (const d of muendungen(b.dir, this.zulaeufe.get(b.id)!, (d) => this.liefert(b.felder[0], d))) {
          const { farbe } = this.spielerFarbe(b.p);
          const m = new Sprite(this.textur(aktiv().toent ? 'muendung' : `muendung${farbe}`, () => muendungBild(farbe)));
          this.lege(m, 'band', b.felder, d);
          m.tint = s.tint;
          this.gebaeude.addChild(m);
        }
      for (const e of b.eingaenge ?? []) {
        const m = new Sprite(this.textur('eingang', eingangBild));
        this.lege(m, 'band', [e.f], e.d);
        this.gebaeude.addChild(m);
      }
      // beim Filter steht an jedem belegten Ausgang, was dort herauskommt; die Zielformen geradeaus sind der Normalfall
      b.weiche?.forEach((liste, i) => {
        const wahl = liste.filter((w) => w !== ZIELFORMEN), f = b.felder[0], d = (b.dir + AUSGANG_DREH[i]) % 4;
        wahl.slice(0, 2).forEach((w, k) => {
          const quer = wahl.length > 1 ? (k - 0.5) * 0.34 : 0;
          this.gebaeude.addChild(this.warenSprite(w, ((f % W) + 0.5 + DX[d] * 0.3 - DY[d] * quer) * T, (Math.floor(f / W) + 0.5 + DY[d] * 0.3 + DX[d] * quer) * T, T * 0.36));
        });
      });
      if (b.art === 'extraktor') {
        const f = b.felder[0];
        this.gebaeude.addChild(this.warenSprite(b.filter || this.vorkommen[f], ((f % W) + 0.5) * T, (Math.floor(f / W) + 0.5) * T, T * 0.55));
      }
    }
    this.zeichneDecks();
  }

  private legeVortex(b: BauBild) {
    const { farbe } = this.spielerFarbe(b.p);
    vortexLagen(farbe).forEach(({ dreh, bild }, i) => {
      const s = new Sprite(this.textur(`vortex${farbe}:${i}`, () => bild));
      this.lege(s, 'vortex', b.felder, b.dir);
      this.gebaeude.addChild(s);
      if (!dreh) return;
      let lauf = this.laeufe.get(`${b.id}:${i}`);
      if (!lauf) this.laeufe.set(`${b.id}:${i}`, (lauf = neueDrehung(dreh)));
      s.rotation = lauf.winkel;
      this.dreher.push({ s, dreh, lauf });
    });
  }

  private legeRinge(b: BauBild, tint: number) {
    const { farbe } = this.spielerFarbe(b.p);
    POSTEN_RINGE.forEach((r, i) => {
      const s = new Sprite(this.textur(aktiv().toent ? `ring${r}` : `ring${r}${farbe}`, () => ringBild(r, farbe)));
      this.lege(s, 'posten', b.felder, 0);
      s.tint = tint;
      this.gebaeude.addChild(s);
      this.ringe.push({ s, i });
    });
  }

  private bewege() {
    // die Zahlen bleiben auch herausgezoomt lesbar
    const t = performance.now() / 1000;
    const dt = Math.min(0.1, this.app.ticker.deltaMS / 1000);
    for (const { s, dreh, lauf } of this.dreher) {
      drehe(lauf, dreh, dt);
      s.rotation = lauf.winkel;
    }
    // die Welle läuft von innen nach außen: der äußere Kreis folgt dem inneren
    for (const { s, i } of this.ringe) {
      const w = Math.sin(t * 3.5 - i * 1.6);
      s.scale.set(MASS * (1 + 0.1 * w));
      s.alpha = 0.7 + 0.3 * w;
    }
  }

  /** Felder einer Brücke: Einstieg, Weg, Ausstieg */
  private strecke(ein: BauBild): [number, number][] {
    const ziel = this.bauten.get(ein.partner);
    return [ein.felder[0], ...ein.weg, ...(ziel ? [ziel.felder[0]] : [])].map((f) => [((f % W) + 0.5) * T, (Math.floor(f / W) + 0.5) * T]);
  }

  private zeichneDecks() {
    const g = this.decks.clear();
    for (const b of this.bauten.values()) {
      if (b.art !== 'untergrund' || !b.einstieg) continue;
      const p = this.strecke(b);
      const linie = (width: number, color: number, alpha = 1, dx = 0, dy = 0) => {
        p.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy)));
        g.stroke({ width, color, alpha, join: 'round', cap: 'butt' });
      };
      linie(24, 0x000000, 0.35, 5, 7); // Schatten: die Fahrbahn liegt höher
      linie(24, b.id === this.hervor || b.partner === this.hervor ? 0xffffff : b.p ? this.spielerFarbe(b.p).zahl : aktiv().karte.gelaender); // Geländer
      linie(18, aktiv().karte.belag);
      // Rampen an beiden Enden
      for (const [[x, y], [nx, ny]] of [[p[0], p[1]], [p[p.length - 1], p[p.length - 2]]]) {
        const dx = (nx - x) / T, dy = (ny - y) / T;
        for (const o of [-4, 1, 6]) g.moveTo(x + dx * o - dy * 9, y + dy * o + dx * 9).lineTo(x + dx * o + dy * 9, y + dy * o - dx * 9);
        g.stroke({ width: 2, color: 0x11151a });
      }
    }
  }

  private spielerFarbe(p: number): Farbe {
    return this.farben.spieler[p] ?? this.farben.spieler[0];
  }

  setzeLand(herr: number[], wert: number[], anspruch: number[]) {
    this.herr = herr;
    this.landDaten = [herr, wert, anspruch];
    // nur neu zeichnen, wenn sich sichtbar etwas geändert hat
    const stand = herr.join('') + anspruch.join('') + wert.map((v) => Math.round(v / 100)).join();
    if (stand === this.landStand) return;
    this.landStand = stand;
    const g = this.land.clear(), z = GEBIET.zone * T, zw = W / GEBIET.zone;
    const farbe = [0, ...this.farben.team.map((f) => f.zahl)];
    herr.forEach((h, i) => {
      const x = (i % zw) * z, y = Math.floor(i / zw) * z;
      if (h) g.rect(x, y, z, z).fill({ color: farbe[h], alpha: aktiv().karte.gebiet });
      else if (wert[i] && anspruch[i]) g.rect(x, y, z, z).fill({ color: farbe[anspruch[i]], alpha: (0.1 * wert[i]) / GEBIET.kritisch });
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

  /** Wo zwei Seiten an einer Grenze drücken: eine Raute in der Farbe dessen, der im Vorteil ist; weiß = Patt */
  setzeStreit(vorn: number[], schwach: number[]) {
    const zw = W / GEBIET.zone, h = this.herr, z = GEBIET.zone * T;
    const grenze = (i: number) => [i % zw ? i - 1 : -1, (i + 1) % zw ? i + 1 : -1, i - zw, i + zw].some((j) => h[j] !== undefined && h[j] !== h[i]);
    const zeigen = vorn.map((v, i) => (v >= 0 && schwach[i] > 0 && grenze(i) ? `${i}.${v}` : '')).filter(Boolean);
    const stand = zeigen.join();
    if (stand === this.streitStand) return;
    this.streitStand = stand;
    const g = this.streit.clear();
    for (const eintrag of zeigen) {
      const [i, v] = eintrag.split('.').map(Number);
      const x = (i % zw) * z + z / 2, y = Math.floor(i / zw) * z + z / 2, r = T * 0.5;
      g.poly([x, y - r, x + r, y, x, y + r, x - r, y]).fill({ color: v ? this.farben.team[v - 1].zahl : 0xffffff, alpha: 0.75 });
    }
  }

  /** Gesperrte Felder der eigenen Fabrik: die eigenen weiß, die der Partner gelb */
  setzeSperren(sperre: Uint8Array, p: number, meine: number) {
    const felder: [number, boolean][] = [];
    sperre.forEach((s, f) => { if (s && (s - 1) >> 3 === p) felder.push([f, s === meine]); });
    const bild = felder.join(';');
    if (bild === this.sperrBild) return;
    this.sperrBild = bild;
    const g = this.sperren.clear();
    for (const [f, eigen] of felder) {
      const x = (f % W) * T, y = Math.floor(f / W) * T, farbe = eigen ? 0xffffff : 0xffd23f;
      g.rect(x, y, T, T).fill({ color: farbe, alpha: 0.1 });
      g.moveTo(x, y + T).lineTo(x + T, y).stroke({ width: 1.5, color: farbe, alpha: 0.35 });
    }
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
    if (!b || b.art === 'muell' || b.art === 'vortex' || b.art === 'posten') return false;
    // Stapler, Färber und Mischer geben nur am ersten Feld aus
    if ((b.art === 'stapler' || b.art === 'faerber' || b.art === 'mischer') && b.felder[0] !== q) return false;
    if (b.art === 'verteiler') return true;
    if (b.art === 'untergrund') return !b.einstieg && b.dir === d;
    if (b.weiche) return ausgaenge(b.weiche, b.spiegel).includes((d - b.dir + 4) % 4);
    return b.dir === d;
  }

  setzeStand(waren: Float64Array, takt: number, tempo: number, lagen: [number, Lage][], unterwegs: number[], werke: Float64Array, verschluckt: number[]) {
    this.werke = werke;
    for (let i = 0; i < verschluckt.length; i += 3) this.stuerzt(verschluckt[i], verschluckt[i + 1], verschluckt[i + 2]);
    this.unterwegs = unterwegs;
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

  /** Ticks seit dem letzten Abbild: zwischen zwei Abbildern weiterrechnen, damit alles gleitet */
  private seit() {
    return Math.min(1, (performance.now() - this.empfangen) / 50) * this.tempo;
  }

  private stuerzt(f: number, d: number, ware: number) {
    const b = this.belegt.get(f), z = this.welt.scale.x;
    if (!b || z < 0.4 || this.stuerze.length >= 300) return;
    // Start an der Kante, über die die Ware kommt; Ziel ist die Mitte des Gebäudes
    const x = ((f % W) + 0.5 - 0.5 * DX[d]) * T, y = (Math.floor(f / W) + 0.5 - 0.5 * DY[d]) * T;
    const vortex = b.art === 'vortex';
    const mx = vortex ? (b.x + GEBAEUDE.vortex.breit / 2) * T : ((f % W) + 0.5) * T;
    const my = vortex ? (b.y + GEBAEUDE.vortex.breit / 2) * T : (Math.floor(f / W) + 0.5) * T;
    const sx = mx * z + this.welt.x, sy = my * z + this.welt.y;
    if (sx < -3 * T * z || sy < -3 * T * z || sx > this.app.screen.width + 3 * T * z || sy > this.app.screen.height + 3 * T * z) return;
    const s = new Sprite();
    s.anchor.set(0.5);
    s.visible = false;
    this.sturzEbene.addChild(s);
    this.stuerze.push({ s, ware, mx, my, x: x - mx, y: y - my, t: 0, dauer: vortex ? 900 : 550 });
  }

  private zeichneStuerze() {
    // in der Pause bleibt alles stehen
    const ms = this.tempo ? Math.min(100, this.app.ticker.deltaMS) : 0;
    this.stuerze = this.stuerze.filter((q) => {
      q.t += ms / q.dauer;
      if (q.t >= 1) return q.s.destroy(), false;
      const o = sturz(q.t, q.x, q.y), tex = warenTextur(q.ware);
      q.s.texture = tex;
      q.s.width = q.s.height = T * 0.62 * o.anteil;
      q.s.position.set(q.mx + o.x, q.my + o.y);
      q.s.alpha = o.alpha;
      q.s.visible = tex !== Texture.EMPTY;
      return true;
    });
  }

  private zeichneWerke() {
    const grund = this.werkGrund.clear(), oben = this.werkOben.clear();
    const seit = this.seit(), w = this.werke, z = this.welt.scale.x;
    let n = 0;
    const links = -this.welt.x / z - 2 * T, hoch = -this.welt.y / z - 2 * T;
    const rechts = links + this.app.screen.width / z + 4 * T, tief = hoch + this.app.screen.height / z + 4 * T;
    // ganz herausgezoomt sieht man nichts davon
    for (let i = 0; z >= 0.4 && i < w.length; i += 9) {
      const b = this.bauten.get(w[i]);
      if (!b) continue;
      const [f, g = b.felder[0]] = b.felder;
      const x0 = ((f % W) + 0.5) * T, y0 = (Math.floor(f / W) + 0.5) * T;
      if (x0 < links || x0 > rechts || y0 < hoch || y0 > tief) continue;
      const qx = ((g % W) - (f % W)) * T, qy = (Math.floor(g / W) - Math.floor(f / W)) * T;
      const p = Math.min(1, w[i + 1] + seit * w[i + 2]);
      for (const t of buehne({ art: b.art, p, spiegel: b.spiegel, ein: [w[i + 3], w[i + 4]], arbeit: [w[i + 5], w[i + 6]], raus: [w[i + 7], w[i + 8]] })) {
        const x = x0 + t.q * qx + t.u * DX[b.dir] * T + t.x * T, y = y0 + t.q * qy + t.u * DY[b.dir] * T;
        grund.circle(x, y, (t.groesse * T) / 2 + 1).fill({ color: 0x0b0e12, alpha: 0.6 * t.alpha });
        let s = this.werkSprites[n];
        if (!s) {
          s = this.werkSprites[n] = new Sprite();
          s.anchor.set(0.5);
          this.werkWaren.addChild(s);
        }
        const tex = warenTextur(t.ware);
        if (s.texture !== tex) s.texture = tex;
        s.width = s.height = t.groesse * T;
        s.position.set(x, y);
        s.rotation = t.dreh;
        s.alpha = t.alpha;
        s.visible = tex !== Texture.EMPTY;
        n++;
        // der Strich sitzt auf der Mitte der noch ganzen Form
        const sx = x - t.q * qx - t.x * T, sy = y - t.q * qy, h = T * 0.36;
        if (t.schnitt > 0) oben.moveTo(sx, sy - h).lineTo(sx, sy + h).stroke({ width: 2.5, color: 0xffffff, alpha: t.schnitt });
      }
    }
    for (let i = n; i < this.werkSprites.length; i++) this.werkSprites[i].visible = false;
  }

  private zeichneWaren() {
    const seit = this.seit();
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
      const { alter, zu, ab } = lauf(b, w[i + 2]);
      const p = Math.min(1, (alter + seit) / this.takt);
      // erste Hälfte vom Zulauf zur Mitte, zweite von der Mitte zum Ausgang
      const d = p < 0.5 ? (zu ?? this.zulaeufe.get(b.id) ?? b.dir) : (ab ?? b.dir);
      x += DX[d] * (p - 0.5) * T;
      y += DY[d] * (p - 0.5) * T;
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
    this.zeichneDeckWaren();
  }

  private zeichneDeckWaren() {
    let n = 0;
    const u = this.unterwegs;
    for (let i = 0; i < u.length; i += 3) {
      const b = this.bauten.get(u[i]);
      if (!b) continue;
      const p = this.strecke(b), ort = u[i + 2] * (p.length - 1), k = Math.min(p.length - 2, Math.floor(ort)), r = ort - k;
      let s = this.deckSprites[n];
      if (!s) {
        s = this.deckSprites[n] = new Sprite();
        s.anchor.set(0.5);
        this.deckWaren.addChild(s);
      }
      const t = warenTextur(u[i + 1]);
      if (s.texture !== t) s.texture = t;
      s.width = s.height = T * 0.55;
      s.position.set(p[k][0] + (p[k + 1][0] - p[k][0]) * r, p[k][1] + (p[k + 1][1] - p[k][1]) * r);
      s.visible = true;
      n++;
    }
    for (let i = n; i < this.deckSprites.length; i++) this.deckSprites[i].visible = false;
  }

  hebeHervor(id: number) {
    if (id === this.hervor) return;
    this.hervor = id;
    this.zeichneDecks();
  }

  /** Wirkkreis eines Frontpostens, (x, y) ist sein linkes oberes Feld */
  private reichweite(g: Graphics, x: number, y: number, farbe: number, flaeche: number, rand: number) {
    g.circle((x + 1.5) * T, (y + 1.5) * T, FRONTPOSTEN.radius * T).fill({ color: farbe, alpha: flaeche }).stroke({ width: 3, color: farbe, alpha: rand });
  }

  /** Bauvorschau: halbtransparente Gebäude, Brückenweg und Abriss-Markierung */
  vorschau(geister: Geist[], weg: number[] = [], abriss: { felder: number[] } | null = null, markiert: number[] = [], rahmen: [number, number, number, number] | null = null) {
    this.oben.removeChildren().forEach((c) => c.destroy());
    const g = new Graphics();
    this.oben.addChild(g);
    for (const f of weg) g.circle(((f % W) + 0.5) * T, (Math.floor(f / W) + 0.5) * T, 5).fill({ color: 0x3aa0ff, alpha: 0.9 });
    for (const q of geister) {
      const breit = GEBAEUDE[q.art as Art].breit === 2 ? 2 : 1;
      const felder: number[] = [];
      if (q.art === 'posten') {
        this.reichweite(g, q.x, q.y, q.ok ? 0x3aa0ff : 0xff4a4a, 0.08, 0.9);
        for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (inKarte(q.x + i, q.y + j)) felder.push(feld(q.x + i, q.y + j));
      } else
        for (let i = 0; i < breit; i++) {
          const seite = (q.dir + (q.spiegel ? 3 : 1)) % 4, x = q.x + i * DX[seite], y = q.y + i * DY[seite];
          if (inKarte(x, y)) felder.push(feld(x, y));
        }
      if (!felder.length) continue;
      const kurve = q.kurve ?? 0;
      const s = new Sprite(q.art === 'band' ? this.bandTextur(kurve, this.ich) : this.bild(q.art, this.ich, q.dir));
      this.lege(s, q.art, felder, q.dir, q.spiegel && (breit === 2 || q.art === 'filter' || q.art === 'rotor'));
      s.alpha = 0.65;
      if (!q.ok) s.tint = 0xff4a4a;
      this.oben.addChild(s);
      this.legeSchilder(q.art, felder, q.dir, this.oben, 0.8);
    }
    if (abriss) for (const f of abriss.felder) g.rect((f % W) * T, Math.floor(f / W) * T, T, T).fill({ color: 0xff4a4a, alpha: 0.4 });
    for (const f of markiert) g.rect((f % W) * T, Math.floor(f / W) * T, T, T).fill({ color: 0xffd23f, alpha: 0.35 });
    if (rahmen) {
      const [ax, ay, bx, by] = rahmen;
      g.rect(Math.min(ax, bx) * T, Math.min(ay, by) * T, (Math.abs(bx - ax) + 1) * T, (Math.abs(by - ay) + 1) * T).fill({ color: 0xffd23f, alpha: 0.08 }).stroke({ width: 2, color: 0xffd23f });
    }
  }
}
