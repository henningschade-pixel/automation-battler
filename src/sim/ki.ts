// Der KI-Gegner. Er sieht den Zustand und ändert ihn nur über die Befehle place, dig, remove und research.
import { Forschung, FORSCHUNG, GEBAEUDE, KI_PROFILE, Profil, AB_STUFE, TICKS_PRO_SEKUNDE, UNTERGRUND_LAENGE, KI_BREITEN, FRONTPOSTEN, FOERDER_PLUS, MASCHINEN_PLUS, BAND_TICKS, POSTEN_MAX, MISSION, GEBIET } from '../config';
import { postenEingaenge, vortexEingaenge } from './anschluss';
import { Bauplan, gedreht, parallel, planDerStufe, rezeptPlan, jeMinute, planRate, bedarf, groessterBedarf } from './bauplan';
import { grundfarben, vorkommenWare } from './satz';
import { turmZone, ZH, ZW } from './gebiet';
import { istForm } from './formen';
import { Art, DX, DY, feld, felder, gegen, H, inKarte, nachbar, W } from './raster';
import type { Befehl, Sim } from './sim';
import { untergrundWeg } from './transport';

type Setzen = Extract<Befehl, { t: 'place' | 'dig' }>;
/** Was zusammen gebaut wurde und zusammen repariert oder abgerissen wird */
interface Gruppe { befehle: Setzen[]; fehltSeit: number }
/** Ein Modul in einer Linie, mit seinen Zuleitungen */
interface Modul extends Gruppe { stufe: number; breite: number; plan: Bauplan; x: number; y: number; zuleitungen: Zuleitung[]; zapfen: Zapfen[] }
/** eingang: welchen Eingang ein Extraktorweg speist; ohne: Band von der Vorstufe */
interface Zuleitung extends Gruppe { eingang?: number }
/** ein Band einer Linie, das für eine Mission zum Verteiler wurde */
interface Zapfen { g: Gruppe; band: Setzen; verteiler: Setzen }
interface Abnehmer extends Gruppe { art: 'vortex' | 'posten'; posten?: Gruppe; muendet?: Abnehmer }
/** fehl: vergebliche Versuche zu verlängern; radikal: für diese Stufe wurde schon einmal alles abgeräumt */
interface Linie { module: Modul[]; abnehmer: Abnehmer[]; leerSeit: number; fehl?: number; radikal?: number }
/** die Zusatzlinie für eine Mission: eigene Extraktoren und Maschinen, liefert in den Vortex */
interface Extra { nr: number; modul: Modul; weg: Abnehmer }

/** die Ware, die ein Eingang (außer der Vorstufe) in dieser Partie und Stufe braucht */
const ware = (s: Sim, stufe: number, e: Bauplan['eingaenge'][number]) =>
  e.ware ?? (e.zutat === 'farbe' || e.zutat === 'farbe2'
    ? grundfarben(s.satz, stufe)[e.zutat === 'farbe' ? 0 : 1]
    : vorkommenWare(s.satz, (['kreis', 'quadrat', 'stern'] as const)[s.satz.schritte[stufe - 1].form!]));
/** die Formen, die auf der Karte liegen: je Partie fest */
const vorraete = new WeakMap<Sim, number[]>();
const vorrat = (s: Sim) => vorraete.get(s) ?? vorraete.set(s, [...new Set(s.vorkommen.filter(istForm))]).get(s)!;
/** der Grundriss der Stufe in dieser Partie */
// gemerkt: die KI fragt jede Sekunde mehrmals, und aus Mischformen zu schneiden muss erst gesucht werden
const plaene = new WeakMap<Sim, Bauplan[]>();
const planFuer = (s: Sim, stufe: number) => {
  const p = plaene.get(s) ?? plaene.set(s, []).get(s)!;
  return (p[stufe] ??= planDerStufe(s.satz, stufe, vorrat(s)));
};
/** i: an welchem Eingang des Blocks gemessen wird */
interface Anker { f: number; i: number }
const abstand = (f: number, x: number, y: number) => Math.abs((f % W) - x) + Math.abs(Math.floor(f / W) - y);
const ALLE = TICKS_PRO_SEKUNDE; // ein Zug je Sekunde
const AUFGEBEN = 30 * TICKS_PRO_SEKUNDE; // so lange darf etwas auf verlorenem Gebiet fehlen
const STILLSTAND = 150 * TICKS_PRO_SEKUNDE; // so lange ohne Zug: dann wird Platz geschaffen

export class KI {
  linien: Linie[] = [];
  extra: Extra | null = null;
  private geraeumt = -1; // Mission, für die eine Linie weichen musste
  private forschung = 0; // Stelle in der Reihenfolge des Profils
  private gesperrt = new Map<string, number>(); // Vorhaben, das nicht ging: erst später wieder
  /** Tick des letzten Befehls, der etwas geändert hat, und die längste Pause bisher */
  zuletzt = 0;
  laengstePause = 0;

  /** ohne: diese Forschungen lässt die KI aus (für die Balancing-Testreihen) */
  constructor(readonly p: number, readonly profil: Profil = 'normal', private readonly ohne: readonly Forschung[] = []) {}

  schritt(s: Sim) {
    if (s.tick % ALLE !== (this.p * 7) % ALLE || s.sieger >= 0 || !s.lebt[this.p]) return;
    this.spieler = s.spieler;
    const vorher = `${s.stand},${s.seiten[this.p].punkte}`;
    this.pflege(s);
    this.forsche(s);
    this.zuwenigPunkte(s);
    const gebaut = this.mission(s) || this.baueAus(s);
    this.stelleUm(s, !gebaut && s.posten(this.p) >= POSTEN_MAX[s.seiten[this.p].forschung.posten]);
    if (s.tick - this.zuletzt > STILLSTAND) this.raeumeAuf(s);
    this.weichen(s);
    if (`${s.stand},${s.seiten[this.p].punkte}` !== vorher && s.stand) {
      this.laengstePause = Math.max(this.laengstePause, s.tick - this.zuletzt);
      this.zuletzt = s.tick;
    }
  }

  // ---------- Forschung ----------
  private forsche(s: Sim) {
    const reihe: readonly Forschung[] = KI_PROFILE[this.profil].reihenfolge;
    const liste = reihe.filter((w) => !this.ohne.includes(w)), f = s.seiten[this.p].forschung;
    let was: Forschung | undefined = liste[this.forschung];
    if (!was) { // Liste abgearbeitet: das Billigste, das noch offen ist
      const offen = (['stufe', 'posten', 'band', 'foerderung', 'maschine', 'tunnel'] as const).filter((w) => FORSCHUNG[w][f[w]] !== undefined && !this.ohne.includes(w));
      offen.sort((a, b) => FORSCHUNG[a][f[a]] - FORSCHUNG[b][f[b]]);
      was = offen[0];
    }
    if (!was) return;
    const kosten = FORSCHUNG[was][f[was]];
    if (kosten !== undefined && s.seiten[this.p].punkte < kosten) return;
    s.anwenden({ t: 'research', p: this.p, was });
    this.forschung++;
  }

  // ---------- Missionen ----------
  /** die Zusatzlinie abreißen, wenn ihre Mission vorbei ist, und für die laufende eine bauen */
  private mission(s: Sim): boolean {
    const a = s.auftrag, x = this.extra;
    if (x) {
      const steht = [x.modul, ...x.modul.zuleitungen, x.weg].every((g) => g.befehle.every((c) => this.steht(s, c)));
      if (a?.nr === x.nr && steht) return false;
      this.reisseAb(s, x.weg);
      this.reisseModul(s, x.modul);
      this.extra = null;
    }
    return !!a && this.versuche(s, `mission${a.nr}`, () => this.baueExtra(s, a.nr) || (this.macheFrei(s, a.nr) && this.baueExtra(s, a.nr)), 30);
  }

  /** Die Fabrik ist oft ringsum zugebaut: dann weicht für die Mission die kürzeste Linie */
  private macheFrei(s: Sim, nr: number): boolean {
    if (this.geraeumt === nr || this.linien.length < 2) return false;
    const l = [...this.linien].sort((a, b) => a.module.length - b.module.length || a.abnehmer.length - b.abnehmer.length)[0];
    this.geraeumt = nr;
    for (const a of [...l.abnehmer]) this.entferne(s, l, a);
    for (const m of l.module.splice(0)) this.reisseModul(s, m);
    this.linien.splice(this.linien.indexOf(l), 1);
    return true;
  }

  private baueExtra(s: Sim, nr: number): boolean {
    const { rezept, stufe } = s.gestartet[nr];
    // erst die eigene Linie, dann die Mission: sonst kostet die Zusatzlinie die KI ihre höheren Stufen
    if (!this.linien.some((l) => l.module.length >= MISSION.stufen.min)) return false;
    const [nah, , gelb] = s.satz.farben;
    const modul = this.baueModul(s, stufe, null, rezeptPlan(rezept, nah, gelb, vorrat(s)));
    if (!modul) return false;
    const weg = this.zumVortex(s, null, modul);
    if (!weg) {
      this.reisseModul(s, modul);
      return false;
    }
    this.extra = { nr, modul, weg };
    return true;
  }

  // ---------- Ausbau: höchstens ein Vorhaben je Zug ----------
  private baueAus(s: Sim): boolean {
    const hoechste = this.hoechsteStufe(s);
    // 1. eine Linie verlängern, die niedrigste zuerst
    for (const l of [...this.linien].sort((a, b) => a.module.length - b.module.length)) {
      const n = l.module.length + 1;
      // ein vergeblicher Versuch reißt die Leitungen ab und legt sie neu: selten, sonst kommt nie Ware an
      if (n <= hoechste && this.versuche(s, `hoch${this.linien.indexOf(l)}`, () => this.verlaengere(s, l), l.abnehmer.length ? 90 : 20)) return true;
    }
    // 2. Abnehmer für freie Ausgänge
    if (this.linien.some((l, i) => this.versuche(s, `ab${i}`, () => this.verteile(s, l, i)))) return true;
    if (this.legeNach(s)) return true;
    // 3. noch eine Linie
    // erst wenige Linien und die ausbauen: viele kurze Linien verstellen den Platz für die höheren Stufen
    // solange die Mission läuft, für die eine Linie wich, bleibt deren Platz frei
    const platz = s.auftrag?.nr === this.geraeumt ? 1 : 0;
    if (this.linien.length < Math.min(KI_PROFILE[this.profil].linien, s.stufe(this.p) + 1) - platz && this.versuche(s, 'linie', () => this.neueLinie(s))) return true;
    return false;
  }

  private versuche(s: Sim, was: string, tu: () => boolean, pause = 20): boolean {
    if ((this.gesperrt.get(was) ?? 0) > s.tick) return false;
    if (tu()) return true;
    this.gesperrt.set(was, s.tick + pause * TICKS_PRO_SEKUNDE);
    return false;
  }

  /** Höchste erforschte Stufe, für deren Vorkommen das Gebiet reicht */
  private hoechsteStufe(s: Sim): number {
    let n = 0;
    while (n < s.stufe(this.p) && planFuer(s, n + 1).eingaenge.every((e) => e.zutat === 'vorstufe' || this.erschlossen(s, ware(s, n + 1, e)))) n++;
    return n;
  }

  /** Liegt diese Ware im eigenen Gebiet? Auch zugebaute Felder zählen */
  private erschlossen(s: Sim, ware: number): boolean {
    return s.vorkommen.some((w, f) => w === ware && s.eigen(this.p, f));
  }

  private neueLinie(s: Sim): boolean {
    const m = this.baueModul(s, 1, null);
    if (!m) return false;
    this.linien.push({ module: [m], abnehmer: [], leerSeit: 0 });
    return true;
  }

  /**
   * Die Wege bleiben liegen (Henning, 29.12.2026: möglichst wenig umbauen): nur ihr Anfang wird auf die neue
   * Ausgabe umgehängt. Erst wenn die neue Stufe dreimal nicht passt, wird einmal alles abgeräumt.
   */
  private verlaengere(s: Sim, l: Linie): boolean {
    const vor = l.module[l.module.length - 1], stufe = l.module.length + 1;
    let m = this.baueModul(s, stufe, vor);
    // die alte Ausgabe speist künftig nur noch die neue Stufe: das erste Stück jedes Wegs weicht, das macht auch Platz
    const koepfe = l.abnehmer.map((a) => ({ a, c: this.kappeKopf(s, a, vor) }));
    m ??= this.baueModul(s, stufe, vor);
    if (!m) {
      for (const { a, c } of koepfe) if (c) {
        this.heile(s, { befehle: [c], fehltSeit: 0 });
        a.befehle.unshift(c);
      }
      l.fehl = (l.fehl ?? 0) + 1;
      if (l.fehl < 3 || l.radikal === stufe || !l.abnehmer.length) return false;
      l.radikal = stufe;
      const alte = [...l.abnehmer];
      for (const a of alte) this.entferne(s, l, a);
      m = this.baueModul(s, stufe, vor);
      if (!m) {
        l.abnehmer = alte.filter((a) => (!a.posten || this.baue(s, a.posten.befehle) || this.steht(s, a.posten.befehle[0])) && this.baue(s, a.befehle));
        return false;
      }
    }
    l.fehl = 0;
    l.module.push(m);
    this.umhaengen(s, l, m);
    return true;
  }

  /** das erste Stück eines Wegs abreißen, wenn es an der Ausgabe von m liegt */
  private kappeKopf(s: Sim, a: Abnehmer, m: Modul): Setzen | null {
    const c = a.befehle[0];
    if (!c || !this.ausgaenge(m).some((q) => q.f === (c.t === 'place' ? feld(c.x, c.y) : feld(c.x0, c.y0)))) return null;
    this.reisseAb(s, { befehle: [c], fehltSeit: 0 });
    a.befehle.shift();
    return c;
  }

  /** die Wege einer Linie an die Ausgabe von m hängen; was sich nicht anschließen lässt, verschwindet */
  private umhaengen(s: Sim, l: Linie, m: Modul) {
    for (const a of [...l.abnehmer])
      if (l.abnehmer.includes(a) && !this.anschliessen(s, a, this.ausgaenge(m), 0)) this.entferne(s, l, a);
    for (const a of l.abnehmer) this.glaette(s, l, a);
  }

  /**
   * Von den Starts so kurz wie möglich an das stehende Ende eines Wegs anschließen; was davor nicht mehr
   * gebraucht wird, weicht. von: so viele Befehle am Anfang bleiben, das letzte davon (ein Band) wird gedreht.
   */
  private anschliessen(s: Sim, a: Abnehmer, starts: Start[], von: number): boolean {
    const alt = a.befehle;
    let i = alt.length;
    while (i > von && this.steht(s, alt[i - 1])) i--;
    const stelle = new Map<number, number>(), quer = new Map<number, number>();
    for (let k = i; k < alt.length; k++) {
      const c = alt[k];
      if (c.t !== 'place' || c.art !== 'band') continue;
      stelle.set(feld(c.x, c.y), k);
      quer.set(feld(c.x, c.y), s.bei(c.x, c.y)!.dir);
    }
    const ziel = new Set(stelle.keys()), nur = new Map<number, number>();
    // steht kein Band mehr, bleibt nur der Eingang selbst
    if (!ziel.size && !a.muendet) {
      const p = a.posten?.befehle[0];
      const ein = p?.t === 'place' ? postenEingaenge(p.x, p.y, p.dir) : a.art === 'vortex' ? s.eingaenge(s.vortex(this.p)) : [];
      for (const e of ein) if (!a.posten || this.steht(s, a.posten.befehle[0])) ziel.add(e.f), nur.set(e.f, e.d);
    }
    if (!ziel.size) return false;
    // liegt das Ziel direkt daneben, braucht es kein neues Band
    const direkt = starts.filter((q) => nur.get(q.f) === q.d || (quer.has(q.f) && q.d !== gegen(quer.get(q.f)!)))
      .sort((x, y) => (stelle.get(x.f) ?? 0) - (stelle.get(y.f) ?? 0))[0];
    const weg = direkt ? { befehle: [], startDir: direkt.d, ende: direkt.f } : this.weg(s, starts, ziel, undefined, -1, nur, quer);
    if (!weg || !this.baue(s, weg.befehle)) return false;
    const j = stelle.get(weg.ende) ?? alt.length;
    this.reisseAb(s, { befehle: alt.slice(von, j), fehltSeit: 0 });
    const vorn = alt.slice(0, von);
    const anker = vorn[von - 1];
    if (anker?.t === 'place') {
      vorn[von - 1] = { ...anker, dir: weg.startDir };
      s.anwenden(vorn[von - 1]);
    }
    a.befehle = [...vorn, ...weg.befehle, ...alt.slice(j)];
    this.kappeZulaeufe(s, a);
    return true;
  }

  /**
   * Etwas an einem Weg ging verloren und lässt sich nicht ersetzen: das Stehende bleibt. Ist der Posten weg,
   * kommt ein neuer ans Bandende; fehlt ein Stück Band, wird nur darum herum gebaut.
   */
  private flicke(s: Sim, l: Linie, a: Abnehmer): boolean {
    const alt = a.befehle;
    let n = 0;
    while (n < alt.length && this.steht(s, alt[n])) n++;
    while (n > 0 && alt[n - 1].t !== 'place') n--;
    if (a.posten && !this.steht(s, a.posten.befehle[0])) {
      if (!n) return false;
      this.reisseAb(s, { befehle: alt.slice(n), fehltSeit: 0 });
      a.befehle = alt.slice(0, n);
      if (!this.rueckeVor(s, l, a, (x, y) => this.hatZiel(s, x, y)) && !this.rueckeVor(s, l, a, () => true)) return false;
    } else {
      const anker = alt[n - 1];
      const starts = anker?.t === 'place' ? [0, 1, 2, 3].map((d) => ({ f: nachbar(feld(anker.x, anker.y), d), d }))
        : this.ausgaenge(l.module[l.module.length - 1]);
      if (!this.anschliessen(s, a, starts, n)) return false;
    }
    this.glaette(s, l, a);
    a.fehltSeit = 0;
    if (a.posten) a.posten.fehltSeit = 0;
    return true;
  }

  /**
   * Mehrere Abnehmer je Linie, damit sie an mehreren Stellen drückt: der Verteiler gibt jedem gleich viel.
   * Erst die Vortex-Linien des Profils, dann die Posten. Ist kein Posten mehr frei, mündet eine Linie ohne
   * Abnehmer in das Zuband eines Postens: der nimmt alles an und drückt entsprechend stärker.
   */
  private verteile(s: Sim, l: Linie, i: number): boolean {
    const m = l.module[l.module.length - 1], f = s.seiten[this.p].forschung;
    const traegt = (m.breite * planRate(m.plan, s.werte) * (100 + MASCHINEN_PLUS * f.maschine)) / 100;
    const platz = Math.max(1, Math.min(3, Math.floor(traegt / ((60 * TICKS_PRO_SEKUNDE) / FRONTPOSTEN.takt))));
    if (l.abnehmer.length >= platz) return false;
    if (l.abnehmer.some((a) => a.art === 'vortex')) return this.zumPosten(s, l, m);
    const amVortex = this.linien.filter((x) => x.abnehmer.some((a) => a.art === 'vortex')).length;
    const zuerstPosten = (s.posten(this.p) === 0 && amVortex > 0) || (amVortex >= KI_PROFILE[this.profil].vortexLinien && s.posten(this.p) < POSTEN_MAX[s.seiten[this.p].forschung.posten]);
    if (zuerstPosten && this.zumPosten(s, l, m)) return true;
    return this.versuche(s, `v${i}`, () => this.linieZumVortex(s, l, m)) || this.zumPosten(s, l, m)
      || (!l.abnehmer.length && this.zumZuband(s, l, m));
  }

  /** Hängt an den Vortex noch zu wenig, gibt eine Linie einen Posten dafür her */
  private zuwenigPunkte(s: Sim) {
    if ((this.gesperrt.get('punkte') ?? 0) > s.tick) return;
    this.gesperrt.set('punkte', s.tick + 30 * TICKS_PRO_SEKUNDE);
    const soll = Math.min(KI_PROFILE[this.profil].vortexLinien, this.linien.length);
    const amVortex = this.linien.filter((x) => x.abnehmer.some((a) => a.art === 'vortex')).length;
    if (amVortex >= soll) return;
    const kandidaten = this.linien.filter((x) => !x.abnehmer.some((a) => a.art === 'vortex') && x.abnehmer.length)
      .sort((a, b) => b.module.length - a.module.length);
    // sind alle Eingänge belegt, hilft Platz schaffen nicht: nur noch in eine Leitung münden, nichts abreißen
    const direkt = this.linien.flatMap((l) => l.abnehmer.filter((a) => a.art === 'vortex' && !a.muendet)).length;
    const frei = direkt < s.eingaenge(s.vortex(this.p)).length;
    for (const l of kandidaten) {
      if (this.linieZumVortex(s, l, l.module[l.module.length - 1])) return;
      if (!frei) continue;
      const a = l.abnehmer.pop()!;
      this.reisseAb(s, a);
      if (a.posten) this.reisseAb(s, a.posten);
      if (this.linieZumVortex(s, l, l.module[l.module.length - 1])) {
        for (const x of this.linien) for (const b of [...x.abnehmer]) if (b.muendet === a) this.entferne(s, x, b);
        return;
      }
      // es ging doch nicht: alles wie vorher und lange nicht wieder versuchen
      if (a.posten) this.baue(s, a.posten.befehle);
      this.baue(s, a.befehle);
      l.abnehmer.push(a);
      this.gesperrt.set('punkte', s.tick + 180 * TICKS_PRO_SEKUNDE);
      return;
    }
  }

  private linieZumVortex(s: Sim, l: Linie, m: Modul): boolean {
    const a = this.zumVortex(s, l, m);
    if (a) l.abnehmer.push(a);
    return !!a;
  }

  /** ein Band vom Modul in den Vortex, oder null; l: die eigene Linie, in die nicht gemündet wird */
  private zumVortex(s: Sim, l: Linie | null, m: Modul): Abnehmer | null {
    const eingaenge = s.eingaenge(s.vortex(this.p)), nur = new Map(eingaenge.map((e) => [e.f, e.d]));
    // auch seitlich in eine Leitung münden, die schon in den Vortex führt
    return this.liefere(s, m, 'vortex', new Set(nur.keys()), nur, l);
  }

  /** seitlich in das Zuband eines Frontpostens: der nimmt alles an, sein Druck folgt der Anlieferung */
  private zumZuband(s: Sim, l: Linie, m: Modul): boolean {
    const a = this.liefere(s, m, 'posten', new Set(), undefined, l);
    if (a) l.abnehmer.push(a);
    return !!a;
  }

  /** Weg in eines der Zielfelder oder in ein Band, das schon zu einem Abnehmer dieser Art führt */
  private liefere(s: Sim, m: Modul, art: Abnehmer['art'], ziel: Set<number>, nur: Map<number, number> | undefined, l: Linie | null): Abnehmer | null {
    const in_ = new Map<number, Abnehmer>(), quer = new Map<number, number>();
    const alle = this.linien.flatMap((o) => o.abnehmer);
    for (const x of this.linien)
      if (x !== l)
        for (const a of x.abnehmer)
          // ein Band trägt 60 je Minute: höchstens vier Linien teilen sich eines
          if (a.art === art && !a.muendet && alle.filter((q) => q.muendet === a).length < 3) for (const c of a.befehle) if (c.t === 'place' && c.art === 'band' && this.steht(s, c)) {
            const f = feld(c.x, c.y);
            ziel.add(f);
            quer.set(f, c.dir);
            in_.set(f, a);
          }
    if (!ziel.size) return null;
    const weg = this.weg(s, this.ausgaenge(m), ziel, undefined, -1, nur, quer);
    if (!weg || !this.baue(s, weg.befehle)) return null;
    return { art, befehle: weg.befehle, fehltSeit: 0, muendet: in_.get(weg.ende) };
  }

  /** passt: welche Plätze in Frage kommen */
  private zumPosten(s: Sim, l: Linie, m: Modul, passt: (x: number, y: number) => boolean = () => true): boolean {
    if (s.posten(this.p) >= POSTEN_MAX[s.seiten[this.p].forschung.posten]) return false;
    const heim = s.front(this.p); // Eingang am liebsten zur eigenen Basis
    for (const [x, y] of this.postenPlaetze(s).filter(([x, y]) => passt(x, y)).slice(0, 8)) {
      for (const dir of [heim, (heim + 1) % 4, (heim + 3) % 4, (heim + 2) % 4]) {
        const posten: Gruppe = { befehle: [{ t: 'place', p: this.p, art: 'posten', x, y, dir }], fehltSeit: 0 };
        if (!this.baue(s, posten.befehle)) break;
        // von der Seite her, die am kürzesten erreicht ist: nur die Rückseite zu nehmen hieß oft, um den Posten herum
        const ein = new Map(postenEingaenge(x, y, dir).map((e) => [e.f, e.d]));
        const weg = this.weg(s, this.ausgaenge(m), new Set(ein.keys()), undefined, -1, ein);
        if (weg && this.baue(s, weg.befehle)) {
          l.abnehmer.push({ art: 'posten', befehle: weg.befehle, fehltSeit: 0, posten });
          return true;
        }
        this.reisseAb(s, posten);
      }
    }
    return false;
  }

  /**
   * Frontposten nachziehen, höchstens einen alle 30 Sekunden: jederzeit die, in deren Wirkung kein fremdes Feld
   * mehr liegt. Den hintersten der übrigen nur, wenn nichts zu bauen und kein Posten frei ist (auchAktive): jeder
   * Umzug legt ein langes Band, das sonst den Platz für die Missionslinie nimmt.
   */
  private stelleUm(s: Sim, auchAktive = false) {
    if ((this.gesperrt.get('um') ?? 0) > s.tick) return;
    const alle = this.linien.flatMap((l) => l.abnehmer.filter((a) => a.posten).map((a) => [l, a] as const));
    if (!alle.length) return;
    this.gesperrt.set('um', s.tick + 30 * TICKS_PRO_SEKUNDE);
    const [zx, zy] = this.ziel(s);
    const weit = (x: number, y: number) => Math.sqrt((x + 1 - zx) ** 2 + (y + 1 - zy) ** 2);
    const wahl = alle.map(([l, a]) => {
      const { x, y } = a.posten!.befehle[0] as Extract<Befehl, { t: 'place' }>;
      return { l, a, x, y, muessig: !this.hatZiel(s, x, y) };
    }).sort((a, b) => +b.muessig - +a.muessig || weit(b.x, b.y) - weit(a.x, a.y));
    for (const { l, a, x, y, muessig } of wahl) {
      const sperre = `um${feld(x, y)}`;
      if ((this.gesperrt.get(sperre) ?? 0) > s.tick || !(muessig || auchAktive)) continue;
      const passt = (nx: number, ny: number) => this.hatZiel(s, nx, ny) && (muessig || weit(x, y) - weit(nx, ny) >= 6);
      if (!this.postenPlaetze(s, [x, y]).some(([nx, ny]) => passt(nx, ny))) continue;
      if (this.rueckeVor(s, l, a, passt)) return;
      // nur um näher heranzukommen wird nichts abgerissen
      if (!muessig) {
        this.gesperrt.set(sperre, s.tick + 180 * TICKS_PRO_SEKUNDE);
        return;
      }
      // der Posten nützt hier nichts und das Band lässt sich nicht weiterführen: alles neu
      this.entferne(s, l, a);
      if (this.zumPosten(s, l, l.module[l.module.length - 1], passt)) return;
      // kein Weg dorthin: wieder aufbauen und eine Weile in Ruhe lassen, jeder Umbau kostet den Anlauf
      if (this.baue(s, a.posten!.befehle)) {
        if (this.baue(s, a.befehle)) l.abnehmer.push(a);
        else this.reisseAb(s, a.posten!);
      }
      this.gesperrt.set(sperre, s.tick + 180 * TICKS_PRO_SEKUNDE);
      return;
    }
  }

  /**
   * Nur den Posten versetzen und sein Band ab dem Ende weiterbauen, die Waren darauf bleiben liegen (Henning,
   * 29.12.2026). Geht es vom Ende aus nicht, fällt so wenig wie möglich vom Ende weg. false: nichts verändert.
   */
  private rueckeVor(s: Sim, l: Linie, a: Abnehmer, passt: (x: number, y: number) => boolean): boolean {
    const posten = a.posten!;
    this.reisseAb(s, posten);
    if (this.steht(s, posten.befehle[0])) return false; // vom Partner gesperrt
    const heim = s.front(this.p), alt = a.befehle;
    let tiefste = alt.length;
    for (const weg_ of [0, 2, 5, 10, 20, 40, alt.length >> 1, alt.length - 1].sort((x, y) => x - y)) {
      // an einem Band geht es weiter: es lässt sich drehen, ohne dass die Ware darauf verloren geht
      let k = alt.length - 1 - weg_;
      while (k >= 0 && !(alt[k].t === 'place' && this.steht(s, alt[k]))) k--;
      if (k < 0) break;
      if (k >= tiefste) continue;
      tiefste = k;
      const anker = alt[k] as Extract<Befehl, { t: 'place' }>, rest = alt.slice(k + 1);
      this.reisseAb(s, { befehle: rest, fehltSeit: 0 });
      const starts = [0, 1, 2, 3].map((d) => ({ f: nachbar(feld(anker.x, anker.y), d), d }));
      for (const [x, y] of this.postenPlaetze(s).filter(([x, y]) => passt(x, y)).slice(0, 8)) {
        const neu: Gruppe = { befehle: [{ t: 'place', p: this.p, art: 'posten', x, y, dir: heim }], fehltSeit: 0 };
        if (!this.baue(s, neu.befehle)) continue;
        const ein = new Map(postenEingaenge(x, y, heim).map((e) => [e.f, e.d]));
        // liegt der Eingang direkt neben dem Band, genügt es, das Ende zu drehen
        const direkt = starts.find((q) => ein.get(q.f) === q.d);
        const weg = direkt ? { befehle: [], startDir: direkt.d } : this.weg(s, starts, new Set(ein.keys()), undefined, -1, ein);
        if (weg && this.baue(s, weg.befehle)) {
          const ende = { ...anker, dir: weg.startDir };
          s.anwenden(ende);
          a.befehle = [...alt.slice(0, k), ende, ...weg.befehle];
          a.posten = neu;
          this.kappeZulaeufe(s, a);
          this.glaette(s, l, a);
          return true;
        }
        this.reisseAb(s, neu);
      }
      this.heile(s, { befehle: rest, fehltSeit: 0 });
    }
    this.baue(s, posten.befehle);
    return false;
  }

  /**
   * Beim Weiterbauen am Ende entstehen Haken und Schleifen (Henning, 29.12.2026): wo zwei Stellen eines Wegs viel
   * kürzer zu verbinden sind, wird nur das Stück dazwischen neu gelegt. Alles davor und danach bleibt samt Ware.
   */
  private glaette(s: Sim, l: Linie, a: Abnehmer) {
    for (let i = 0; i < 4 && this.kuerze(s, l, a); i++);
  }

  /** die lohnendste Abkürzung eines Wegs bauen; false: es gibt keine */
  private kuerze(s: Sim, l: Linie, a: Abnehmer): boolean {
    const alt = a.befehle, n = alt.length, m = l.module[l.module.length - 1];
    if (!n || !alt.every((c) => this.steht(s, c))) return false;
    const zellen = alt.map((c) => (c.t === 'place' ? [feld(c.x, c.y)] : [feld(c.x0, c.y0), feld(c.x1, c.y1)]));
    // Stelle jedes Befehls auf dem Weg, in Feldern; eine Brücke zählt mit allem, was sie überspannt
    const anfang: number[] = [];
    let lang = 0;
    for (const c of alt) {
      anfang.push(lang);
      lang += c.t === 'place' ? 1 : Math.abs(c.x1 - c.x0) + Math.abs(c.y1 - c.y0) + 1;
    }
    const letzter = alt[n - 1], ende = zellen[n - 1][zellen[n - 1].length - 1];
    const hinein = letzter.t === 'place' ? s.bei(letzter.x, letzter.y)!.dir : letzter.dir;
    const senke = nachbar(ende, hinein);
    const aus = feld(m.x + m.plan.ausgang.x, m.y + m.plan.ausgang.y);
    // hier mündet eine andere Linie ein: das Feld darf nicht wegfallen
    const zulauf = new Map<number, number[]>();
    for (const o of this.linien)
      for (const b of o.abnehmer) {
        const c = b.befehle[b.befehle.length - 1];
        if (b.muendet !== a || !c) continue;
        const d = c.dir, f = nachbar(c.t === 'place' ? feld(c.x, c.y) : feld(c.x1, c.y1), d);
        zulauf.set(f, [...(zulauf.get(f) ?? []), d]);
      }
    const weit = (p: number, q: number) => Math.abs((p % W) - (q % W)) + Math.abs(Math.floor(p / W) - Math.floor(q / W));
    // i = -1: vom Ausgang der Linie; j = n: in den Abnehmer selbst
    const wahl: { i: number; j: number; lohnt: number }[] = [];
    for (let i = -1; i < n; i++) {
      if (i >= 0 && alt[i].t !== 'place') continue;
      const von = i < 0 ? aus : zellen[i][0], ab = i < 0 ? 0 : anfang[i] + 1;
      for (let j = i + 1; j <= n; j++) {
        const nach = j < n ? zellen[j][0] : senke;
        const dazwischen = (j < n ? anfang[j] : lang) - ab;
        const lohnt = dazwischen - (weit(von, nach) - 1);
        if (lohnt >= UMWEG && (j === n || alt[j].t === 'place')) wahl.push({ i, j, lohnt });
        if (j < n && zellen[j].some((f) => zulauf.has(f))) break;
      }
    }
    wahl.sort((x, y) => y.lohnt - x.lohnt || y.i - x.i || x.j - y.j);
    // nur wenige, deutlich verschiedene Versuche: die Wegsuche ist das Teuerste an der KI
    const probiert: { i: number; j: number }[] = [];
    for (const { i, j } of wahl) {
      if (probiert.length >= VERSUCHE) break;
      if (probiert.some((p) => Math.abs(p.i - i) < UMWEG && Math.abs(p.j - j) < UMWEG)) continue;
      probiert.push({ i, j });
      const weg_ = alt.slice(i + 1, j);
      const frei = new Set(zellen.slice(i + 1, j).flat());
      const nur = new Map<number, number>(), quer = new Map<number, number>(), ziel = new Set<number>();
      if (j < n) ziel.add(zellen[j][0]), quer.set(zellen[j][0], s.bei(zellen[j][0] % W, Math.floor(zellen[j][0] / W))!.dir);
      else if (a.muendet) ziel.add(senke), quer.set(senke, s.bei(senke % W, Math.floor(senke / W))!.dir);
      else {
        const p = a.posten?.befehle[0];
        for (const e of p?.t === 'place' ? postenEingaenge(p.x, p.y, p.dir) : s.eingaenge(s.vortex(this.p))) ziel.add(e.f), nur.set(e.f, e.d);
      }
      let starts = this.ausgaenge(m);
      const anker = i < 0 ? null : (alt[i] as Extract<Befehl, { t: 'place' }>);
      if (anker) {
        const f = zellen[i][0], davor = i ? zellen[i - 1][zellen[i - 1].length - 1] : aus;
        // nicht dorthin zurück, woher die Ware kommt, und nicht einem Zulauf entgegen
        starts = [0, 1, 2, 3].map((d) => ({ f: nachbar(f, d), d }))
          .filter((q) => q.f !== davor && !zulauf.get(f)?.includes(gegen(q.d)));
        frei.add(f); // der Anker dreht sich: was vor ihm liegt, wird frei
      }
      const direkt = starts.find((q) => ziel.has(q.f) && (nur.get(q.f) ?? q.d) === q.d && !(quer.has(q.f) && q.d === gegen(quer.get(q.f)!)));
      const neu = direkt ? { befehle: [] as Setzen[], startDir: direkt.d }
        : this.weg(s, starts, ziel, undefined, -1, nur, quer, frei);
      if (!neu) continue;
      const laenge = neu.befehle.reduce((k, c) => k + (c.t === 'place' ? 1 : Math.abs(c.x1 - c.x0) + Math.abs(c.y1 - c.y0) + 1), 0);
      if (laenge > (j < n ? anfang[j] : lang) - (i < 0 ? 0 : anfang[i] + 1) - UMWEG) continue;
      this.reisseAb(s, { befehle: weg_, fehltSeit: 0 });
      if (!this.baue(s, neu.befehle)) {
        this.heile(s, { befehle: weg_, fehltSeit: 0 });
        continue;
      }
      const vorn = alt.slice(0, i + 1);
      if (anker) {
        vorn[i] = { ...anker, dir: neu.startDir };
        s.anwenden(vorn[i]);
      }
      a.befehle = [...vorn, ...neu.befehle, ...alt.slice(j)];
      return true;
    }
    return false;
  }

  /** abreißen, was in ein weggefallenes Stück des Wegs münden würde */
  private kappeZulaeufe(s: Sim, a: Abnehmer) {
    const da = new Map(a.befehle.map((c) => [c.t === 'place' ? feld(c.x, c.y) : feld(c.x0, c.y0), c.dir]));
    for (const l of this.linien)
      for (const b of [...l.abnehmer]) {
        if (b.muendet !== a) continue;
        const c = b.befehle[b.befehle.length - 1];
        const dir = da.get(nachbar(c.t === 'place' ? feld(c.x, c.y) : feld(c.x1, c.y1), c.dir));
        if (dir === undefined || dir === gegen(c.dir)) this.entferne(s, l, b);
      }
  }

  /** Liegt fremdes oder freies Gebiet dort, wo ein Posten bei (x, y) noch spürbar drückt? */
  private hatZiel(s: Sim, x: number, y: number): boolean {
    const reich = 2 * FRONTPOSTEN.halbwert;
    const meins = s.teams[this.p] + 1, n = GEBIET.zone;
    for (let z = 0; z < ZW * ZH; z++) {
      if (s.gebiet.herr[z] === meins) continue;
      if (((z % ZW) * n + 1 - x - 1) ** 2 + (Math.floor(z / ZW) * n + 1 - y - 1) ** 2 <= reich * reich) return true;
    }
    return false;
  }

  /** Nichts geht mehr: einen Weg abräumen, am liebsten den zum hintersten Posten, und neu planen */
  private raeumeAuf(s: Sim) {
    // eine fertige Fabrik, in der nur nichts mehr zu tun ist, bleibt stehen
    const hoechste = this.hoechsteStufe(s);
    if (this.linien.every((l) => l.abnehmer.length) && this.linien.some((l) => l.module.length >= hoechste)) return;
    const [zx, zy] = this.ziel(s);
    let wahl: [Linie, Abnehmer] | null = null, weite = -1;
    for (const l of this.linien)
      for (const a of l.abnehmer) {
        const c = a.posten?.befehle[0];
        const d = c?.t === 'place' ? (c.x - zx) ** 2 + (c.y - zy) ** 2 : 0;
        if (d > weite) wahl = [l, a], weite = d;
      }
    if (wahl) this.entferne(s, ...wahl);
    this.gesperrt.clear();
  }

  // ---------- Pflege ----------
  private steht(s: Sim, c: Setzen): boolean {
    const b = c.t === 'place' ? s.bei(c.x, c.y) : s.bei(c.x0, c.y0);
    return !!b && b.p === this.p && b.art === (c.t === 'place' ? c.art : 'untergrund');
  }

  /** Fehlendes neu setzen. false, wenn die Gruppe verloren ist und aufgegeben werden soll. */
  private heile(s: Sim, g: Gruppe): boolean {
    let fehlt = false;
    for (const c of g.befehle) {
      if (this.steht(s, c)) continue;
      s.anwenden(c);
      if (!this.steht(s, c)) fehlt = true;
    }
    if (!fehlt) g.fehltSeit = 0;
    else g.fehltSeit ||= s.tick;
    return !fehlt || s.tick - g.fehltSeit < AUFGEBEN;
  }

  private pflege(s: Sim) {
    for (const l of [...this.linien]) {
      // ein verlorenes Modul reißt alles mit, was davon abhängt
      let gut = 0;
      while (gut < l.module.length) {
        const m = l.module[gut];
        if (!this.heile(s, m) || !m.zuleitungen.every((z) => this.heile(s, z))) break;
        gut++;
      }
      if (gut < l.module.length) {
        if (!gut) for (const a of [...l.abnehmer]) this.entferne(s, l, a);
        for (const m of l.module.splice(gut)) this.reisseModul(s, m);
        // die Wege bleiben und bekommen die Ware der letzten Stufe, die noch steht
        if (gut) this.umhaengen(s, l, l.module[gut - 1]);
      }
      for (const a of [...l.abnehmer])
        if (l.abnehmer.includes(a) && ((a.posten && !this.heile(s, a.posten)) || !this.heile(s, a)) && !this.flicke(s, l, a)) this.entferne(s, l, a);
      // findet eine Linie zwei Minuten lang keinen Abnehmer, ist sie verbaut: abreißen und anderswo neu
      if (l.abnehmer.length) l.leerSeit = 0;
      else l.leerSeit ||= s.tick;
      if (l.leerSeit && s.tick - l.leerSeit > 120 * TICKS_PRO_SEKUNDE) for (const m of l.module.splice(0)) this.reisseModul(s, m);
      if (!l.module.length) this.linien.splice(this.linien.indexOf(l), 1);
    }
    this.ebne(s);
  }

  /** Brücken, unter denen nichts mehr liegt (das Hindernis wurde abgerissen), werden wieder Band */
  private ebne(s: Sim) {
    let sperre: Set<number> | undefined;
    for (const l of this.linien)
      for (const g of [...l.abnehmer, ...l.module.flatMap((m) => m.zuleitungen)])
        for (let i = 0; i < g.befehle.length; i++) {
          const c = g.befehle[i];
          if (c.t !== 'dig' || !this.steht(s, c)) continue;
          const weg = s.bei(c.x0, c.y0)!.weg;
          if (!weg.length) continue;
          if (!sperre) this.gassen(s, (sperre = this.belegtVorne(s)));
          if (!weg.every((f) => !s.belegt[f] && !s.loch[f] && s.eigen(this.p, f) && !sperre!.has(f))) continue;
          const felder = [feld(c.x0, c.y0), ...weg, feld(c.x1, c.y1)];
          const band = felder.map((f): Setzen => ({ t: 'place', p: this.p, art: 'band', x: f % W, y: Math.floor(f / W), dir: c.dir }));
          s.anwenden({ t: 'remove', p: this.p, x: c.x0, y: c.y0 });
          if (this.steht(s, c)) continue; // vom Partner gesperrt
          for (const b of band) s.anwenden(b);
          g.befehle.splice(i, 1, ...band);
          i += band.length - 1;
          sperre = undefined;
        }
  }

  /**
   * Der Ausgang eines Moduls ist nur dann ein Verteiler, wenn dort wirklich mehrere Wege beginnen;
   * bei einem einzigen ist er ein einfaches Band dorthin.
   */
  private weichen(s: Sim) {
    const module = [...this.linien.flatMap((l) => l.module), ...(this.extra ? [this.extra.modul] : [])];
    const wege: Gruppe[] = [
      ...this.linien.flatMap((l) => [...l.abnehmer, ...l.module.flatMap((m) => m.zuleitungen)]),
      ...(this.extra ? [this.extra.weg, ...this.extra.modul.zuleitungen] : []),
    ];
    for (const m of module) {
      const x = m.x + m.plan.ausgang.x, y = m.y + m.plan.ausgang.y, aus = feld(x, y);
      const c = m.befehle.find((q): q is Extract<Befehl, { t: 'place' }> => q.t === 'place' && q.x === x && q.y === y);
      if (!c || !this.steht(s, c)) continue;
      const ziele = wege.flatMap((g) => {
        const a = g.befehle[0];
        if (!a) return [];
        const f = a.t === 'place' ? feld(a.x, a.y) : feld(a.x0, a.y0);
        const d = [0, 1, 2, 3].find((d) => nachbar(aus, d) === f);
        return d === undefined ? [] : [d];
      });
      if (!ziele.length) continue;
      const art = ziele.length > 1 ? 'verteiler' : 'band';
      const dir = art === 'band' ? ziele[0] : c.dir;
      if (c.art === art && c.dir === dir) continue;
      const neu = { ...c, art, dir } as const;
      if (c.art === 'verteiler') s.anwenden({ t: 'remove', p: this.p, x, y });
      s.anwenden(neu);
      if (this.steht(s, neu)) m.befehle[m.befehle.indexOf(c)] = neu;
      else s.anwenden(c);
    }
  }

  /** Weg (und Posten) abreißen, samt allem, was seitlich in ihn mündet */
  private entferne(s: Sim, l: Linie, a: Abnehmer) {
    const i = l.abnehmer.indexOf(a);
    if (i < 0) return;
    l.abnehmer.splice(i, 1);
    this.reisseAb(s, a);
    if (a.posten) this.reisseAb(s, a.posten);
    for (const x of this.linien) for (const b of [...x.abnehmer]) if (b.muendet === a) this.entferne(s, x, b);
  }

  private reisseModul(s: Sim, m: Modul) {
    for (const z of m.zuleitungen) this.reisseAb(s, z);
    this.reisseAb(s, m);
    this.schliesse(s, m);
  }

  /** die angezapften Bänder wieder herstellen */
  private schliesse(s: Sim, m: Modul) {
    for (const { g, band, verteiler } of m.zapfen.splice(0)) {
      const i = g.befehle.indexOf(verteiler);
      if (i < 0 || !this.steht(s, verteiler) || band.t !== 'place') continue;
      s.anwenden({ t: 'remove', p: this.p, x: band.x, y: band.y });
      s.anwenden(band);
      g.befehle[i] = band;
    }
  }

  private reisseAb(s: Sim, g: Gruppe) {
    for (const c of g.befehle) {
      if (!this.steht(s, c)) continue;
      const [x, y] = c.t === 'place' ? [c.x, c.y] : [c.x0, c.y0];
      s.anwenden({ t: 'remove', p: this.p, x, y });
    }
  }

  /** Alle Befehle ausführen; geht einer nicht, wird alles zurückgenommen */
  private baue(s: Sim, befehle: Setzen[]): boolean {
    for (let i = 0; i < befehle.length; i++) {
      const c = befehle[i];
      const frei = c.t === 'place' ? !s.bei(c.x, c.y) : !s.bei(c.x0, c.y0) && !s.bei(c.x1, c.y1);
      if (frei) s.anwenden(c);
      if (!frei || !this.steht(s, c)) {
        this.reisseAb(s, { befehle: befehle.slice(0, i), fehltSeit: 0 });
        return false;
      }
    }
    return true;
  }

  // ---------- Platz und Wege ----------
  private spieler = 2;
  /** Eigene Koordinaten: auf Platz 0 zurückgedreht, damit alle Plätze gleich suchen */
  private rang(f: number) {
    if (this.spieler <= 2) return this.p ? W * H - 1 - f : f;
    let x = f % W, y = Math.floor(f / W);
    for (let i = 0; i < this.p; i++) [x, y] = [y, W - 1 - x];
    return feld(x, y);
  }

  /** Felder, in die schon ein Gebäude hineinliefert, und Plätze vor noch freien Eingängen */
  private belegtVorne(s: Sim, ohne?: Set<number>): Set<number> {
    const out = new Set<number>();
    // am Ausgang eines Moduls bleibt Platz für die nächste Abzweigung, auch solange er nur ein Band ist
    for (const m of this.linien.flatMap((l) => l.module)) {
      const aus = feld(m.x + m.plan.ausgang.x, m.y + m.plan.ausgang.y);
      for (let d = 0; d < 4; d++) out.add(nachbar(aus, d));
    }
    for (const b of s.bauten.values()) {
      if (b.art === 'vortex' || b.art === 'posten' || b.art === 'muell') continue;
      if (b.art === 'untergrund' && b.einstieg) continue;
      if (ohne?.has(b.felder[0])) continue;
      for (const f of b.felder)
        for (let d = 0; d < 4; d++) if (b.art === 'verteiler' || d === b.dir) out.add(nachbar(f, d));
    }
    return out;
  }

  /** Vor jedem freien Vortex-Eingang eine Gasse bis ins Freie: sonst mauern die Leitungen den Zugang von weiter außen ein */
  private gassen(s: Sim, sperre: Set<number>, ziel?: Set<number>) {
    for (const e of s.eingaenge(s.vortex(this.p)))
      if (!ziel?.has(e.f)) for (let k = 0, f = e.f; k < 6; k++) sperre.add((f = nachbar(f, gegen(e.d))));
  }

  private nutzbar(s: Sim, f: number) {
    return f >= 0 && !s.belegt[f] && !s.vorkommen[f] && !s.loch[f] && s.eigen(this.p, f);
  }

  private rand?: Uint8Array;
  private vorkommenRand(s: Sim): Uint8Array {
    if (this.rand) return this.rand;
    this.rand = new Uint8Array(W * H);
    for (let f = 0; f < W * H; f++) {
      if (!s.vorkommen[f]) continue;
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) if (inKarte(f % W + i, Math.floor(f / W) + j)) this.rand[feld(f % W + i, Math.floor(f / W) + j)] = 1;
    }
    return this.rand;
  }

  /** freie eigene Vorkommensfelder dieser Ware, die nächsten zum Vortex zuerst */
  private quellen(s: Sim, ware: number): number[] {
    const out: number[] = [];
    for (let f = 0; f < W * H; f++) if (s.vorkommen[f] === ware && !s.belegt[f] && s.eigen(this.p, f)) out.push(f);
    const v = s.vortex(this.p).felder[4];
    const d = (f: number) => (f % W - v % W) ** 2 + (Math.floor(f / W) - Math.floor(v / W)) ** 2;
    return out.sort((a, b) => d(a) - d(b) || this.rang(a) - this.rang(b));
  }

  private ausgaenge(m: Modul): Start[] {
    const v = feld(m.x + m.plan.ausgang.x, m.y + m.plan.ausgang.y);
    return [0, 1, 2, 3].map((d) => ({ f: nachbar(v, d), d }));
  }

  /** Ein Block aus möglichst vielen gleichen Maschinen nebeneinander; passt er nirgends, ein schmalerer */
  private baueModul(s: Sim, stufe: number, vor: Modul | null, mission?: Bauplan): Modul | null {
    if (stufe > 1 && !vor && !mission) return null;
    const basis = mission ?? planFuer(s, stufe);
    if (basis.teile.some((q) => (AB_STUFE[q.art] ?? 1) > s.stufe(this.p))) return null;
    // Wohin es zieht: zur Vorstufe und zu den Vorkommen. Breiter als Zustrom und Vorkommen lohnt nicht
    const anker: Anker[] = vor ? [{ f: feld(vor.x, vor.y), i: basis.eingaenge.findIndex((e) => e.zutat === 'vorstufe') }] : [];
    const rate = planRate(basis, s.werte), band = jeMinute('extraktor', s.werte), traegt = (60 * TICKS_PRO_SEKUNDE) / BAND_TICKS[s.seiten[this.p].forschung.band];
    // so breit, dass die Vorstufe den Block füllt (aufgerundet)
    let hoechstens = vor ? Math.ceil((vor.breite * planRate(vor.plan, s.werte)) / rate) : Infinity;
    for (const [i, e] of basis.eingaenge.entries()) if (e.zutat !== 'vorstufe') {
      const q = this.quellen(s, ware(s, stufe, e));
      if (!q.length) return null;
      anker.push({ f: q[0], i });
      hoechstens = Math.min(hoechstens, Math.floor((q.length * band) / rate) || 1);
    }
    const sperre = this.belegtVorne(s);
    // vor den Vortex-Eingängen Platz lassen, auch vor den noch nicht erforschten
    const v = s.vortex(this.p);
    for (const e of vortexEingaenge(v.x, v.y, s.front(this.p))) sperre.add(nachbar(e.f, gegen(e.d)));
    // für 25 Stück einer Mission genügt ein Grundriss
    for (const breite of mission ? [1] : KI_BREITEN) {
      // auch der Eingang mit dem größten Bedarf muss auf ein Band passen
      if (breite > hoechstens || (breite > 1 && breite * rate * groessterBedarf(basis, s.werte) > traegt)) continue;
      // nebeneinander kreuzen sich die Zubänder und brauchen Brücken. Ohne erforschte Brücke
      // erst einmal ein einzelner Grundriss
      const ohneBruecken = !s.seiten[this.p].forschung.tunnel && basis.eingaenge.length > 1;
      if (ohneBruecken && breite > 1) continue;
      // ohne Maschine (Stufe 1) gibt es nichts nebeneinanderzustellen: die Breite sind nur mehr Extraktoren auf dem
      // einen Band. parallel() würde das Band bloß teilen und wieder zusammenführen
      const roh = basis.teile.every((q) => !s.werte.takt[q.art]);
      const m = this.setzeBlock(s, stufe, vor, mission || roh || ohneBruecken ? basis : parallel(basis, breite), breite, anker, sperre);
      if (m) return m;
    }
    return null;
  }

  private setzeBlock(s: Sim, stufe: number, vor: Modul | null, block: Bauplan, breite: number, anker: Anker[], sperre: Set<number>): Modul | null {
    const plaetze: { x: number; y: number; n: number; plan: Bauplan; wert: number }[] = [];
    for (let n = 0; n < 4; n++) {
      const plan = gedreht(block, n);
      for (let y = 1; y + plan.hoch < H; y += 2)
        for (let x = 1; x + plan.breit < W; x += 2) {
          let wert = 0;
          // gemessen wird am Feld vor dem Eingang, nicht an der Mitte: sonst liegt der Block oft mit dem Rücken
          // zur Quelle, und die Zubänder laufen in Schlaufen um ihn herum
          for (const a of anker) {
            const e = plan.eingaenge[a.i];
            wert += abstand(a.f, x + e.x - 2 * DX[e.dir], y + e.y - 2 * DY[e.dir]);
          }
          plaetze.push({ x, y, n, plan, wert });
        }
    }
    plaetze.sort((a, b) => a.wert - b.wert || a.n - b.n || this.rang(feld(a.x, a.y)) - this.rang(feld(b.x, b.y)));
    const rand = this.vorkommenRand(s);
    let versuche = 0;
    for (const { x, y, n, plan } of plaetze) {
      // rundherum ein Feld Luft, hinter den Eingängen zwei
      let frei = true;
      for (let j = -1; j <= plan.hoch && frei; j++)
        for (let i = -1; i <= plan.breit && frei; i++) frei = inKarte(x + i, y + j) && this.nutzbar(s, feld(x + i, y + j)) && !sperre.has(feld(x + i, y + j)) && !rand[feld(x + i, y + j)];
      frei &&= plan.eingaenge.every((e) => [1, 2].every((k) => {
        const a = x + e.x - k * DX[e.dir], b = y + e.y - k * DY[e.dir];
        return inKarte(a, b) && this.nutzbar(s, feld(a, b));
      }));
      if (!frei) continue;
      const befehle: Setzen[] = [
        ...plan.teile.map((q): Setzen => ({ t: 'place', p: this.p, art: q.art, x: x + q.x, y: y + q.y, dir: q.dir, spiegel: q.spiegel })),
        ...plan.bruecken.map((q): Setzen => ({ t: 'dig', p: this.p, x0: x + q.x0, y0: y + q.y0, x1: x + q.x1, y1: y + q.y1, dir: q.dir })),
      ];
      if (!this.baue(s, befehle)) continue;
      const m: Modul = { stufe, breite, plan, x, y, befehle, fehltSeit: 0, zuleitungen: [], zapfen: [] };
      if (this.verbinde(s, m, vor)) return m;
      // ohne Brücken kann das erste Zuband den zweiten Eingang einschließen: dann andersherum
      if (!s.seiten[this.p].forschung.tunnel && plan.eingaenge.length > 1) {
        for (const z of m.zuleitungen.splice(0)) this.reisseAb(s, z);
        this.schliesse(s, m);
        if (this.verbinde(s, m, vor, true)) return m;
      }
      this.reisseModul(s, m);
      // eine Mission hat viele Eingänge: ein paar Plätze mehr probieren
      if (++versuche >= (plan.eingaenge[0].ware !== undefined ? 24 : 4)) break;
    }
    return null;
  }

  private verbinde(s: Sim, m: Modul, vor: Modul | null, rueckwaerts = false): boolean {
    const stummel = m.plan.eingaenge.map((e) => feld(m.x + e.x, m.y + e.y));
    // Platz vor den noch offenen Eingängen freihalten
    const offen = new Set(m.plan.eingaenge.map((e, i) => nachbar(stummel[i], gegen(e.dir))));
    const folge = stummel.map((_, i) => i);
    if (rueckwaerts) folge.reverse();
    for (const i of folge) {
      const e = m.plan.eingaenge[i];
      offen.delete(nachbar(stummel[i], gegen(e.dir)));
      const ziel = new Set([stummel[i]]);
      if (e.zutat === 'vorstufe') {
        const weg = this.weg(s, this.ausgaenge(vor!), ziel, offen, gegen(e.dir));
        if (!weg || !this.baue(s, weg.befehle)) return false;
        m.zuleitungen.push({ befehle: weg.befehle, fehltSeit: 0 });
        continue;
      }
      // so viele Extraktoren, wie die Maschinen verbrauchen: der erste Weg führt zum Stummel, die weiteren münden seitlich ein
      const baender = new Map<number, number>(); // Feld eines Zubands -> seine Richtung
      const soll = this.extraktorenJe(s, m, i);
      for (let k = 0; k < soll; k++) {
        if (!this.zufuhr(s, m, i, baender, k ? null : stummel[i], offen)) {
          if (2 * k < soll) return false; // halb leer lohnt nicht: dann lieber schmaler
          break;
        }
      }
    }
    return true;
  }

  /** Ein weiterer Extraktor für den Eingang i: zum Stummel, sonst seitlich in das Zuband */
  private zufuhr(s: Sim, m: Modul, i: number, baender: Map<number, number>, stummel: number | null, meide?: Set<number>): boolean {
    const e = m.plan.eingaenge[i], starts: Start[] = [];
    if (e.zutat === 'vorstufe') return false;
    for (const q of this.quellen(s, ware(s, m.stufe, e)))
      for (let d = 0; d < 4; d++) starts.push({ f: nachbar(q, d), d, quelle: q });
    const weg = stummel === null ? this.weg(s, starts, new Set(baender.keys()), meide, -1, undefined, baender)
      : this.weg(s, starts, new Set([stummel]), meide, gegen(e.dir));
    if (!weg || weg.quelle === undefined) return e.ware !== undefined && stummel !== null && this.zapfe(s, m, i, stummel, meide);
    const befehle: Setzen[] = [{ t: 'place', p: this.p, art: 'extraktor', x: weg.quelle % W, y: Math.floor(weg.quelle / W), dir: weg.startDir }, ...weg.befehle];
    if (!this.baue(s, befehle)) return false;
    m.zuleitungen.push({ befehle, fehltSeit: 0, eingang: i });
    for (const c of befehle) if (c.t === 'place' && c.art === 'band') baender.set(feld(c.x, c.y), c.dir);
    return true;
  }

  /**
   * Sind die Vorkommen für eine Mission zugebaut, zweigt sie von einem eigenen Band ab, das dieselbe Ware führt: das
   * Band wird zum Verteiler, bis die Mission vorbei ist.
   */
  private zapfe(s: Sim, m: Modul, i: number, stummel: number, meide?: Set<number>): boolean {
    const e = m.plan.eingaenge[i], stellen = new Map<number, { g: Gruppe; c: Setzen }>(), starts: Start[] = [];
    for (const n of this.linien.flatMap((l) => l.module)) {
      const gruppen: Gruppe[] = n.zuleitungen.filter((z) => z.eingang !== undefined && ware(s, n.stufe, n.plan.eingaenge[z.eingang]) === e.ware);
      // das Modul der Stufe 1 gibt die rohe Form aus
      if (n.stufe === 1 && ware(s, 1, n.plan.eingaenge[0]) === e.ware) gruppen.push(n);
      for (const g of gruppen)
        for (const c of g.befehle) if (c.t === 'place' && c.art === 'band' && this.steht(s, c)) stellen.set(feld(c.x, c.y), { g, c });
    }
    for (const f of stellen.keys())
      for (let d = 0; d < 4; d++) {
        // der Verteiler darf sonst nirgends hineinliefern, sonst verunreinigt er ein Nachbarband
        const dicht = [0, 1, 2, 3].every((q) => {
          const b = s.bauten.get(s.belegt[nachbar(f, q)]);
          if (q === d || !b) return true;
          if (b.art === 'band' || b.art === 'filter' || b.art === 'untergrund') return !s.passtTransport(b, q);
          return b.art !== 'verteiler' && b.art !== 'muell' && b.dir !== q;
        });
        if (dicht) starts.push({ f: nachbar(f, d), d, quelle: f, zapf: true });
      }
    const weg = starts.length ? this.weg(s, starts, new Set([stummel]), meide, gegen(e.dir)) : null;
    if (!weg || weg.quelle === undefined || !this.baue(s, weg.befehle)) return false;
    const { g, c } = stellen.get(weg.quelle)!;
    if (c.t !== 'place') return false;
    const verteiler: Setzen = { ...c, art: 'verteiler' };
    s.anwenden(verteiler);
    if (!this.steht(s, verteiler)) {
      this.reisseAb(s, { befehle: weg.befehle, fehltSeit: 0 });
      return false;
    }
    g.befehle[g.befehle.indexOf(c)] = verteiler;
    m.zapfen.push({ g, band: c, verteiler });
    m.zuleitungen.push({ befehle: weg.befehle, fehltSeit: 0, eingang: i });
    return true;
  }

  /** So viele Extraktoren braucht jeder Eingang eines Blocks bei den erforschten Tempi; mehr als das Band trägt nie */
  private extraktorenJe(s: Sim, m: Modul, i: number): number {
    const f = s.seiten[this.p].forschung, foerder = jeMinute('extraktor', s.werte) * (100 + FOERDER_PLUS * f.foerderung);
    const band = Math.floor((100 * 60 * TICKS_PRO_SEKUNDE) / BAND_TICKS[f.band] / foerder);
    return Math.max(1, Math.min(band, Math.ceil((m.breite * planRate(m.plan, s.werte) * bedarf(m.plan, m.plan.eingaenge[i].zutat, s.werte) * (100 + MASCHINEN_PLUS * f.maschine)) / foerder)));
  }

  /** Sind die Maschinen schneller geworden, einen Extraktor nachlegen */
  private legeNach(s: Sim): boolean {
    return this.linien.some((l, n) => l.module.some((m, k) => m.plan.eingaenge.some((_, i) => {
      const da = m.zuleitungen.filter((z) => z.eingang === i);
      if (!da.length || da.length >= this.extraktorenJe(s, m, i)) return false;
      const baender = new Map<number, number>();
      for (const z of da) for (const c of z.befehle) if (c.t === 'place' && c.art === 'band') baender.set(feld(c.x, c.y), c.dir);
      return baender.size > 0 && this.versuche(s, `zu${n}-${k}-${i}`, () => this.zufuhr(s, m, i, baender, null), 60);
    })));
  }

  /**
   * Billigster Weg für ein Band von einem der Starts in ein Zielfeld, mit Untergrund über Hindernisse.
   * verboten: Richtung, mit der nicht ins Ziel geliefert werden darf. quer: Zielfelder, die Bänder sind (nicht von vorn).
   */
  private weg(s: Sim, starts: Start[], ziel: Set<number>, meide = new Set<number>(), verboten = -1, nur = new Map<number, number>(), quer?: Map<number, number>, frei?: Set<number>): Weg | null {
    // Eingänge nehmen nur aus einer Richtung, Bänder nicht von vorn
    const passt = (f: number, d: number) => (nur.get(f) ?? d) === d && !(quer?.has(f) && d === gegen(quer.get(f)!));
    const sperre = this.belegtVorne(s, frei);
    // Direkt vor einem freien Vortex-Eingang läuft kein Band vorbei. Weiter draußen ungern, aber lieber quer durch als
    // außen herum: eine Schlaufe um die Gasse stellt den Eingang genauso zu
    const gasse = new Set<number>();
    for (const e of s.eingaenge(s.vortex(this.p)))
      if (!ziel.has(e.f)) {
        let f = nachbar(e.f, gegen(e.d));
        sperre.add(f);
        for (let k = 1; k < 6; k++) gasse.add((f = nachbar(f, gegen(e.d))));
      }
    // Bänder direkt um ein Vorkommen mauern es ein: lieber mit etwas Abstand
    const rand = this.vorkommenRand(s);
    const eng = (f: number) => SCHRITT * ((rand[f] && !(ernte && s.vorkommen[f]) ? 5 : 0) + (gasse.has(f) ? 3 : 0));
    /** je weiter innen ein Extraktor sitzt, desto lieber: der Rand bleibt für die nächsten */
    const aussen = (q: number) => {
      let n = 8;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) if ((i || j) && inKarte(q % W + i, Math.floor(q / W) + j) && s.vorkommen[feld(q % W + i, Math.floor(q / W) + j)]) n--;
      return n;
    };
    // Zubänder von Extraktoren dürfen durchs Vorkommen laufen: so stehen auch innen Extraktoren, beidseits des Bands
    const ernte = starts.some((a) => a.quelle !== undefined);
    const offenes = (f: number) => (this.nutzbar(s, f) || !!frei?.has(f) || (ernte && f >= 0 && !!s.vorkommen[f] && !s.belegt[f] && s.eigen(this.p, f))) && !meide.has(f);
    const tunnelZu = (f: number) => !!s.unter[f] || s.bauten.get(s.belegt[f])?.art === 'untergrund';
    // Zustand = Feld * 4 + Richtung, in der die Ware dort ankommt
    const n = W * H * 4, kosten = new Int32Array(n).fill(1 << 30), von = new Int32Array(n).fill(-1), sprung = new Int32Array(n);
    const eimer: number[][] = [];
    const lege = (z: number, k: number, v: number, t = 0) => {
      if (k >= kosten[z]) return;
      kosten[z] = k;
      von[z] = v;
      sprung[z] = t;
      (eimer[k] ??= []).push(z);
    };
    const start = new Map<number, Start>();
    for (const a of starts) {
      if (a.f < 0) continue;
      // ein Extraktor, in den sonst ein Band liefert, würde es verstopfen
      if (a.quelle !== undefined && !a.zapf && sperre.has(a.quelle)) continue;
      // direkt ins eigene Zuband, ohne Band dazwischen
      if (a.quelle !== undefined && quer?.has(a.f) && a.d !== gegen(quer.get(a.f)!)) return { befehle: [], quelle: a.quelle, startDir: a.d, ende: a.f };
      if (ziel.has(a.f)) continue;
      const fremd = sperre.has(a.f) && a.quelle !== undefined;
      if (!offenes(a.f) || fremd) continue;
      const z = a.f * 4 + a.d;
      if (!start.has(z)) {
        start.set(z, a);
        lege(z, a.quelle === undefined ? 0 : SCHRITT * 2 * aussen(a.quelle), -1);
      }
    }
    for (let k = 0; k < eimer.length; k++)
      for (const z of eimer[k] ?? []) {
        if (kosten[z] !== k) continue;
        const c = z >> 2, d = z & 3;
        // gerade oder mit Kurve weiter
        for (let e = 0; e < 4; e++) {
          if (e === gegen(d)) continue;
          const f = nachbar(c, e);
          if (ziel.has(f) && e !== verboten && passt(f, e)) return this.zurueck(s, z, e, 0, von, sprung, start, f);
          // bei gleicher Länge der Weg mit weniger Kurven: sonst laufen die Bänder in Treppen
          if (f >= 0 && offenes(f) && !sperre.has(f)) lege(f * 4 + e, k + SCHRITT + (e === d ? 0 : 1) + eng(f), z);
        }
        // unter einem Hindernis durch: Einstieg hier (nicht über einem fremden Weg), Ausstieg weiter vorn
        // Nur ein echtes Hindernis rechtfertigt sie, nie bloß der Aufschlag am Vorkommen
        let x = c, hindernis = false;
        for (let weit = 1; !s.unter[c] && weit <= 10 && weit <= UNTERGRUND_LAENGE[s.seiten[this.p].forschung.tunnel] + 1; weit++) {
          x = nachbar(x, d);
          if (x < 0 || tunnelZu(x)) break;
          const frei = offenes(x) && !sperre.has(x);
          if (weit < 2 || !frei || !hindernis) {
            hindernis ||= !frei; // ab dem nächsten Ausstieg liegt dieses Feld unter der Brücke
            continue;
          }
          const f = nachbar(x, d);
          if (ziel.has(f) && d !== verboten && passt(f, d)) return this.zurueck(s, z, d, weit, von, sprung, start, f);
          if (f >= 0 && offenes(f) && !sperre.has(f)) lege(f * 4 + d, k + SCHRITT * (weit + 4) + eng(f), z, weit);
        }
      }
    return null;
  }

  private zurueck(s: Sim, z: number, e: number, weit: number, von: Int32Array, sprung: Int32Array, start: Map<number, Start>, ende: number): Weg | null {
    const befehle: Setzen[] = [], belegt = new Set<number>();
    let ok = true;
    const setze = (c: number, ein: number, aus: number, tunnel: number) => {
      const felderHier = [c];
      if (tunnel) {
        let x = c;
        for (let i = 0; i < tunnel; i++) x = nachbar(x, ein);
        felderHier.push(x);
        const pfad = untergrundWeg((f) => !!s.unter[f] || s.bauten.get(s.belegt[f])?.art === 'untergrund', c, x, UNTERGRUND_LAENGE[s.seiten[this.p].forschung.tunnel]);
        if (!pfad) ok = false;
        befehle.push({ t: 'dig', p: this.p, x0: c % W, y0: Math.floor(c / W), x1: x % W, y1: Math.floor(x / W), dir: ein, einDir: ein });
      } else befehle.push({ t: 'place', p: this.p, art: 'band', x: c % W, y: Math.floor(c / W), dir: aus });
      for (const f of felderHier) {
        if (belegt.has(f)) ok = false; // der Weg kreuzt sich selbst
        belegt.add(f);
      }
    };
    // letztes Stück, dann rückwärts bis zum Start
    setze(z >> 2, z & 3, e, weit);
    let q = z;
    while (von[q] >= 0) {
      const v = von[q];
      setze(v >> 2, v & 3, q & 3, sprung[q]);
      q = v;
    }
    const a = start.get(q)!;
    if (a.quelle !== undefined && belegt.has(a.quelle)) ok = false;
    return ok ? { befehle: befehle.reverse(), quelle: a.quelle, startDir: a.d, ende } : null;
  }

  // ---------- Front ----------
  private offen?: Uint8Array;
  /** Felder, die vom eigenen Vortex aus ohne Brücke zu erreichen sind: die Front zieht nicht zu den Inseln */
  private zuLande(s: Sim): Uint8Array {
    if (this.offen) return this.offen;
    const da = (this.offen = new Uint8Array(W * H)), reihe = [s.vortex(this.p).felder[0]];
    da[reihe[0]] = 1;
    for (const f of reihe)
      for (let d = 0; d < 4; d++) {
        const g = nachbar(f, d);
        if (g >= 0 && !da[g] && !s.loch[g]) da[g] = 1, reihe.push(g);
      }
    return da;
  }

  /** Was der Front noch fehlt: erst die Formen der erforschten Stufen (sie liegen außerhalb des Startgebiets), dann die Farben */
  private fehlende(s: Sim): number[] {
    const formen: number[] = [];
    for (let n = 1; n <= s.stufe(this.p); n++)
      for (const e of planFuer(s, n).eingaenge) if (e.zutat !== 'vorstufe' && istForm(ware(s, n, e))) formen.push(ware(s, n, e));
    return [
      ...[...new Set(formen)].filter((w) => !this.erschlossen(s, w)),
      ...(['rot', 'blau', 'stern', 'gelb'] as const).map((z) => vorkommenWare(s.satz, z)).filter((w) => !this.quellen(s, w).length),
    ];
  }

  /** Capture: der nächste fremde Siegpunkt, außer ein fehlendes Vorkommen liegt näher */
  private punktZiel(s: Sim): [number, number] | null {
    const v = s.vortex(this.p).felder[4], meins = s.teams[this.p] + 1;
    const weit = (f: number) => (f % W - v % W) ** 2 + (Math.floor(f / W) - Math.floor(v / W)) ** 2;
    const punkte = s.punkte.filter((t) => s.gebiet.herr[turmZone(t)] !== meins).map(([x, y]) => feld(x + 1, y + 1));
    if (!punkte.length) return null;
    const fehlt = this.fehlende(s);
    for (let f = 0; f < W * H; f++) if (fehlt.includes(s.vorkommen[f]) && this.zuLande(s)[f]) punkte.push(f);
    punkte.sort((a, b) => weit(a) - weit(b) || this.rang(a) - this.rang(b));
    return [punkte[0] % W, Math.floor(punkte[0] / W)];
  }

  /** Wohin die Front soll: zum nächsten fehlenden Vorkommen, sonst zum gegnerischen Vortex */
  private ziel(s: Sim): [number, number] {
    const punkt = this.punktZiel(s);
    if (punkt) return punkt;
    for (const ware of this.fehlende(s)) {
      let beste = -1, wert = Infinity;
      const v = s.vortex(this.p).felder[4];
      for (let f = 0; f < W * H; f++) {
        if (s.vorkommen[f] !== ware || !this.zuLande(s)[f]) continue;
        const d = (f % W - v % W) ** 2 + (Math.floor(f / W) - Math.floor(v / W)) ** 2;
        if (d < wert || (d === wert && this.rang(f) < this.rang(beste))) beste = f, wert = d;
      }
      if (beste >= 0) return [beste % W, Math.floor(beste / W)];
    }
    // zu dritt und viert: der nächste gegnerische Vortex, der noch steht
    const v = s.vortex(this.p).felder[4];
    const weit = (f: number) => (f % W - v % W) ** 2 + (Math.floor(f / W) - Math.floor(v / W)) ** 2;
    const feinde = s.teams.map((_, q) => q).filter((q) => s.lebt[q] && !s.verbuendet(q, this.p)).map((q) => s.vortex(q).felder[4]);
    feinde.sort((a, b) => weit(a) - weit(b) || this.rang(a) - this.rang(b));
    const mitte = this.spieler <= 2 ? this.rang(feld(W >> 1, H >> 1)) : feld(W >> 1, H >> 1);
    // Türme, die noch nicht dem eigenen Team gehören und näher liegen als der Gegner: früh hin lohnt sich
    const tuerme = s.tuerme.filter((t) => s.gebiet.herr[turmZone(t)] !== s.teams[this.p] + 1)
      .map(([x, y]) => feld(x + 1, y + 1)).filter((f) => !feinde.length || weit(f) < weit(feinde[0]));
    tuerme.sort((a, b) => weit(a) - weit(b) || this.rang(a) - this.rang(b));
    // erst die eigene Hälfte ausbauen, dann auf den gegnerischen Vortex
    const g = tuerme[0] ?? (s.stufe(this.p) < KI_PROFILE[this.profil].angriffAb ? mitte : feinde[0] ?? mitte);
    return [g % W, Math.floor(g / W)];
  }

  /** freie 3×3-Plätze, die dem Ziel am nächsten liegen und Abstand zu den eigenen Posten halten */
  /** ohne: linke obere Ecke eines Postens, der gerade umziehen soll und deshalb nicht im Weg ist */
  private postenPlaetze(s: Sim, ohne?: [number, number]): [number, number][] {
    const [zx, zy] = this.ziel(s);
    // Posten stapeln nicht: Abstand zu allen des Teams (Henning, 02.01.2027)
    const team = [...s.bauten.values()].filter((b) => b.art === 'posten' && s.teams[b.p] === s.teams[this.p] && !(ohne && b.x === ohne[0] && b.y === ohne[1]));
    const sperre = this.belegtVorne(s);
    const out: [number, number, number][] = [];
    const n = GEBAEUDE.posten.breit;
    for (let y = 1; y + n < H; y += 2)
      for (let x = 1; x + n < W; x += 2) {
        if (team.some((b) => (b.x - x) ** 2 + (b.y - y) ** 2 < POSTEN_ABSTAND2)) continue;
        const fs = felder('posten' as Art, x, y, 0)!;
        if (!fs.every((f) => this.nutzbar(s, f) && !sperre.has(f))) continue;
        out.push([x, y, (x + 1 - zx) ** 2 + (y + 1 - zy) ** 2]);
      }
    out.sort((a, b) => a[2] - b[2] || this.rang(feld(a[0], a[1])) - this.rang(feld(b[0], b[1])));
    return out.map(([x, y]) => [x, y]);
  }
}

/**
 * Mindestabstand² zwischen den Frontposten der KI (Henning, 02.01.2027: sonst verlieren sie Wirkradius): drei
 * Halbwertsweiten, also 21 Felder, dort drückt ein Posten noch mit einem Zehntel. Ohne passenden Platz bleibt der
 * Nachschub bei den stehenden Posten.
 */
const POSTEN_ABSTAND2 = (3 * FRONTPOSTEN.halbwert) ** 2;
/** So viele Felder muss eine Abkürzung mindestens sparen, damit ein stehendes Band dafür weicht */
const UMWEG = 6;
/** so viele Abkürzungen werden je Durchgang höchstens gesucht */
const VERSUCHE = 6;
/** Kosten eines Felds Band; eine Kurve kostet ein Viertel davon */
const SCHRITT = 4;
/** quelle: Extraktorplatz; mit zapf stattdessen das Band, das zum Verteiler wird */
interface Start { f: number; d: number; quelle?: number; zapf?: boolean }
interface Weg { befehle: Setzen[]; quelle?: number; startDir: number; ende: number }
