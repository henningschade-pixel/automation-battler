// Zustand, Befehle, Tick-Ablauf, Prüfsumme. Rechnet nur mit ganzen Zahlen.
import { Forschung, FORSCHUNG, FRONTPOSTEN, GEBAEUDE, GEBIET, KARTE, STUFEN, TICKS_PRO_SEKUNDE, UEBUNG, SIEG, Sieg, FARBE, MAX_SPIELER, KARTE4, POSTEN_MAX, MISSION, KARTEN_GRENZEN } from '../config';
import { Gebiet, gebietSchritt, postenSchritt } from './gebiet';
import { Eingang, postenEingaenge, vortexEingaenge } from './anschluss';
import { istForm } from './formen';
import { AUSGANG_DREH, gueltigeWeiche, Weiche, ZIELFORMEN } from './weiche';
import { lochKarte, punktLagen, turmLagen, vorkommenKarte, vorlageFuer } from './karte';
import { kartenInhalt, kartePasst, Landkarte } from './landkarte';
import { Auftrag, Mission, altlast, missionLiefern, missionSchritt, zieheMissionen } from './mission';
import { ausgeben, maschinenEingang, maschinenFertig, maschinenStart } from './maschinen';
import { Art, DX, DY, felder, gegen, H, inKarte, richtung, setzeMasse, W } from './raster';
import { bauverbot } from './regeln';
import { KLASSISCH, Satz, stufenWaren, zieheSatz } from './satz';
import { stufeVon } from './stufen';
import { graben, transportSchritt, tunnelAusgeben } from './transport';
import { RatenOption, Werte, werteFuer } from './werte';

/** wer: welcher Mensch an einer gemeinsamen Fabrik den Befehl gibt (0, 1, …); setzt der Gastgeber */
export type Befehl = { wer?: number } & (
  | { t: 'place'; p: number; art: Art; x: number; y: number; dir: number; spiegel?: boolean; filter?: number; weiche?: Weiche }
  /** Untergrund von (x0, y0) nach (x1, y1). dir: Laufrichtung am Ausstieg, einDir: am Einstieg (sonst wie dir) */
  | { t: 'dig'; p: number; x0: number; y0: number; x1: number; y1: number; dir: number; einDir?: number }
  | { t: 'remove'; p: number; x: number; y: number }
  | { t: 'leeren'; p: number; x: number; y: number } // Waren wegnehmen, das Gebäude bleibt
  | { t: 'research'; p: number; was: Forschung }
  /** einen erforschten Vortex-Eingang an eine freie Randstelle setzen (0..11, siehe anschluss.ts) */
  /** Rechteck für die anderen an der Fabrik sperren (an) oder die eigene Sperre aufheben */
  | { t: 'sperre'; p: number; x0: number; y0: number; x1: number; y1: number; an: boolean });

/** auch Werte aus dem Netz: alles Unbekannte wird zum Standard */
function gueltig(w?: Sieg): Sieg {
  if (w?.art === 'zerstoerung') return { art: 'zerstoerung', wert: 0 };
  if ((w?.art === 'zeit' || w?.art === 'gebiet') && w.wert >= 1) return { art: w.art, wert: Math.min(Math.floor(w.wert), w.art === 'gebiet' ? 100 : 600) };
  if (w?.art === 'capture') return { art: 'capture', wert: w.wert >= 1 ? Math.min(Math.floor(w.wert), KARTEN_GRENZEN.punkte) : 0 };
  return { ...SIEG };
}

/** Festes Gebäude der Karte: es hat einen eigenen Besitzer und wird nach und nach übernommen */
export interface Staette {
  art: 'turm' | 'punkt';
  x: number; // linke obere Ecke
  y: number;
  herr: number; // 0 niemand, sonst Team + 1
  anspruch: number; // Team + 1, das gerade übernimmt
  zeit: number; // Ticks Fortschritt der Übernahme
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
  rest: number; // Ticks, die die letzte Ware auf diesem Feld über den Takt hinaus hatte (nur mit Boost)
  rr: number; // Verteiler: nächste Seite
  her: number; // Laufrichtung, in der die letzte Ware ankam: ein Verteiler gibt nicht dorthin zurück
  // Maschinen
  ein: number[]; // wartende Ware je Eingang (links, rechts)
  gesammelt: number; // Stücke am Eingang, der mehrere braucht (EINGANG_MENGE)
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
  schub: number; // Druckleistung in Tausendsteln eines Stücks der Stufe 1 bei Grundtempo
  kraft: number; // Druckfaktor der laufenden Form, 0 = keine
  reich: number; // Felder, so weit wirkt sein Druck: nach der zuletzt verbrauchten Stufe
  aufbau: number; // Ticks seit dem Bau, in denen er gedrückt hat
  uebung: number; // Übungsgegner: feste Stufe ohne Nachschub, 0 = normaler Posten
  spiegel: boolean; // zweites Feld links statt rechts; Filter: der Rest geht nach links; Rotor: gegen den Uhrzeigersinn
  filter: number; // Extraktor im Entwurf: diese Ware fördert er
  weiche?: Weiche; // Filter: was an welchem Ausgang herauskommt
  stueck: number; // so viel hat er hergestellt bzw. geschluckt, nur für die Anzeige im Entwurf
  stueckTick: number; // wann zuletzt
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
  missionen?: boolean; // Missionen im Lauf der Partie; ohne Angabe wie wechselnd
  raten?: RatenOption; // zufällige oder eigene Takte und Farbmenge (Spieloption), sonst Standard
  /** Blaupausen-Entwurf: Werkbank, auf der Extraktoren überall stehen und ihre Ware gewählt wird */
  entwurf?: boolean;
  satz?: Satz; // Zielformen vorgeben statt ziehen (Entwurf: die der laufenden Partie)
  werte?: Werte;
  karte?: Landkarte; // Karte statt der eingebauten: mit zwei Vortexen zu zweit, mit vier für zwei gegen zwei
  /** Team je Spieler; die Länge ist die Spielerzahl. Ohne Angabe zwei Spieler gegeneinander */
  teams?: readonly number[];
}

/** Wert von `sieger`, wenn niemand gewinnt; 0 bis 3 ist das Siegerteam, -1 läuft noch */
export const UNENTSCHIEDEN = MAX_SPIELER;

/** auch Werte aus dem Netz: Teams 0..3, zwei bis vier Spieler, mindestens zwei Teams */
export function gueltigeTeams(t?: readonly number[]): number[] {
  const ok = Array.isArray(t) && t.length >= 2 && t.length <= MAX_SPIELER && t.every((n) => Number.isInteger(n) && n >= 0 && n < MAX_SPIELER) && new Set(t).size > 1;
  return ok ? [...t] : [0, 1];
}

const filterWert = (w = 0) => (Number.isSafeInteger(w) && (w > 0 || istForm(w)) ? w : 0);

export class Sim {
  tick = 0;
  vorkommen: number[];
  loch: Uint8Array;
  /** linke obere Ecke je Turm; seine Felder sind wie ein Loch nicht bebaubar */
  readonly tuerme: readonly (readonly [number, number])[];
  /** Siegpunkte, nur im Modus Capture; gesperrt wie Türme */
  readonly punkte: readonly (readonly [number, number])[];
  /** Türme, dann Siegpunkte */
  readonly staetten: Staette[];
  /** linke obere Ecke des Vortex je Seite */
  private readonly lagen: [number, number][];
  private readonly eigeneKarte: boolean;
  readonly sieg: Sieg;
  bauten = new Map<number, Bau>();
  belegt: Int32Array; // Gebäude-ID je Feld
  unter: Int32Array; // Untergrund: ID des Einstiegs, dessen Weg hier läuft
  sperre: Uint8Array; // je Feld: 0 frei, sonst 1 + 8 * Fabrik + wer
  sperrStand = 0; // zählt Änderungen, nur für die Anzeige
  naechste = 1;
  stand = 0; // zählt jede Änderung an Gebäuden, nur für die Anzeige
  befehle: Befehl[] = [];
  seiten: Seite[];
  gebiet: Gebiet;
  sieger = -1; // Siegerteam oder UNENTSCHIEDEN
  readonly teams: number[]; // Team je Spieler
  lebt: boolean[]; // false: Vortex gefallen, ausgeschieden
  grund: '' | 'vortex' | 'zeit' | 'gebiet' | 'punkte' = '';
  readonly frei: boolean;
  readonly uebung: boolean;
  readonly entwurf: boolean;
  readonly satz: Satz;
  readonly werte: Werte;
  private readonly ziele: number[];
  /** je Stufe die möglichen Formen; leer, wenn die Partie ohne läuft */
  readonly missionen: Mission[][];
  readonly gestartet: Mission[] = []; // in der Reihenfolge ihres Beginns
  auftrag: Auftrag | null = null; // die laufende
  wartetBis: number = MISSION.erste; // Tick, ab dem die nächste beginnen darf
  gewonnen = [-1, -1, -1, -1, -1]; // Siegerteam je Mission
  boost = [0, 0, 0, 0]; // je Team: Tick, bis zu dem es schneller ist
  /** ab welcher Stufe es welches Gebäude gibt */

  constructor(seed = 1, opt: Optionen = {}) {
    this.frei = !!opt.frei;
    this.uebung = !!opt.uebung;
    this.entwurf = !!opt.entwurf;
    this.werte = opt.werte ?? werteFuer(opt.raten, seed);
    this.teams = gueltigeTeams(opt.teams);
    const n4 = this.teams.length;
    this.lebt = this.teams.map(() => true);
    this.seiten = this.teams.map(() => ({
      forschung: { stufe: this.frei ? FORSCHUNG.stufe.length : 0, posten: this.frei ? FORSCHUNG.posten.length : 0, band: 0, foerderung: 0, maschine: 0, frontTempo: 0, tunnel: this.frei ? FORSCHUNG.tunnel.length : 0 },
      punkte: 0,
      geliefert: STUFEN.map(() => 0),
    }));
    const karte = opt.karte && kartePasst(opt.karte, this.teams) ? opt.karte : undefined;
    this.eigeneKarte = !!karte;
    const vorlage = vorlageFuer(n4);
    setzeMasse(karte?.breite ?? vorlage.breite, karte?.hoehe ?? vorlage.hoehe);
    this.belegt = new Int32Array(W * H);
    this.unter = new Int32Array(W * H);
    this.sperre = new Uint8Array(W * H);
    this.gebiet = new Gebiet();
    // ohne Auslosen ist auf einer eigenen Karte ein gemalter Kreis auch ein Kreis, Rot auch Rot
    const gezogen = opt.wechselnd ? zieheSatz(seed) : KLASSISCH;
    this.satz = opt.satz ?? (karte && !karte.auslosen ? { ...gezogen, formen: KLASSISCH.formen, farben: [FARBE.rot, FARBE.blau, FARBE.gelb] } : gezogen);
    const wunsch = gueltig(opt.sieg), capture = wunsch.art === 'capture';
    const n = GEBAEUDE.vortex.breit;
    this.lagen = karte ? karte.vortex.map(([x, y]) => [x, y]) : this.standardLagen(n4, n);
    const inhalt = karte && kartenInhalt(karte, this.satz, seed);
    this.loch = opt.ohneVorkommen ? new Uint8Array(W * H) : inhalt?.loch ?? lochKarte(n4);
    this.tuerme = opt.ohneVorkommen ? [] : karte ? karte.tuerme ?? [] : turmLagen(n4);
    this.punkte = !capture || opt.ohneVorkommen ? [] : karte ? karte.punkte ?? [] : punktLagen(n4);
    // eine Karte ohne Punkte taugt nicht für Capture: dann gilt der Standard
    const zahl = this.punkte.length;
    this.sieg = !capture ? wunsch : !zahl ? { ...SIEG } : { art: 'capture', wert: wunsch.wert ? Math.min(wunsch.wert, zahl) : Math.floor(zahl / 2) + 1 };
    const staette = (art: Staette['art']) => ([x, y]: readonly [number, number]): Staette => ({ art, x, y, herr: 0, anspruch: 0, zeit: 0 });
    this.staetten = [...this.tuerme.map(staette('turm')), ...this.punkte.map(staette('punkt'))];
    const n3 = GEBIET.zone;
    for (const [x, y] of [...this.tuerme, ...this.punkte]) for (let j = 0; j < n3; j++) for (let i = 0; i < n3; i++) this.loch[(y + j) * W + x + i] = 1;
    this.vorkommen = opt.ohneVorkommen ? new Array<number>(W * H).fill(0) : inhalt?.vorkommen ?? vorkommenKarte(seed, this.satz, n4);
    this.ziele = stufenWaren(this.satz);
    this.missionen = (opt.missionen ?? !!opt.wechselnd) ? zieheMissionen(seed, this.satz, this.vorkommen) : [];
    // die Werkbank für Blaupausen ist leer: kein Vortex, keine Zone
    if (this.entwurf) return;
    this.lagen.forEach(([x, y], p) => this.setze('vortex', p, x, y, this.front(p)));
    for (let p = 0; p < n4; p++) this.gebiet.start(this.vortex(p), this.teams[p]);
  }

  private standardLagen(spieler: number, n: number): [number, number][] {
    const { x, y } = vorlageFuer(spieler).vortex;
    const alle: [number, number][] = spieler <= 2
      ? [[x, y], [W - x - n, H - y - n]]
      : [[x, y], [W - y - n, x], [W - x - n, H - y - n], [y, H - x - n]];
    return alle.slice(0, spieler);
  }

  get spieler() {
    return this.teams.length;
  }

  verbuendet(p: number, q: number) {
    return this.teams[p] === this.teams[q];
  }

  /** Himmelsrichtung von der eigenen Basis zur gegnerischen; zu dritt und viert dreht sie mit dem Platz */
  front(p: number): number {
    if (this.spieler > 2 && !this.eigeneKarte) return richtung(KARTE4.vortex.front + p);
    // zur Mitte der gegnerischen Vortexe
    const feinde = this.lagen.filter((_, q) => !this.verbuendet(p, q));
    const dx = feinde.reduce((n, l) => n + l[0] - this.lagen[p][0], 0), dy = feinde.reduce((n, l) => n + l[1] - this.lagen[p][1], 0);
    return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 2) : dy > 0 ? 1 : 3;
  }

  vortex(p: number): Bau {
    return this.bauten.get(p + 1)!; // die ersten Gebäude
  }

  /** wo Vortex oder Frontposten Ware annehmen */
  eingaenge(b: Bau): Eingang[] {
    return b.art === 'vortex' ? vortexEingaenge(b.x, b.y, this.front(b.p))
      : b.art === 'posten' ? postenEingaenge(b.x, b.y, b.dir) : [];
  }

  private istEingang(b: Bau, f: number, d: number) {
    return this.eingaenge(b).some((e) => e.f === f && e.d === d);
  }


  /** hat das Team von p gerade den Boost einer Mission? */
  boostet(p: number) {
    return this.boost[this.teams[p]] > this.tick;
  }

  /** Prozent, um die der Boost gerade alles schneller macht, was die Fabrik von p tut */
  plus(p: number) {
    return this.boostet(p) ? MISSION.boost : 0;
  }

  /** ganze Zählschritte dieses Ticks: mit Boost ab und zu zwei, im Mittel genau so viel mehr */
  zaehltakte(p: number) {
    const b = this.plus(p);
    return 1 + Math.floor(((this.tick + 1) * b) / 100) - Math.floor((this.tick * b) / 100);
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
      id: this.naechste++, art, p, x, y, dir, spiegel: spiegel && (GEBAEUDE[art].breit === 2 || art === 'filter' || art === 'rotor'), filter, stueck: 0, stueckTick: 0, felder: felder(art, x, y, dir, spiegel)!,
      ware: 0, alter: 0, rest: 0, rr: 0, her: dir, ein: [0, 0], gesammelt: 0, aus: [0, 0], arbeit: [], laeuft: false, fortschritt: 0, warte: 0,
      partner: 0, einstieg: false, weg: [], schlange: [], vorrat: [], brennt: 0, schub: 0, kraft: 0, reich: 0, aufbau: 0, uebung: 0,
    };
    this.bauten.set(b.id, b);
    this.stand++;
    for (const f of b.felder) this.belegt[f] = b.id;
    return b;
  }

  /** eigenes Band: jedes andere Gebäude darf an seine Stelle */
  private eigenesBand(f: number, p: number) {
    const b = this.bauten.get(this.belegt[f] ?? 0);
    return b?.art === 'band' && b.p === p;
  }

  darfSetzen(art: Art, x: number, y: number, dir: number, p = 0, spiegel = false): boolean {
    return bauverbot(art, felder(art, x, y, dir, spiegel), {
      belegt: (f) => !!this.belegt[f] && (art === 'band' || !this.eigenesBand(f, p)),
      eigen: (f) => this.eigen(p, f),
      vorkommen: (f) => this.vorkommen[f],
      loch: (f) => !!this.loch[f],
      stufe: this.stufe(p),
      posten: art === 'posten' ? this.posten(p) : 0,
      postenMax: POSTEN_MAX[this.seiten[p].forschung.posten],
    }) === null;
  }

  /** Darf die Seite hier bauen? */
  eigen(p: number, f: number) {
    return this.frei || this.gebiet.besitzer(f) === this.teams[p] + 1;
  }

  /** Hat jemand anderes an derselben Fabrik das Feld gesperrt? Sperren fremder Fabriken gelten nicht */
  gesperrtFuer(f: number, p: number, wer = 0) {
    const s = this.sperre[f];
    return !!s && (s - 1) >> 3 === p && ((s - 1) & 7) !== wer;
  }

  private sperren(c: Extract<Befehl, { t: 'sperre' }>) {
    const ich = 1 + 8 * c.p + (c.wer ?? 0);
    for (let y = Math.max(0, Math.min(c.y0, c.y1)); y <= Math.min(H - 1, Math.max(c.y0, c.y1)); y++)
      for (let x = Math.max(0, Math.min(c.x0, c.x1)); x <= Math.min(W - 1, Math.max(c.x0, c.x1)); x++) {
        const f = y * W + x, alt = this.sperre[f];
        // eine Sperre der eigenen Fabrik bleibt beim anderen; die eines Gegners auf erobertem Boden verfällt
        if (c.an && (!alt || (alt - 1) >> 3 !== c.p)) this.sperre[f] = ich;
        else if (!c.an && alt === ich) this.sperre[f] = 0;
      }
    this.sperrStand++;
  }

  /** Rührt der Befehl an ein Feld, das der Partner gesperrt hat? */
  private verwehrt(c: Exclude<Befehl, { t: 'research' | 'sperre' }>): boolean {
    const nein = (f: number) => this.gesperrtFuer(f, c.p, c.wer);
    // Brücken verschwinden an beiden Enden: beide zählen
    const ganz = (b?: Bau) => (b ? [...b.felder, ...(this.bauten.get(b.partner)?.felder ?? [])] : []);
    if (c.t === 'place') return [...(felder(c.art, c.x, c.y, richtung(c.dir), c.spiegel) ?? []), ...ganz(this.bei(c.x, c.y))].some(nein);
    if (c.t === 'remove' || c.t === 'leeren') return ganz(this.bei(c.x, c.y)).some(nein);
    return [[c.x0, c.y0], [c.x1, c.y1]].some(([x, y]) => inKarte(x, y) && nein(y * W + x));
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
    if (this.entwurf && b.art === 'extraktor') this.vorkommen[b.felder[0]] = 0;
    for (const f of b.weg) this.unter[f] = 0;
    const o = this.bauten.get(b.partner);
    if (o) { // Ein- und Ausstieg gehören zusammen
      o.partner = 0;
      this.entferne(o);
    }
  }

  /** Ware vom Band nehmen oder aus den Eingängen einer Maschine; eine Brücke wird an beiden Enden leer */
  private leere(p: number, b?: Bau) {
    if (!b || b.p !== p || b.art === 'vortex') return;
    for (const q of [b, this.bauten.get(b.partner)]) {
      if (!q) continue;
      q.ware = 0;
      q.schlange = [];
      q.ein = [0, 0];
      q.gesammelt = 0;
    }
  }

  anwenden(c: Befehl) {
    if (!this.lebt[c.p]) return; // unbekannt oder ausgeschieden
    if (c.t === 'sperre') return this.sperren(c);
    if (c.t !== 'research' && this.verwehrt(c)) return;
    if (c.t === 'place') {
      const dir = richtung(c.dir), alt = this.bei(c.x, c.y);
      const weiche = c.art === 'filter' ? gueltigeWeiche(c.weiche, c.filter) : undefined;
      const quelle = this.entwurf && c.art === 'extraktor' ? filterWert(c.filter) : 0;
      // nur im Entwurf: der Extraktor bringt sein Vorkommen selbst mit
      if (quelle && inKarte(c.x, c.y) && (!alt || (alt.p === c.p && (alt.art === 'band' || alt.art === 'extraktor')))) this.vorkommen[c.y * W + c.x] = quelle;
      if (quelle && alt?.art === 'extraktor' && alt.p === c.p) { alt.dir = dir; alt.filter = quelle; this.stand++; }
      else if (c.art === 'band' && alt?.art === 'band' && alt.p === c.p) { alt.dir = dir; this.stand++; } // Band umdrehen, Ware bleibt liegen
      else if (c.art === 'filter' && alt?.art === 'filter' && alt.p === c.p) { // Filter umstellen
        alt.dir = dir;
        alt.spiegel = !!c.spiegel;
        alt.weiche = weiche;
        this.stand++;
      }
      else if ((c.art === 'verteiler' || c.art === 'filter') && alt?.art === 'band' && alt.p === c.p && this.eigen(c.p, alt.felder[0])) {
        // Verteiler oder Filter auf ein eigenes Band: er übernimmt Richtung und Ware
        this.entferne(alt);
        const neu = this.setze(c.art, c.p, c.x, c.y, alt.dir, c.spiegel);
        neu.weiche = weiche;
        neu.ware = alt.ware;
        neu.alter = alt.alter;
      }
      else if (this.darfSetzen(c.art, c.x, c.y, dir, c.p, c.spiegel)) {
        for (const f of felder(c.art, c.x, c.y, dir, c.spiegel)!) if (this.belegt[f]) this.entferne(this.bauten.get(this.belegt[f])!); // Bänder darunter
        this.setze(c.art, c.p, c.x, c.y, dir, c.spiegel, quelle).weiche = weiche;
      }
    } else if (c.t === 'dig') graben(this, c);
    else if (c.t === 'research') this.erforsche(c.p, c.was);
    else if (c.t === 'leeren') this.leere(c.p, this.bei(c.x, c.y));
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
    if (!b || b.p !== p || f < 0 || !this.lebt[p]) return false;
    switch (b.art) {
      case 'band':
      case 'verteiler':
      case 'untergrund':
      case 'filter':
        if (b.ware || !this.passtTransport(b, d)) return false;
        b.ware = ware;
        b.alter = b.rest;
        b.her = d;
        return true;
      case 'muell':
        this.zaehle(b);
        return true;
      case 'posten': {
        const stufe = this.zaehlt(p, ware);
        if (!stufe || b.uebung || b.vorrat.length >= FRONTPOSTEN.vorrat || !this.istEingang(b, f, d)) return false;
        b.vorrat.push(stufe);
        return true;
      }
      case 'vortex': {
        if (!this.istEingang(b, f, d)) return false;
        const stufe = this.zaehlt(p, ware);
        const mission = this.auftrag?.stufe;
        if (!stufe) { // eine Missionsform bringt die Punkte ihrer Stufe, zählt aber nicht als Zielform
          if (!missionLiefern(this, p, ware)) return altlast(this, ware);
          this.seiten[p].punkte += STUFEN[mission! - 1].wert;
          return true;
        }
        this.zaehle(b);
        this.seiten[p].punkte += STUFEN[stufe - 1].wert;
        this.seiten[p].geliefert[stufe - 1]++;
        return true;
      }
      default:
        return maschinenEingang(this.werte, b, f, d, ware);
    }
  }

  zaehle(b: Bau) {
    b.stueck++;
    b.stueckTick = this.tick;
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
    const weiche = b.weiche!;
    // eine genannte Ware geht vor „Zielformen“; was nirgends steht, geht zur Restseite
    let a = weiche.findIndex((l) => l.includes(ware));
    if (a < 0 && this.zaehlt(b.p, ware) > 0) a = weiche.findIndex((l) => l.includes(ZIELFORMEN));
    return richtung(b.dir + (a < 0 ? (b.spiegel ? 3 : 1) : AUSGANG_DREH[a]));
  }

  /** Übungsgegner nach Zeitplan */
  private ueben() {
    for (const e of UEBUNG) {
      if (this.tick !== e.minute * 60 * TICKS_PRO_SEKUNDE) continue;
      for (const b of this.bauten.values()) if (b.uebung) b.uebung = e.stufe;
      for (const l of e.neu) {
        // die Lagen gelten für die Standardkarte: hier als "so weit nach vorn, so weit zur Seite" vom eigenen Vortex
        const [vx, vy] = this.lagen[1], d = this.front(1), q = richtung(d + 1);
        const vor = l.x - KARTE.vortex.x, seite = l.y - KARTE.vortex.y;
        const x = vx + vor * DX[d] + seite * DX[q], y = vy + vor * DY[d] + seite * DY[q];
        const fs = felder('posten', x, y, 0);
        if (fs?.every((f) => !this.belegt[f] && !this.loch[f] && this.gebiet.besitzer(f) === this.teams[1] + 1)) this.setze('posten', 1, x, y, 0).uebung = e.stufe;
      }
    }
  }

  schritt() {
    if (this.sieger >= 0) return;
    if (this.uebung) this.ueben();
    const befehle = this.befehle;
    this.befehle = [];
    for (const c of befehle) this.anwenden(c);
    missionSchritt(this);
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
    const liste = (l: readonly number[]) => { add(l.length); l.forEach(add); };
    add(this.tick);
    add(this.naechste);
    liste(this.vorkommen);
    for (const b of this.bauten.values()) {
      [b.id, Object.keys(GEBAEUDE).indexOf(b.art), b.p, b.x, b.y, b.dir, +b.spiegel, b.ware, b.alter, b.rest, b.rr, b.her,
        +b.laeuft, b.fortschritt, b.warte, b.partner, +b.einstieg, b.brennt, b.schub, b.kraft, b.reich, b.aufbau, b.uebung, b.filter, b.gesammelt].forEach(add);
      b.weiche?.forEach(liste);
      liste(b.ein); liste(b.aus); liste(b.arbeit); liste(b.weg); liste(b.schlange.flat()); liste(b.vorrat);
    }
    this.teams.forEach(add);
    this.sperre.forEach(add);
    this.lebt.forEach((l) => add(+l));
    for (const s of this.seiten) {
      Object.values(s.forschung).forEach(add); add(s.punkte); liste(s.geliefert);
    }
    this.gebiet.wert.forEach(add);
    this.gebiet.herr.forEach(add);
    this.gebiet.anspruch.forEach(add);
    for (const q of this.staetten) { add(q.herr); add(q.anspruch); add(q.zeit); }
    add(this.sieger);
    this.boost.forEach(add);
    this.gewonnen.forEach(add);
    add(this.gestartet.length);
    add(this.wartetBis);
    if (this.auftrag) { add(this.auftrag.nr); add(this.auftrag.stufe); add(this.auftrag.ware); add(this.auftrag.bis); liste(this.auftrag.stand); }
    return h >>> 0;
  }
}
