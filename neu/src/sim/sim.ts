// Zustand, Befehle, Tick-Ablauf, Prüfsumme. Rechnet nur mit ganzen Zahlen.
import { GEBAEUDE, KARTE, STUFEN } from '../config';
import { vorkommenKarte } from './karte';
import { ausgeben, maschinenEingang, maschinenFertig, maschinenStart } from './maschinen';
import { Art, felder, gegen, H, richtung, W } from './raster';
import { stufeVon } from './stufen';
import { graben, transportSchritt, tunnelAusgeben } from './transport';

export type Befehl =
  | { t: 'place'; p: number; art: Art; x: number; y: number; dir: number }
  /** Untergrund von (x0, y0) nach (x1, y1). dir: Laufrichtung am Ausstieg, einDir: am Einstieg (sonst wie dir) */
  | { t: 'dig'; p: number; x0: number; y0: number; x1: number; y1: number; dir: number; einDir?: number }
  | { t: 'remove'; p: number; x: number; y: number };

export interface Bau {
  id: number;
  art: Art;
  p: number;
  x: number;
  y: number;
  dir: number;
  felder: number[];
  // Transport (Band, Verteiler, Schächte): eine Ware je Feld
  ware: number;
  alter: number; // Ticks auf diesem Feld, zählt beim Warten weiter
  rr: number; // Verteiler: nächste Seite
  // Maschinen
  ein: number[]; // wartende Ware je Eingang (links, rechts)
  aus: number[]; // fertige Ware je Ausgang (links, rechts)
  arbeit: number[]; // Ware in Bearbeitung
  laeuft: boolean;
  fortschritt: number; // in Hundertstel-Ticks
  warte: number; // Ticks, die der Ausgang schon blockiert ist
  // Untergrund
  partner: number; // Gegenstück, 0 = kein Schacht
  einstieg: boolean;
  weg: number[]; // nur Einstieg: Felder unter der Erde
  schlange: [ware: number, ankunft: number][]; // nur Einstieg: unterwegs
}

export interface Seite {
  forschung: { band: number; maschine: number };
  punkte: number;
  geliefert: number[]; // je Stufe 1..5 an Index 0..4
}

export class Sim {
  tick = 0;
  vorkommen: number[];
  bauten = new Map<number, Bau>();
  belegt = new Int32Array(W * H); // Gebäude-ID je Feld
  unter = new Int32Array(W * H); // Untergrund: ID des Einstiegs, dessen Weg hier läuft
  naechste = 1;
  stand = 0; // zählt jede Änderung an Gebäuden, nur für die Anzeige
  befehle: Befehl[] = [];
  seiten: Seite[] = [0, 1].map(() => ({ forschung: { band: 0, maschine: 0 }, punkte: 0, geliefert: STUFEN.map(() => 0) }));

  constructor(seed = 1, opt: { ohneVorkommen?: boolean } = {}) {
    this.vorkommen = opt.ohneVorkommen ? new Array<number>(W * H).fill(0) : vorkommenKarte(seed);
    const { x, y } = KARTE.vortex, n = GEBAEUDE.vortex.breit;
    this.setze('vortex', 0, x, y, 0);
    this.setze('vortex', 1, W - x - n, H - y - n, 2);
  }

  bei(x: number, y: number): Bau | undefined {
    return x >= 0 && y >= 0 && x < W && y < H ? this.bauten.get(this.belegt[y * W + x]) : undefined;
  }

  /** Legt ein Gebäude ohne Regelprüfung an; die Felder müssen frei sein */
  setze(art: Art, p: number, x: number, y: number, dir: number): Bau {
    const b: Bau = {
      id: this.naechste++, art, p, x, y, dir, felder: felder(art, x, y, dir)!,
      ware: 0, alter: 0, rr: 0, ein: [0, 0], aus: [0, 0], arbeit: [], laeuft: false, fortschritt: 0, warte: 0,
      partner: 0, einstieg: false, weg: [], schlange: [],
    };
    this.bauten.set(b.id, b);
    this.stand++;
    for (const f of b.felder) this.belegt[f] = b.id;
    return b;
  }

  darfSetzen(art: Art, x: number, y: number, dir: number): boolean {
    if (art === 'vortex' || art === 'untergrund') return false;
    const fs = felder(art, x, y, dir);
    if (!fs || fs.some((f) => this.belegt[f])) return false;
    return art !== 'extraktor' || this.vorkommen[fs[0]] > 0;
  }

  entferne(b: Bau) {
    this.bauten.delete(b.id);
    this.stand++;
    for (const f of b.felder) this.belegt[f] = 0;
    for (const f of b.weg) this.unter[f] = 0;
    const o = this.bauten.get(b.partner);
    if (o) { // Ein- und Ausstieg gehören zusammen
      o.partner = 0;
      this.entferne(o);
    }
  }

  anwenden(c: Befehl) {
    if (c.t === 'place') {
      const dir = richtung(c.dir), alt = this.bei(c.x, c.y);
      if (c.art === 'band' && alt?.art === 'band' && alt.p === c.p) { alt.dir = dir; this.stand++; } // Band umdrehen, Ware bleibt liegen
      else if (this.darfSetzen(c.art, c.x, c.y, dir)) this.setze(c.art, c.p, c.x, c.y, dir);
    } else if (c.t === 'dig') graben(this, c);
    else {
      const b = this.bei(c.x, c.y);
      if (b && b.p === c.p && b.art !== 'vortex') this.entferne(b);
    }
  }

  /**
   * Die eine Übergabe für alle Gebäude: Ware, die sich in Richtung d auf das Feld f bewegt.
   * Liefert true, wenn sie angenommen wurde.
   */
  annehmen(p: number, f: number, d: number, ware: number): boolean {
    const b = this.bauten.get(this.belegt[f] ?? 0);
    if (!b || b.p !== p || f < 0) return false;
    switch (b.art) {
      case 'band':
      case 'verteiler':
      case 'untergrund':
        if (b.ware || !this.passtTransport(b, d)) return false;
        b.ware = ware;
        b.alter = 0;
        return true;
      case 'muell':
        return true;
      case 'vortex': {
        const stufe = stufeVon(ware);
        if (!stufe) return false;
        this.seiten[p].punkte += STUFEN[stufe - 1].punkte;
        this.seiten[p].geliefert[stufe - 1]++;
        return true;
      }
      default:
        return maschinenEingang(b, f, d, ware);
    }
  }

  /** Nimmt ein Transportfeld Ware an, die in Richtung d ankommt? */
  passtTransport(b: Bau, d: number): boolean {
    if (b.art === 'verteiler') return true;
    if (b.art === 'untergrund') return b.einstieg && d === b.dir; // nur von hinten
    return b.art === 'band' && d !== gegen(b.dir); // hinten und seitlich
  }

  schritt() {
    const befehle = this.befehle;
    this.befehle = [];
    for (const c of befehle) this.anwenden(c);
    maschinenFertig(this);
    transportSchritt(this);
    tunnelAusgeben(this);
    ausgeben(this);
    maschinenStart(this);
    this.tick++;
  }

  /** FNV-1a über den ganzen Zustand. Waren sind größer als 32 Bit: beide Hälften zählen. */
  pruefsumme(): number {
    let h = 2166136261;
    const add = (n: number) => {
      h = Math.imul(h ^ (n | 0), 16777619);
      h = Math.imul(h ^ Math.floor(n / 2 ** 32), 16777619);
    };
    const liste = (l: number[]) => { add(l.length); l.forEach(add); };
    add(this.tick);
    add(this.naechste);
    liste(this.vorkommen);
    for (const b of this.bauten.values()) {
      [b.id, Object.keys(GEBAEUDE).indexOf(b.art), b.p, b.x, b.y, b.dir, b.ware, b.alter, b.rr,
        +b.laeuft, b.fortschritt, b.warte, b.partner, +b.einstieg].forEach(add);
      liste(b.ein); liste(b.aus); liste(b.arbeit); liste(b.weg); liste(b.schlange.flat());
    }
    for (const s of this.seiten) {
      add(s.forschung.band); add(s.forschung.maschine); add(s.punkte); liste(s.geliefert);
    }
    return h >>> 0;
  }
}
