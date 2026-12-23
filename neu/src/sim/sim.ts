// Zustand, Befehle, Tick-Ablauf, Prüfsumme. Rechnet nur mit ganzen Zahlen.
import { Forschung, FORSCHUNG, FRONTPOSTEN, GEBAEUDE, GEBIET, KARTE, STUFEN, TICKS_PRO_SEKUNDE, UEBUNG, SIEG, Sieg } from '../config';
import { Gebiet, gebietSchritt, postenSchritt } from './gebiet';
import { Eingang, postenEingang, vortexEingaenge } from './anschluss';
import { canon } from './formen';
import { lochKarte, vorkommenKarte } from './karte';
import { ausgeben, maschinenEingang, maschinenFertig, maschinenStart } from './maschinen';
import { Art, felder, gegen, H, richtung, W } from './raster';
import { bauverbot } from './regeln';
import { KLASSISCH, Satz, stufenWaren, zieheSatz } from './satz';
import { stufeVon } from './stufen';
import { graben, transportSchritt, tunnelAusgeben } from './transport';

export type Befehl =
  | { t: 'place'; p: number; art: Art; x: number; y: number; dir: number; spiegel?: boolean; filter?: number }
  /** Untergrund von (x0, y0) nach (x1, y1). dir: Laufrichtung am Ausstieg, einDir: am Einstieg (sonst wie dir) */
  | { t: 'dig'; p: number; x0: number; y0: number; x1: number; y1: number; dir: number; einDir?: number }
  | { t: 'remove'; p: number; x: number; y: number }
  | { t: 'research'; p: number; was: Forschung };

/** auch Werte aus dem Netz: alles Unbekannte wird zum Standard */
function gueltig(w?: Sieg): Sieg {
  if (w?.art === 'zerstoerung') return { art: 'zerstoerung', wert: 0 };
  if ((w?.art === 'zeit' || w?.art === 'gebiet') && w.wert >= 1) return { art: w.art, wert: Math.min(Math.floor(w.wert), w.art === 'gebiet' ? 100 : 600) };
  return { ...SIEG };
}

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
  // Frontposten
  vorrat: number[]; // wartende Formen als Stufen
  brennt: number; // Ticks, die die laufende Form noch reicht
  kraft: number; // Druckfaktor der laufenden Form, 0 = keine
  aufbau: number; // Ticks seit dem Bau, in denen er gedrückt hat
  uebung: number; // Übungsgegner: feste Stufe ohne Nachschub, 0 = normaler Posten
  spiegel: boolean; // zweites Feld links statt rechts; beim Filter: Ausschuss nach links
  filter: number; // Filter: diese Ware geht geradeaus, 0 = jede Zielform, die gerade zählt
}

export interface Seite {
  forschung: Record<Forschung, number>; // erledigte Schritte
  punkte: number; // noch nicht ausgegeben
  geliefert: number[]; // je Stufe 1..5 an Index 0..4
}

export interface Optionen {
  ohneVorkommen?: boolean; // Werkbank für Tests: ohne Vorkommen und Löcher
  sieg?: Sieg;
  frei?: boolean; // Werkbank: kein Gebiet, alles freigeschaltet (Tests und Lasttest)
  uebung?: boolean; // Seite 1 ist der Übungsgegner
  wechselnd?: boolean; // Zielformen und Vorkommen aus dem Startwert ziehen (jede Partie im Spiel)
}

const filterWert = (w = 0) => (Number.isSafeInteger(w) && w > 0 ? w : 0);

export class Sim {
  tick = 0;
  vorkommen: number[];
  loch: Uint8Array;
  readonly sieg: Sieg;
  bauten = new Map<number, Bau>();
  belegt = new Int32Array(W * H); // Gebäude-ID je Feld
  unter = new Int32Array(W * H); // Untergrund: ID des Einstiegs, dessen Weg hier läuft
  naechste = 1;
  stand = 0; // zählt jede Änderung an Gebäuden, nur für die Anzeige
  befehle: Befehl[] = [];
  seiten: Seite[];
  gebiet = new Gebiet();
  sieger = -1; // 0, 1 oder 2 = unentschieden
  grund: '' | 'vortex' | 'zeit' | 'gebiet' = '';
  readonly frei: boolean;
  readonly uebung: boolean;
  readonly satz: Satz;
  private readonly ziele: number[];

  constructor(seed = 1, opt: Optionen = {}) {
    this.frei = !!opt.frei;
    this.uebung = !!opt.uebung;
    this.seiten = [0, 1].map(() => ({
      forschung: { stufe: this.frei ? FORSCHUNG.stufe.length : 0, posten: this.frei ? FORSCHUNG.posten.length : 0, band: 0, maschine: 0, druck: 0, tunnel: this.frei ? FORSCHUNG.tunnel.length : 0, eingang: this.frei ? FORSCHUNG.eingang.length : 0 },
      punkte: 0,
      geliefert: STUFEN.map(() => 0),
    }));
    this.satz = opt.wechselnd ? zieheSatz(seed) : KLASSISCH;
    this.ziele = stufenWaren(this.satz);
    this.sieg = gueltig(opt.sieg);
    this.loch = opt.ohneVorkommen ? new Uint8Array(W * H) : lochKarte();
    this.vorkommen = opt.ohneVorkommen ? new Array<number>(W * H).fill(0) : vorkommenKarte(seed, this.satz);
    const { x, y } = KARTE.vortex, n = GEBAEUDE.vortex.breit;
    this.setze('vortex', 0, x, y, 0);
    this.setze('vortex', 1, W - x - n, H - y - n, 2);
    for (let p = 0; p < 2; p++) this.gebiet.start(this.vortex(p), p);
  }

  vortex(p: number): Bau {
    return this.bauten.get(p + 1)!; // die ersten beiden Gebäude
  }

  /** wo Vortex oder Frontposten gerade Ware annehmen */
  eingaenge(b: Bau): Eingang[] {
    return b.art === 'vortex' ? vortexEingaenge(b.x, b.y, b.p, 1 + this.seiten[b.p].forschung.eingang)
      : b.art === 'posten' ? [postenEingang(b.x, b.y, b.dir)] : [];
  }

  private istEingang(b: Bau, f: number, d: number) {
    return this.eingaenge(b).some((e) => e.f === f && e.d === d);
  }

  /** höchste erforschte Stufe */
  stufe(p: number) {
    return 1 + this.seiten[p].forschung.stufe;
  }

  /** Stufe, mit der die Ware an Front oder Vortex zählt; 0 = wird nicht angenommen */
  zaehlt(p: number, ware: number) {
    const s = stufeVon(ware, this.ziele);
    return s <= this.stufe(p) ? s : 0;
  }

  posten(p: number) {
    let n = 0;
    for (const b of this.bauten.values()) if (b.art === 'posten' && b.p === p) n++;
    return n;
  }

  bei(x: number, y: number): Bau | undefined {
    return x >= 0 && y >= 0 && x < W && y < H ? this.bauten.get(this.belegt[y * W + x]) : undefined;
  }

  /** Legt ein Gebäude ohne Regelprüfung an; die Felder müssen frei sein */
  setze(art: Art, p: number, x: number, y: number, dir: number, spiegel = false, filter = 0): Bau {
    const b: Bau = {
      id: this.naechste++, art, p, x, y, dir, spiegel: spiegel && (GEBAEUDE[art].breit === 2 || art === 'filter'), filter, felder: felder(art, x, y, dir, spiegel)!,
      ware: 0, alter: 0, rr: 0, ein: [0, 0], aus: [0, 0], arbeit: [], laeuft: false, fortschritt: 0, warte: 0,
      partner: 0, einstieg: false, weg: [], schlange: [], vorrat: [], brennt: 0, kraft: 0, aufbau: 0, uebung: 0,
    };
    this.bauten.set(b.id, b);
    this.stand++;
    for (const f of b.felder) this.belegt[f] = b.id;
    return b;
  }

  darfSetzen(art: Art, x: number, y: number, dir: number, p = 0, spiegel = false): boolean {
    return bauverbot(art, felder(art, x, y, dir, spiegel), {
      belegt: (f) => !!this.belegt[f],
      eigen: (f) => this.eigen(p, f),
      vorkommen: (f) => this.vorkommen[f],
      loch: (f) => !!this.loch[f],
      stufe: this.stufe(p),
      posten: art === 'posten' ? this.posten(p) : 0,
      postenMax: 1 + this.seiten[p].forschung.posten,
    }) === null;
  }

  /** Darf die Seite hier bauen? */
  eigen(p: number, f: number) {
    return this.frei || this.gebiet.besitzer(f) === p + 1;
  }

  erforsche(p: number, was: Forschung) {
    const s = this.seiten[p], kosten = FORSCHUNG[was]?.[s.forschung[was]];
    if (kosten === undefined || s.punkte < kosten) return;
    s.punkte -= kosten;
    s.forschung[was]++;
    this.stand++; // neue Eingänge am Vortex muss die Anzeige zeichnen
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
      else if (c.art === 'filter' && alt?.art === 'filter' && alt.p === c.p) { // Filter umstellen
        alt.dir = dir;
        alt.spiegel = !!c.spiegel;
        alt.filter = filterWert(c.filter);
        this.stand++;
      }
      else if ((c.art === 'verteiler' || c.art === 'filter') && alt?.art === 'band' && alt.p === c.p && this.eigen(c.p, alt.felder[0])) {
        // Verteiler oder Filter auf ein eigenes Band: er übernimmt Richtung und Ware
        this.entferne(alt);
        const neu = this.setze(c.art, c.p, c.x, c.y, alt.dir, c.spiegel, filterWert(c.filter));
        neu.ware = alt.ware;
        neu.alter = alt.alter;
      }
      else if (this.darfSetzen(c.art, c.x, c.y, dir, c.p, c.spiegel)) this.setze(c.art, c.p, c.x, c.y, dir, c.spiegel, c.art === 'filter' ? filterWert(c.filter) : 0);
    } else if (c.t === 'dig') graben(this, c);
    else if (c.t === 'research') this.erforsche(c.p, c.was);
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
      case 'filter':
        if (b.ware || !this.passtTransport(b, d)) return false;
        b.ware = ware;
        b.alter = 0;
        return true;
      case 'muell':
        return true;
      case 'posten': {
        const stufe = this.zaehlt(p, ware);
        if (!stufe || b.uebung || b.vorrat.length >= FRONTPOSTEN.vorrat || !this.istEingang(b, f, d)) return false;
        b.vorrat.push(stufe);
        return true;
      }
      case 'vortex': {
        const stufe = this.zaehlt(p, ware);
        if (!stufe || !this.istEingang(b, f, d)) return false;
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
    if (b.art === 'filter') return d === b.dir;
    return b.art === 'band' && d !== gegen(b.dir); // hinten und seitlich
  }

  /** Richtung, in die ein Transportfeld diese Ware weitergibt (außer Verteiler) */
  ausgang(b: Bau, ware: number): number {
    if (b.art !== 'filter') return b.dir;
    const durch = b.filter ? canon(ware) === canon(b.filter) : this.zaehlt(b.p, ware) > 0;
    return durch ? b.dir : richtung(b.dir + (b.spiegel ? 3 : 1));
  }

  /** Übungsgegner nach Zeitplan */
  private ueben() {
    for (const e of UEBUNG) {
      if (this.tick !== e.minute * 60 * TICKS_PRO_SEKUNDE) continue;
      for (const b of this.bauten.values()) if (b.uebung) b.uebung = e.stufe;
      for (const l of e.neu) {
        const n = GEBAEUDE.posten.breit, x = W - l.x - n, y = H - l.y - n;
        const fs = felder('posten', x, y, 0)!;
        if (fs.every((f) => !this.belegt[f] && !this.loch[f] && this.gebiet.besitzer(f) === 2)) this.setze('posten', 1, x, y, 0).uebung = e.stufe;
      }
    }
  }

  schritt() {
    if (this.sieger >= 0) return;
    if (this.uebung) this.ueben();
    const befehle = this.befehle;
    this.befehle = [];
    for (const c of befehle) this.anwenden(c);
    maschinenFertig(this);
    transportSchritt(this);
    tunnelAusgeben(this);
    ausgeben(this);
    maschinenStart(this);
    postenSchritt(this);
    this.tick++;
    if (!this.frei && this.tick % GEBIET.alle === 0) gebietSchritt(this);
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
      [b.id, Object.keys(GEBAEUDE).indexOf(b.art), b.p, b.x, b.y, b.dir, +b.spiegel, b.ware, b.alter, b.rr,
        +b.laeuft, b.fortschritt, b.warte, b.partner, +b.einstieg, b.brennt, b.kraft, b.aufbau, b.uebung, b.filter].forEach(add);
      liste(b.ein); liste(b.aus); liste(b.arbeit); liste(b.weg); liste(b.schlange.flat()); liste(b.vorrat);
    }
    for (const s of this.seiten) {
      Object.values(s.forschung).forEach(add); add(s.punkte); liste(s.geliefert);
    }
    this.gebiet.wert.forEach(add);
    this.gebiet.herr.forEach(add);
    add(this.sieger);
    return h >>> 0;
  }
}
