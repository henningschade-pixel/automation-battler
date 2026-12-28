// Oberfläche: Kamera, Bauleiste, Eingabe, Infokarte, Zielleiste.
import '@fontsource-variable/figtree';
import '@fontsource-variable/fredoka';
import './stil.css';
import { AB_STUFE, FORSCHUNG, Forschung, MISSION, Sieg, STUFEN, UNTERGRUND_LAENGE, POSTEN_MAX } from './config';
import { BILD, GROESSEN, Groesse, verlaufsBild, wert, werteBei, zahl, zeit } from './ansicht/verlaufsbild';
import { Bauen, Verlauf } from './ansicht/rueck';
import { Anker, Hub, kurveVon, planeZug, richteWeg, passendeRichtung, wegUeber, zulauf, } from './ansicht/bauen';
import { benenneUm, liesBlaupausen, merke, SPEICHER } from './ansicht/blaupausen';
import { AUSGANG_DREH, ausgaenge, schalte, spiegleWeiche, STANDARD_WEICHE, Weiche, ZIELFORMEN } from './sim/weiche';
import { drehe, kopiere, mitte, ohne, schneidbar, spiegle, strecke, versetzen, Vorlage, waehleAus, kombiniere, Wahlart, zulaufKette, Teil } from './ansicht/auswahl';
import { bauBild } from './ansicht/grafik';
import { DesignId, leseDesign, setzeDesign } from './ansicht/design';
import { Geist, Karte, T } from './ansicht/karte';
import { bauKlang, Horcher, KlangBau, leseTon, Ton } from './ansicht/ereignisse';
import { Klaenge } from './ansicht/klang';
import { baueMenue, leseModus, leseSieg, Wahl } from './ansicht/menue';
import { erklaerung, ERKLAERUNG_AUSWAHL, felderWort, FORSCHUNGEN, lageText, NAMEN, raten, Rate, rezepte, vorkommenName, warenName, TURM_HINWEIS, PUNKT_HINWEIS } from './ansicht/texte';
import { explosionsBild, teileListe, warenBild } from './ansicht/formbild';
import { farben } from './ansicht/farben';
import { meinName, MP, mpMitglied, mpFehlende, mpFromWorker, mpHost, mpInit, mpJoin, mpLeave, mpLocal, mpName, mpResume, mpSaved, mpUebernimm } from './net/mp';
import { UNENTSCHIEDEN } from './sim/sim';
import { zeichneLobby } from './ansicht/lobby';
import type { AnWorker, Auswertung, BauBild, Gegner, InfoBild, Spieler, VonWorker } from './protokoll';
import { istForm, parse } from './sim/formen';
import { gewaehlteKarte, meineKarte, punktZahl, waehlbar, waehleKarte } from './karten';
import { vortexeFuer } from './sim/landkarte';
import { KLASSISCH, Satz, stufenFarbe, stufenFormen } from './sim/satz';
import { eingaenge, istMaschine } from './sim/lage';
import { Art, DX, DY, feld, felder, H, inKarte, setzeMasse, W } from './sim/raster';
import { bauverbot } from './sim/regeln';
import { zoneVon } from './sim/gebiet';
import { untergrundWeg } from './sim/transport';
import { liesRaten, RatenOption, STANDARD, Werte } from './sim/werte';
import { baueUebersicht } from './ansicht/uebersicht';

declare const __BUILD__: string;

const $ = (id: string) => document.getElementById(id)!;
/** läuft diese Seite als Blaupausen-Entwurf im Fenster über der Partie? */
const entwurf = location.hash === '#entwurf';
/** was der Entwurf von der Partie übernimmt, aus der er geöffnet wurde */
interface EntwurfLage { satz: Satz; werte: Werte; forschung: Record<Forschung, number>; formen: number[]; bearbeite?: string }
const karte = new Karte();
const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
// im Online-Spiel gehen die Eingaben des Gasts über das Netz statt an den eigenen Worker
const sende = (m: AnWorker) => {
  if (m.t === 'befehl' && MP?.started && !tempo) toast('In der Pause wird erst beim Weiterspielen gebaut.');
  if (!mpLocal(m)) worker.postMessage(m);
};
let ich = 0; // eigener Platz; allein immer 0, im Raum je nach Lobby
let teams = [0, 1]; // Team je Spieler der laufenden Partie
let lebt = [true, true];

type Werkzeug = Art | 'leeren' | 'auswahl' | 'sperre' | null;
// je Gruppe ein Block in der Bauleiste: Fördern und Befördern, Verarbeiten, Front, Bearbeiten
const GRUPPEN: [Werkzeug, string, string][][] = [
  [['extraktor', '1', 'Extraktor'], ['band', '2', 'Band'], ['verteiler', '3', 'Verteiler'], ['rotor', '4', 'Rotor'], ['filter', '5', 'Filter'], ['muell', '6', 'Müll']],
  // die Verarbeitung in der Reihenfolge, in der die Stufen sie meist brauchen (Henning)
  [['zerschneider', '7', 'Zerschneider'], ['stapler', '8', 'Stapler'], ['faerber', '9', 'Färber'], ['mischer', 'G', 'Mischer']],
  [['posten', '0', 'Frontposten']],
  [['auswahl', 'V', 'Auswahl'], ['leeren', 'X', 'Waren weg'], ['sperre', 'L', 'Sperren']],
];
const WERKZEUGE = GRUPPEN.flat();
const SYMBOL: Partial<Record<NonNullable<Werkzeug>, string>> = {
  auswahl: '<svg viewBox="0 0 16 16"><path d="M1 1h4v2H3v2H1zm6 0h2v2H7zm4 0h4v4h-2V3h-2zM1 7h2v2H1zm12 0h2v2h-2zM1 11h2v2h2v2H1zm6 2h2v2H7zm6-2h2v4h-4v-2h2z"/></svg>',
  sperre: '<svg viewBox="0 0 16 16"><path d="M5 7V5a3 3 0 0 1 6 0v2h1v7H4V7zm2 0h2V5a1 1 0 0 0-2 0z"/></svg>',
  leeren: '<svg viewBox="0 0 16 16"><path d="M3 5h10l-1 10H4zM6 1h4v1h4v2H2V2h4z"/></svg>',
};

let werkzeug: Werkzeug = null;
let dir = 0;
let gedrehtAuf = -1; // Feld, auf dem selbst gedreht wurde: dort gilt die eigene Wahl
let maus: [number, number] | null = null; // Feld unter der Maus
// laufender Bandzug: Start und weitere Anker; xZuerst gilt für das Stück ab dem letzten Anker
let zug: { anker: Anker[]; xZuerst: boolean | null; hube: Hub[] } | null = null;
let spiegel = false; // neue Maschinen mit dem zweiten Feld links
let rotorSpiegel = false; // neue Rotoren drehen gegen den Uhrzeigersinn
let weicheWahl: Weiche = STANDARD_WEICHE; // was neue Filter wohin schicken
let weicheSpiegel = false; // bei neuen Filtern geht der Rest nach links
let weicheAusgang = 0; // welcher Ausgang im Filtermenü gerade bearbeitet wird
let quellWahl = 0; // Entwurf: was neue Extraktoren fördern
const spiegelVon = (art: Art) => (art === 'rotor' ? rotorSpiegel : art === 'filter' ? weicheSpiegel : spiegel);
let rahmen: [number, number] | null = null; // Ecke, an der das Auswahlrechteck begonnen hat
let auswahl = new Set<number>();
let vorlage: Vorlage | null = null; // Kopie an der Maus
/** Gewähltes, das gerade mit der Maus gezogen wird. griff: Abstand seiner Mitte zur Maus */
let umzug: { ids: Set<number>; vorlage: Vorlage; griff: [number, number]; von: [number, number]; gedreht: boolean } | null = null;
let abreissen = false;
let bauen = false; // linke Taste gehalten: auf jedem neuen Feld wird gebaut
let wahlart: Wahlart = 'neu'; // was das laufende Rechteck mit der Auswahl macht
const verlauf = new Verlauf();
let raeumen: [number, number] | null = null; // Ecke des Rechtecks, das mit Umschalt abgerissen wird
let schieben: { x: number; y: number } | null = null;
let druck: { x: number; y: number } | null = null; // ohne Werkzeug links gedrückt: ohne Ziehen ist es ein Klick, der markiert
let infoId = 0;
let info: InfoBild | null = null;
let tempo = 1;
let satz: Satz = KLASSISCH;
let missionen = false; // läuft die Partie mit Missionen?
let missionsWare = 0; // Form der laufenden, für die Filterwahl
let werte: Werte = STANDARD; // Takte der laufenden Partie
let zielText = '';
let forschText = '';
let grundhinweis = '';
let stand = { stufe: 1, posten: 0, punkte: 0, forschung: { stufe: 0, posten: 0, band: 0, foerderung: 0, maschine: 0, frontTempo: 0, tunnel: 0 } as Record<Forschung, number> };
let beendet = false;
let kartenLage = '';
let ratenFaellig = false; // eine neue Partie: erst die Raten zeigen
let ratenHaelt = false; // online: der Gastgeber hat für die Übersicht angehalten

// ---------- Ton ----------
const ton = leseTon(localStorage.getItem('neu-ton'));
if (entwurf) ton.an = false; // die Partie darunter klingt weiter
const klaenge = new Klaenge(ton);
const horcher = new Horcher();
let gehoert: KlangBau[] | null = null; // Gebäude beim letzten Hinhören
let bautenNeu = false;
function waehleTon(neu: Partial<Ton>) {
  Object.assign(ton, neu);
  localStorage.setItem('neu-ton', JSON.stringify(ton));
  klaenge.stelle(ton);
  zeigeTon();
}
function zeigeTon() {
  const k = $('tonknopf');
  k.classList.toggle('stumm', !ton.an);
  k.setAttribute('aria-pressed', String(!ton.an));
  k.title = ton.an ? 'Ton aus (N)' : 'Ton an (N)';
}
/** Klänge zum neuen Stand: Gebäude, Lieferungen, Gebiet, Vortex, Ende */
function hoere(m: Extract<VonWorker, { t: 'stand' }>) {
  const team = teams[ich], zu = zuschaut();
  if (bautenNeu) {
    bautenNeu = false;
    const jetzt = [...karte.bauten.values()].map((b) => ({ id: b.id, art: b.art, felder: b.felder, meins: !zu && b.p === ich }));
    const k = gehoert && bauKlang(gehoert, jetzt, (f) => m.herr[zoneVon(f)] === team + 1);
    if (k) klaenge.spiele({ name: k });
    gehoert = jetzt;
  }
  const v = karte.vortex[ich], z = v ? zoneVon(feld(v.x + 1, v.y + 1)) : -1;
  const ende = m.sieger < 0 ? null : zu || m.sieger === team ? 'sieg' : 'niederlage';
  // wer zuschaut, hört nur das Ende
  for (const k of horcher.stand(zu ? { geliefert: [0, 0, 0, 0, 0], stufe: 1, forschung: 0, eigene: 0, vortex: null, warnungen: 0, sieger: ende } : {
    geliefert: m.geliefert, stufe: m.stufe, forschung: Object.values(m.forschung).reduce((a, b) => a + b, 0),
    eigene: m.herr.filter((h) => h === team + 1).length,
    vortex: z >= 0 && m.lebt[ich] ? { wert: m.wert[z], meins: m.herr[z] === team + 1 } : null,
    warnungen: m.warnungen.length, sieger: ende,
  })) klaenge.spiele(k);
  klaenge.fabrik(m.tempo && m.sieger < 0 ? m.lagen.filter(([id, lage]) => {
    const b = karte.bauten.get(id);
    return lage === 0 && !!b && b.p === ich && istMaschine(b.art);
  }).length : 0);
}

// ---------- Kamera ----------
function einpassen(ganz: boolean) {
  const { width, height } = karte.app.screen;
  // Start: beide Vorkommen an der Basis samt Namen im Bild
  const oben = 80, unten = 110;
  // im Entwurf näher heran: dort zählt der Aufbau, nicht die Karte
  const z = ganz ? Math.min(width / (W * T), (height - oben - unten) / (H * T)) : entwurf ? Math.min(1.1, width / (26 * T)) : Math.min(1.5, width / (48 * T), height / (43 * T));
  karte.welt.scale.set(z);
  if (ganz) karte.welt.position.set((width - W * T * z) / 2, oben + (height - oben - unten - H * T * z) / 2);
  else {
    // eigene Basis, ein Stück zur Front hin
    const v = karte.vortex[ich];
    const x = v ? v.x + 1.5 - 2 * DX[v.front] : W / 2, y = v ? v.y + 1.5 - 2 * DY[v.front] : H / 2;
    karte.welt.position.set(width / 2 - x * T * z, height / 2 - y * T * z);
  }
}
function zoome(faktor: number, x: number, y: number) {
  const w = karte.welt, z = Math.max(0.18, Math.min(3, w.scale.x * faktor)), f = z / w.scale.x;
  w.position.set(x - (x - w.x) * f, y - (y - w.y) * f);
  w.scale.set(z);
}

// ---------- Eingabe ----------
const bei = (x: number, y: number): BauBild | undefined => (inKarte(x, y) ? karte.belegt.get(feld(x, y)) : undefined);

// gemeinsame Fabrik: welche Felder gesperrt sind, und von wem
let sperre: Uint8Array = new Uint8Array(0);
const geteilt = () => !!MP?.started && (MP.wer.kennungen[ich]?.filter(Boolean).length ?? 0) > 1;
/** 1 + 8 * Fabrik + wer, wie in der Simulation */
const meineSperre = () => 1 + 8 * ich + mpMitglied();
const fremdGesperrt = (f: number) => !!sperre[f] && (sperre[f] - 1) >> 3 === ich && sperre[f] !== meineSperre();
const sperrerName = (f: number) => MP?.wer.namen[ich]?.split(' & ')[(sperre[f] - 1) & 7] ?? 'deinem Partner';
const eigen = (f: number) => werkbank() || (karte.herr[zoneVon(f)] === teams[ich] + 1 && !fremdGesperrt(f));
/** was dort steht; was gerade verschoben wird, zählt nicht */
const stehtAuf = (f: number) => { const b = karte.belegt.get(f); return b && umzug?.ids.has(b.id) ? undefined : b; };
/** eigenes Band: jedes andere Gebäude darf an seine Stelle */
const ersetzbar = (f: number) => { const b = stehtAuf(f); return b?.art === 'band' && b.p === ich; };
// beim Verschieben wird kein fremder Filter umgestellt
const eigenerFilter = (f: number) => { const b = stehtAuf(f); return !umzug && b?.art === 'filter' && b.p === ich; };
const fest = (f: number) => !!stehtAuf(f) && !ersetzbar(f);
/** im Entwurf stellt ein Klick auf einen Extraktor seine Ware um */
const eigeneQuelle = (f: number) => { const b = stehtAuf(f); return entwurf && !umzug && !vorlage && b?.art === 'extraktor' && b.p === ich; };
const verbot = (art: Art, x: number, y: number, d: number, sp = spiegelVon(art)) =>
  bauverbot(art, felder(art, x, y, d, sp), {
    // alles außer dem Band selbst darf ein eigenes Band ersetzen
    belegt: (f) => (art === 'band' || !ersetzbar(f)) && !(art === 'filter' && eigenerFilter(f)) && !(art === 'extraktor' && eigeneQuelle(f)) && !!stehtAuf(f),
    eigen,
    vorkommen: (f) => (entwurf ? 1 : karte.vorkommen[f]),
    loch: (f) => !werkbank() && !!karte.loch[f],
    stufe: werkbank() ? STUFEN.length : stand.stufe,
    ab: AB_STUFE,
    posten: stand.posten - (umzug ? [...umzug.ids].filter((id) => karte.bauten.get(id)?.art === 'posten').length : 0),
    postenMax: POSTEN_MAX[stand.forschung.posten],
  });
const darf = (art: Art, x: number, y: number, d: number, sp = spiegelVon(art)) => verbot(art, x, y, d, sp) === null;
/** der Frontposten wird mit der Maus in seiner Mitte gesetzt */
const anker = (art: Art, x: number, y: number): [number, number] => (art === 'posten' ? [x - 1, y - 1] : [x, y]);
/** vor einem Ausgang dreht sich das neue Gebäude passend, außer man hat hier selbst gedreht; spiegeln tut es nur auf Befehl */
function lageBei(art: Art, x: number, y: number): { dir: number; spiegel: boolean } {
  const spiegel = spiegelVon(art);
  // auf einem Band übernehmen Verteiler und Filter dessen Richtung
  if ((maus && gedrehtAuf === feld(...maus)) || ((art === 'verteiler' || art === 'filter' || art === 'band') && bei(x, y)?.art === 'band')) return { dir, spiegel };
  return { dir: passendeRichtung(art, x, y, dir, (f, d) => karte.liefert(f, d), (d) => darf(art, x, y, d)), spiegel };
}
const passt = (art: Art, x: number, y: number) => { const l = lageBei(art, x, y); return darf(art, x, y, l.dir, l.spiegel); };
function setze(art: Art, x: number, y: number) {
  befehl({ t: 'place', p: ich, art, x, y, ...lageBei(art, x, y), ...(art === 'filter' ? { weiche: weicheWahl } : {}), ...(art === 'extraktor' && entwurf ? { filter: quellWahl } : {}) });
}
/** jeder Bau- und Abrissbefehl geht hier durch, damit Strg+Z ihn kennt */
function befehl(c: Bauen) {
  verlauf.merke(c, bei, karte.bauten);
  sende({ t: 'befehl', c });
}
function nimmZurueck() {
  for (const c of verlauf.zurueck(bei)) sende({ t: 'befehl', c });
  auswahl = new Set();
  zeigeAuswahl();
}
function abriss(x: number, y: number) {
  const b = bei(x, y);
  if (b && b.p === ich && b.art !== 'vortex' && !b.felder.some(fremdGesperrt)) befehl({ t: 'remove', p: ich, x, y });
}
/** alles Eigene, was ein Abriss-Rechteck bis hierhin berührt */
const imRechteck = (bis: [number, number]) =>
  waehleAus([...karte.bauten.values()], raeumen!, bis, ich).filter((b) => !b.felder.some(fremdGesperrt));
/** X: Waren von eigenen Bändern und aus Maschineneingängen nehmen */
function leere(x: number, y: number) {
  const b = bei(x, y);
  if (b && b.p === ich && b.art !== 'vortex' && !b.felder.some(fremdGesperrt)) sende({ t: 'befehl', c: { t: 'leeren', p: ich, x, y } });
}
/** X bei einer Auswahl: ihre Waren wegnehmen, die Gebäude bleiben ausgewählt */
function leereAuswahl() {
  for (const b of gewaehlt()) leere(b.x, b.y);
}
/** Doppelklick auf ein Band: alles wählen, was auf diesen Punkt zuläuft; mit dem X-Werkzeug gleich leeren */
function waehleKette(x: number, y: number, dazu: boolean) {
  const b = bei(x, y);
  if (!b || b.p !== ich || (werkzeug && werkzeug !== 'auswahl' && werkzeug !== 'leeren') || vorlage) return;
  const ids = zulaufKette(b, karte.belegt, karte.bauten).filter((id) => !karte.bauten.get(id)!.felder.some(fremdGesperrt));
  if (!ids.length) return;
  if (werkzeug === 'leeren') {
    for (const id of ids) leere(karte.bauten.get(id)!.x, karte.bauten.get(id)!.y);
    return;
  }
  auswahlWerkzeug();
  auswahl = kombiniere(auswahl, ids, dazu ? 'dazu' : 'neu');
  zeigeAuswahl();
}
function baue(x: number, y: number) {
  if (werkzeug === 'leeren') return leere(x, y);
  if (werkzeug && werkzeug !== 'auswahl' && werkzeug !== 'sperre' && werkzeug !== 'band'
    && passt(werkzeug, ...anker(werkzeug, x, y))) setze(werkzeug, ...anker(werkzeug, x, y));
}
const bandPlan = () => {
  if (!zug || !maus) return { stuecke: [], bruecken: [] };
  let weg = wegUeber(zug.anker, maus, zug.xZuerst ?? true);
  // angehobene Stücke hängen an der Zugrichtung: dort wird nichts umgedreht
  if (!zug.hube.length) weg = richteWeg(weg, bei, quelle);
  return planeZug(weg, zug.hube, weg.length === 1 ? lageBei('band', ...weg[0]).dir : dir, bei);
};
/** was in ein Feld liefert */
function quelle(x: number, y: number): 'ausgang' | 'verteiler' | null {
  let was: 'verteiler' | null = null;
  for (let d = 0; d < 4; d++) {
    if (!karte.liefert(feld(x, y), d)) continue;
    if (bei(x - DX[d], y - DY[d])?.art !== 'verteiler') return 'ausgang';
    was = 'verteiler';
  }
  return was;
}
/** E: das Band ab der Maus anheben. Q: es dort wieder absenken */
function hebe(an: boolean) {
  if (!zug) return toast('Band ziehen und dabei E drücken: es hebt ab. Q setzt es wieder auf.');
  if (!maus || !inKarte(...maus)) return;
  const offen = zug.hube.find((h) => !h.ab);
  if (an) {
    if (!maxLaenge()) return toast('Brücken erst erforschen: Brückenlänge im Vortex.');
    if (!offen) zug.hube.push({ an: [...maus], ab: null });
  } else if (offen && (offen.an[0] !== maus[0] || offen.an[1] !== maus[1])) offen.ab = [...maus];
  else return;
  setzeAnker();
  vorschau();
}
/** Anker an der Maus: der Zug führt ab hier in einem neuen Winkel weiter */
function setzeAnker() {
  if (!zug || !maus || !inKarte(...maus)) return;
  const letzter = zug.anker[zug.anker.length - 1];
  if (letzter.x === maus[0] && letzter.y === maus[1]) return;
  letzter.xZuerst = zug.xZuerst ?? true;
  zug.anker.push({ x: maus[0], y: maus[1], xZuerst: true });
  zug.xZuerst = null;
  vorschau();
}
function nimmAnker(): boolean {
  if (!zug || zug.anker.length < 2) return false;
  zug.anker.pop();
  // Anheben und Absenken hängen an Ankern: mit dem Anker fallen auch sie
  const da = (f: [number, number]) => zug!.anker.some((a) => a.x === f[0] && a.y === f[1]);
  zug.hube = zug.hube.filter((h) => da(h.an));
  for (const h of zug.hube) if (h.ab && !da(h.ab)) h.ab = null;
  zug.xZuerst = zug.anker[zug.anker.length - 1].xZuerst;
  vorschau();
  return true;
}
/** Die geplanten Bänder als Vorschau, schon mit ihren Ecken */
function bandGeister(): Geist[] {
  const plan = bandPlan().stuecke;
  return plan.map((s, i): Geist => {
    const vor = plan[i - 1];
    const zu = vor?.ok ? vor.dir : zulauf(s.dir, (d) => karte.liefert(feld(s.x, s.y), d));
    return { art: 'band', ...s, kurve: kurveVon(s.dir, zu) };
  });
}
const maxLaenge = () => UNTERGRUND_LAENGE[werkbank() ? UNTERGRUND_LAENGE.length - 1 : stand.forschung.tunnel];
const gesperrtUnten = () => {
  const belegt = new Set<number>();
  for (const b of karte.bauten.values()) if (b.art === 'untergrund' && !umzug?.ids.has(b.id)) { belegt.add(b.felder[0]); b.weg.forEach((f) => belegt.add(f)); }
  return belegt;
};
function tunnelWeg(von: [number, number], nach: [number, number]) {
  if (!inKarte(...von) || !inKarte(...nach)) return null;
  const gesperrt = gesperrtUnten(), a = feld(...von), e = feld(...nach);
  if (a === e || karte.loch[a] || karte.loch[e] || fest(e) || gesperrt.has(e) || gesperrt.has(a) || fest(a) || !eigen(a) || !eigen(e)) return null;
  return untergrundWeg((f) => gesperrt.has(f), a, e, maxLaenge());
}

/** Was beim Ablegen der Kopie an dieser Stelle entstünde */
function ablegen(v: Vorlage, mx: number, my: number) {
  const teile = v.teile.map((t) => ({ ...t, x: mx + t.x, y: my + t.y }));
  const tunnel = v.tunnel.map((t) => {
    const von: [number, number] = [mx + t.x0, my + t.y0], nach: [number, number] = [mx + t.x1, my + t.y1];
    return { ...t, x0: von[0], y0: von[1], x1: nach[0], y1: nach[1], ok: !!tunnelWeg(von, nach) };
  });
  // Ecken der kopierten Bänder: was aus der Kopie selbst in sie hineinliefert
  const ausgang = new Set<string>();
  for (const t of teile) for (const f of felder(t.art, t.x, t.y, t.dir, t.spiegel) ?? []) {
    if (t.art !== 'muell') ausgang.add(`${f},${t.dir}`);
    if (t.weiche) for (const d of ausgaenge(t.weiche, t.spiegel)) ausgang.add(`${f},${(t.dir + d) % 4}`);
  }
  for (const t of tunnel) if (inKarte(t.x1, t.y1)) ausgang.add(`${feld(t.x1, t.y1)},${t.dir}`);
  const geister: Geist[] = teile.map((t) => {
    const kurve = t.art === 'band' ? kurveVon(t.dir, zulauf(t.dir, (d) => inKarte(t.x - DX[d], t.y - DY[d]) && ausgang.has(`${feld(t.x - DX[d], t.y - DY[d])},${d}`))) : 0;
    return { ...t, kurve, ok: darf(t.art, t.x, t.y, t.dir, t.spiegel) };
  });
  for (const t of tunnel) geister.push(
    { art: 'untergrund', x: t.x0, y: t.y0, dir: t.einDir, ok: t.ok, einstieg: true },
    { art: 'untergrund', x: t.x1, y: t.y1, dir: t.dir, ok: t.ok, einstieg: false },
  );
  return { teile, tunnel, geister };
}
function fuegeEin(x: number, y: number) {
  const { teile, tunnel, geister } = ablegen(vorlage!, x, y);
  teile.forEach(({ art, x, y, dir, spiegel, filter, weiche }, i) => {
    if (geister[i].ok) befehl({ t: 'place', p: ich, art, x, y, dir, spiegel, filter, weiche });
  });
  for (const { x0, y0, x1, y1, dir, einDir, ok } of tunnel) if (ok) befehl({ t: 'dig', p: ich, x0, y0, x1, y1, dir, einDir });
  const fehlt = geister.filter((g) => !g.ok).length;
  if (fehlt) {
    klaenge.spiele({ name: 'nein' });
    toast(`${fehlt} von ${geister.length} Teilen nicht gesetzt. ${warumNicht(teile, tunnel)}`);
  } else if (MP?.started && !MP.host) toast(`${geister.length} Teile an den Gastgeber geschickt.`);
}
/** der häufigste Grund in Worten */
function warumNicht(teile: Teil[], tunnel: { ok: boolean }[]): string {
  const gruende = teile.flatMap((t) => verbot(t.art, t.x, t.y, t.dir, t.spiegel) ?? []);
  if (tunnel.some((t) => !t.ok)) gruende.push('Eine Brücke geht hier nicht.');
  const zahl = (g: string) => gruende.filter((q) => q === g).length;
  return gruende.sort((a, b) => zahl(b) - zahl(a))[0] ?? '';
}
const gewaehlt = () => [...auswahl].map((id) => karte.bauten.get(id)).filter((b): b is BauBild => !!b);
/** auf Gewähltem gedrückt: ab hier hängt die Auswahl an der Maus */
function greife(x: number, y: number) {
  const wahl = gewaehlt().filter((b) => !b.felder.some(fremdGesperrt)), [mx, my] = mitte(wahl);
  umzug = { ids: new Set(wahl.map((b) => b.id)), vorlage: kopiere(wahl), griff: [mx - x, my - y], von: [x, y], gedreht: false };
}
const umzugMitte = ([x, y]: [number, number]): [number, number] => [x + umzug!.griff[0], y + umzug!.griff[1]];
/** losgelassen: nur verschieben, wenn alles Platz hat */
function setzeAb(ziel: [number, number]) {
  const u = umzug!, wahl = [...u.ids].map((id) => karte.bauten.get(id)).filter((b): b is BauBild => !!b);
  if ((ziel[0] === u.von[0] && ziel[1] === u.von[1] && !u.gedreht) || wahl.length < u.ids.size) return void (umzug = null);
  const [mx, my] = umzugMitte(ziel);
  const lage = ablegen(u.vorlage, mx, my);
  if (!lage.geister.every((g) => g.ok)) {
    // beim Prüfen der Gründe zählt das Verschobene noch als weg
    const grund = warumNicht(lage.teile, lage.tunnel);
    umzug = null;
    klaenge.spiele({ name: 'nein' });
    return toast(`Hier passt nicht alles hin: die Auswahl bleibt, wo sie war. ${grund}`);
  }
  const frei = ohne(bei, u.ids);
  verlauf.beginne();
  for (const c of versetzen(wahl, u.vorlage, mx, my, ich)) {
    verlauf.merke(c, c.t === 'remove' ? bei : frei, karte.bauten);
    sende({ t: 'befehl', c });
  }
  umzug = null;
  auswahl = new Set();
  // ohne Werkzeug stand auch die Infokarte offen; das Gebäude ist jetzt ein neues
  if (!werkzeug) { infoId = 0; zeigeInfo(null); sende({ t: 'info', id: 0 }); }
  zeigeAuswahl();
}
/** R und M beim Ziehen */
function wendeUmzug(wie: (v: Vorlage) => Vorlage, griff: (g: [number, number]) => [number, number]) {
  umzug!.vorlage = wie(umzug!.vorlage);
  umzug!.griff = griff(umzug!.griff);
  umzug!.gedreht = true;
}
function kopiereAuswahl() {
  if (!auswahl.size) return;
  const kopie = kopiere(gewaehlt());
  auswahlWerkzeug();
  vorlage = kopie;
  auswahl = new Set();
  zeigeAuswahl();
}
/** Strg+X: wie kopieren, die Gebäude verschwinden dabei. Strg+Z holt sie zurück */
function schneideAus() {
  const teile = schneidbar(gewaehlt(), karte.bauten, fremdGesperrt);
  if (!teile.length) return;
  const kopie = kopiere(teile);
  verlauf.beginne();
  for (const b of teile) befehl({ t: 'remove', p: ich, x: b.x, y: b.y });
  auswahlWerkzeug();
  vorlage = kopie;
  auswahl = new Set();
  zeigeAuswahl();
}
function loescheAuswahl() {
  verlauf.beginne();
  for (const b of gewaehlt()) befehl({ t: 'remove', p: ich, x: b.x, y: b.y });
  auswahl = new Set();
  zeigeAuswahl();
}
/** Hinweiszeile und Knöpfe passend zu Auswahl und Kopie */
function zeigeAuswahl() {
  zeigeAktionen();
  if (!$('blaupausen').hidden) zeigeBlaupausen();
  if (werkzeug === 'auswahl' || (!werkzeug && auswahl.size))
    grundhinweis = vorlage ? 'Klicken setzt die Kopie ab, R dreht, M spiegelt, Esc beendet.'
      : auswahl.size ? `${auswahl.size} Gebäude ausgewählt: ziehen verschiebt, C kopiert, Strg+X schneidet aus, X nimmt die Waren weg, Entf löscht, Umschalt links/rechts nimmt dazu oder heraus, Rechtsklick wählt ab.`
      : ERKLAERUNG_AUSWAHL;
  vorschau();
}
/** selbst drehen oder spiegeln setzt bei dem an, was die Vorschau zeigt */
function uebernimm(art: Art) {
  if (!maus) return;
  dir = lageBei(art, ...anker(art, ...maus)).dir;
}
function drehen(um = 1) {
  klaenge.spiele({ name: 'drehen' });
  if (umzug) for (let i = 0; i < um; i++) wendeUmzug(drehe, ([x, y]) => [0 - y, x]);
  else if (vorlage) for (let i = 0; i < um; i++) vorlage = drehe(vorlage);
  else {
    if (maus && werkzeug && werkzeug !== 'leeren' && werkzeug !== 'auswahl' && werkzeug !== 'sperre') {
      uebernimm(werkzeug);
      gedrehtAuf = feld(...maus);
    }
    dir = (dir + um) % 4;
  }
  zeigeRichtung();
  vorschau();
}
function spiegeln() {
  klaenge.spiele({ name: 'drehen' });
  if (umzug) wendeUmzug(spiegle, ([x, y]) => [0 - x, y]);
  else if (vorlage) vorlage = spiegle(vorlage);
  else {
    if (maus && werkzeug && werkzeug !== 'leeren' && werkzeug !== 'auswahl' && werkzeug !== 'sperre') {
      uebernimm(werkzeug);
      gedrehtAuf = feld(...maus);
    }
    if (werkzeug === 'rotor') rotorSpiegel = !rotorSpiegel;
    else if (werkzeug === 'filter') {
      weicheSpiegel = !weicheSpiegel;
      weicheWahl = spiegleWeiche(weicheWahl);
      baueFilterwahl();
    } else spiegel = !spiegel;
    zeigeAktionen();
    if (!infoId) zeigeInfo(null); // die Seiten der Eingänge tauschen mit
  }
  vorschau();
}

/** Knöpfe über der Bauleiste: nur, was zum gewählten Werkzeug passt */
function zeigeAktionen() {
  const baut = !!werkzeug && werkzeug !== 'leeren' && werkzeug !== 'auswahl' && werkzeug !== 'sperre';
  $('drehen').hidden = $('spiegeln').hidden = !baut && !vorlage;
  $('spiegeln').classList.toggle('an', baut && !vorlage && spiegelVon(werkzeug as Art));
  $('merken').hidden = !auswahl.size;
  $('kopieren').hidden = $('loeschen').hidden = $('leeren').hidden = !auswahl.size;
  $('aktionen').hidden = !baut && !vorlage && !auswahl.size;
  if (!$('blaupausen').hidden) zeigeBlaupausen();
}

/** Ohne Werkzeug: der nächste Schritt, solange noch nichts liefert, danach die Bedienung */
function ruhehinweis() {
  if (zuschaut()) return 'Du schaust zu. Ziehen verschiebt die Karte, Mausrad zoomt.';
  const habe = new Set([...karte.bauten.values()].filter((b) => b.p === ich).map((b) => b.art));
  if (entwurf) return 'Entwurf: baue hier ohne Grenzen. Die Zahlen über den Gebäuden sind Stück je Minute (gemessen/möglich). Esc führt zurück.';
  if (!habe.has('extraktor')) return 'Erster Schritt: Extraktor wählen (Taste 1) und auf ein Vorkommen setzen.';
  if (!habe.has('band')) return 'Führe ein Band (Taste 2) vom Extraktor zu einem grünen Eingang des Vortex. Wie jede Stufe entsteht, zeigt ein Klick auf die Zielform oben links.';
  return 'Klick markiert ein Gebäude, Ziehen verschiebt die Karte, Mausrad zoomt. Rechte Taste reißt ab, Umschalt + Ziehen wählt mehrere.';
}

function vorschau() {
  const b = maus ? bei(...maus) : undefined;
  const v = maus && inKarte(...maus) ? karte.vorkommen[feld(...maus)] : 0;
  let nein: string | null = null;
  if (maus && werkzeug && werkzeug !== 'leeren' && werkzeug !== 'auswahl' && werkzeug !== 'sperre' && !zug) {
    const a = anker(werkzeug, ...maus), l = lageBei(werkzeug, ...a);
    nein = verbot(werkzeug, ...a, l.dir, l.spiegel);
  }
  const zu = maus && inKarte(...maus) && fremdGesperrt(feld(...maus)) ? `Von ${sperrerName(feld(...maus))} gesperrt. ` : '';
  $('hinweis').textContent = zu + (v ? `Vorkommen: ${vorkommenName(v)}. ` : maus && inKarte(...maus) && karte.turmBei(feld(...maus)) ? TURM_HINWEIS : maus && inKarte(...maus) && karte.punktBei(feld(...maus)) ? PUNKT_HINWEIS : maus && inKarte(...maus) && karte.loch[feld(...maus)] ? 'Loch: nur eine ausgebaute Brücke kommt darüber. ' : '') + (nein && !b && !zu ? nein : werkzeug || auswahl.size ? grundhinweis : ruhehinweis());
  karte.hebeHervor(b?.art === 'untergrund' ? b.id : 0);
  if (!maus) return karte.vorschau([], [], null, null, gewaehlt().flatMap((b) => b.felder));
  const [x, y] = maus;
  if (raeumen) return karte.vorschau([], [], { felder: imRechteck(maus).flatMap((b) => b.felder) }, null, [], [...raeumen, x, y]);
  if (werkzeug === 'leeren') return karte.vorschau([], [], null, null, b && b.p === ich && b.art !== 'vortex' ? b.felder : []);
  if (werkzeug === 'sperre') return karte.vorschau([], [], null, null, [], rahmen && [...rahmen, x, y]);
  if (!werkzeug && !auswahl.size && !umzug) return karte.vorschau([], [], null, b?.art === 'posten' ? [b.x + 1, b.y + 1, stand.stufe] : null);
  if (!werkzeug || werkzeug === 'auswahl') {
    if (umzug) {
      const alt = [...umzug.ids].flatMap((id) => karte.bauten.get(id)?.felder ?? []);
      return karte.vorschau(ablegen(umzug.vorlage, ...umzugMitte(maus)).geister, [], null, null, alt);
    }
    if (vorlage) return karte.vorschau(ablegen(vorlage, x, y).geister);
    const ids = rahmen ? kombiniere(auswahl, waehleAus([...karte.bauten.values()], rahmen, maus, ich).map((b) => b.id), wahlart) : auswahl;
    const markiert = [...ids].flatMap((id) => karte.bauten.get(id)?.felder ?? []);
    return karte.vorschau([], [], null, null, markiert, rahmen && [...rahmen, x, y]);
  }
  if (werkzeug === 'band' && zug) {
    const geister = bandGeister(), unten: number[] = [];
    for (const b of bandPlan().bruecken) {
      const wege = tunnelWeg([b.x0, b.y0], [b.x1, b.y1]);
      geister.push({ art: 'untergrund', x: b.x0, y: b.y0, dir: b.einDir, ok: !!wege, einstieg: true }, { art: 'untergrund', x: b.x1, y: b.y1, dir: b.dir, ok: !!wege, einstieg: false });
      unten.push(...(wege ?? []));
      $('hinweis').textContent = wege ? `Angehoben über ${felderWort(wege.length)} (höchstens ${maxLaenge()}). Q senkt ab.`
        : `Hier geht keine Brücke: höchstens ${felderWort(maxLaenge())} dazwischen (mehr im Vortex erforschen).`;
    }
    return karte.vorschau(geister, [...zug.anker.slice(1).map((a) => feld(a.x, a.y)), ...unten]);
  }
  const [ax, ay] = anker(werkzeug, x, y);
  const l = lageBei(werkzeug, ax, ay);
  const d = (werkzeug === 'verteiler' || werkzeug === 'filter') && b?.art === 'band' ? b.dir : l.dir;
  karte.vorschau([{ art: werkzeug, x: ax, y: ay, dir: d, spiegel: l.spiegel, ok: darf(werkzeug, ax, ay, l.dir, l.spiegel) }], [], null, werkzeug === 'posten' ? [x, y, stand.stufe] : null);
}

function waehle(w: Werkzeug) {
  if (w) klaenge.spiele({ name: 'klick' });
  werkzeug = w === werkzeug ? null : w;
  zug = rahmen = raeumen = vorlage = umzug = null;
  gedrehtAuf = -1;
  auswahl = new Set();
  zeigeAktionen();
  $('filterwahl').hidden = werkzeug !== 'filter' && !(entwurf && werkzeug === 'extraktor');
  if (!$('filterwahl').hidden) baueFilterwahl();
  for (const k of $('werkzeuge').querySelectorAll<HTMLElement>('button[data-w]')) k.classList.toggle('an', k.dataset.w === werkzeug);
  grundhinweis = werkzeug === 'auswahl' ? ERKLAERUNG_AUSWAHL : werkzeug === 'leeren' ? 'Klicken oder ziehen nimmt Waren weg: vom Band und aus den Eingängen von Maschinen.'
    : werkzeug === 'sperre' ? 'Rechteck ziehen sperrt den Bereich für deinen Partner. In der eigenen Sperre beginnen hebt sie wieder auf.'
    : ''; // was ein Gebäude tut, steht in der Infokarte
  if (werkzeug) { infoId = 0; sende({ t: 'info', id: 0 }); }
  zeigeInfo(null);
  vorschau();
}

/** zum Auswahl-Werkzeug wechseln und dabei behalten, was schon markiert ist */
function auswahlWerkzeug() {
  if (werkzeug === 'auswahl') return;
  const bisher = auswahl;
  waehle('auswahl');
  auswahl = bisher;
  zeigeAuswahl();
}

/** Klick ohne Werkzeug: das eigene Gebäude dort markieren, daneben wählt er ab */
function markiere(x: number, y: number) {
  auswahl = new Set(zuschaut() ? [] : waehleAus([...karte.bauten.values()], [x, y], [x, y], ich).filter((b) => !b.felder.some(fremdGesperrt)).map((b) => b.id));
  zeigeAuswahl();
}

function feldVon(e: PointerEvent): [number, number] {
  const r = karte.app.canvas.getBoundingClientRect(), w = karte.welt;
  return [Math.floor((e.clientX - r.left - w.x) / w.scale.x / T), Math.floor((e.clientY - r.top - w.y) / w.scale.y / T)];
}

function zeiger() {
  const c = karte.app.canvas;
  c.addEventListener('contextmenu', (e) => e.preventDefault());
  c.addEventListener('pointerdown', (e: PointerEvent) => {
    c.setPointerCapture(e.pointerId);
    verlauf.beginne();
    maus = feldVon(e);
    const [x, y] = maus;
    if (e.button === 2) {
      if (zug) zug = null;
      else if (umzug) umzug = null;
      else if (e.shiftKey && auswahl.size) rahmen = [x, y], wahlart = 'weg';
      // ist etwas gewählt (Kopie, Gebäude oder Werkzeug), wählt rechts nur ab
      else if (vorlage || auswahl.size) { vorlage = rahmen = null; auswahl = new Set(); zeigeAuswahl(); }
      else if (werkzeug && !e.shiftKey) waehle(null);
      else if (e.shiftKey) raeumen = [x, y];
      else abreissen = true, abriss(x, y);
    } else if (e.button === 0 && werkzeug === 'sperre') {
      rahmen = [x, y];
    } else if (e.button === 0 && (werkzeug === 'auswahl' || e.shiftKey)) {
      auswahlWerkzeug();
      if (vorlage) fuegeEin(x, y);
      else if (!e.shiftKey && auswahl.has(bei(x, y)?.id ?? -1)) greife(x, y);
      else rahmen = [x, y], wahlart = e.shiftKey ? 'dazu' : 'neu';
    } else if (e.button === 0 && !werkzeug && auswahl.has(bei(x, y)?.id ?? -1)) {
      greife(x, y);
    } else if (e.button === 1 || !werkzeug) {
      if (e.button === 0) druck = { x: e.clientX, y: e.clientY };
      schieben = { x: e.clientX, y: e.clientY };
      infoId = bei(x, y)?.id ?? 0;
      sende({ t: 'info', id: infoId });
      if (!infoId) zeigeInfo(null);
      const ziel = bei(x, y);
      if (e.button === 0 && ziel?.art === 'vortex' && ziel.p === ich) $('forschung').hidden = false;
    } else if (werkzeug === 'band') zug = { anker: [{ x, y, xZuerst: true }], xZuerst: null, hube: [] };
    else {
      if (werkzeug !== 'leeren' && werkzeug !== 'sperre' && werkzeug !== 'auswahl' && !passt(werkzeug, ...anker(werkzeug, x, y))) klaenge.spiele({ name: 'nein' });
      bauen = true, baue(x, y);
    }
    vorschau();
  });
  c.addEventListener('pointermove', (e) => {
    // rechte Taste während des Bandzugs: letzten Anker zurücknehmen, ohne Anker den Zug abbrechen
    if (zug && e.button === 2 && e.buttons & 2) {
      if (!nimmAnker()) zug = null;
      vorschau();
    }
    if (schieben) {
      karte.welt.x += e.clientX - schieben.x;
      karte.welt.y += e.clientY - schieben.y;
      schieben = { x: e.clientX, y: e.clientY };
      return;
    }
    const neu = feldVon(e), vorher = maus;
    if (maus && neu[0] === maus[0] && neu[1] === maus[1]) return;
    maus = neu;
    gedrehtAuf = -1;
    // die erste Bewegung des Zugs legt fest, welches gerade Stück zuerst kommt
    if (zug && zug.xZuerst === null) {
      const a = zug.anker[zug.anker.length - 1];
      zug.xZuerst = Math.abs(maus[0] - a.x) >= Math.abs(maus[1] - a.y);
    }
    if (abreissen) for (const f of strecke(vorher ?? neu, neu)) abriss(...f);
    if (bauen) for (const f of strecke(vorher ?? neu, neu)) baue(...f);
    vorschau();
  });
  const ende = (e: PointerEvent) => {
    if (umzug && e.button === 0) setzeAb(feldVon(e));
    if (zug) {
      maus = feldVon(e);
      const { stuecke, bruecken } = bandPlan();
      if (stuecke.length && !stuecke.some((s) => s.ok)) klaenge.spiele({ name: 'nein' });
      for (const s of stuecke) if (s.ok) befehl({ t: 'place', p: ich, art: 'band', x: s.x, y: s.y, dir: s.dir });
      for (const b of bruecken)
        if (tunnelWeg([b.x0, b.y0], [b.x1, b.y1])) befehl({ t: 'dig', p: ich, ...b });
        else toast('Eine Brücke ging hier nicht und fehlt: zu weit, belegt oder nicht dein Gebiet.');
      zug = null;
    }
    if (rahmen && werkzeug === 'sperre') {
      const [x0, y0] = rahmen, [x1, y1] = feldVon(e);
      // wer in der eigenen Sperre beginnt, hebt sie auf
      const an = !(inKarte(x0, y0) && sperre[feld(x0, y0)] === meineSperre());
      sende({ t: 'befehl', c: { t: 'sperre', p: ich, x0, y0, x1, y1, an } });
      rahmen = null;
    }
    if (rahmen) {
      auswahl = kombiniere(auswahl, waehleAus([...karte.bauten.values()], rahmen, feldVon(e), ich).map((b) => b.id), wahlart);
      rahmen = null;
      zeigeAuswahl();
    }
    if (raeumen) {
      for (const b of imRechteck(feldVon(e))) befehl({ t: 'remove', p: ich, x: b.x, y: b.y });
      raeumen = null;
    }
    if (druck && e.button === 0) {
      // wer die Karte zieht, behält seine Markierung
      if (Math.hypot(e.clientX - druck.x, e.clientY - druck.y) < 5) markiere(...feldVon(e));
      druck = null;
    }
    abreissen = bauen = false;
    schieben = null;
    vorschau();
  };
  c.addEventListener('pointerup', ende);
  c.addEventListener('pointercancel', () => { zug = rahmen = raeumen = umzug = null; abreissen = bauen = false; schieben = druck = null; });
  c.addEventListener('dblclick', (e) => {
    const r = c.getBoundingClientRect(), w = karte.welt;
    waehleKette(Math.floor((e.clientX - r.left - w.x) / w.scale.x / T), Math.floor((e.clientY - r.top - w.y) / w.scale.y / T), e.shiftKey);
  });
  c.addEventListener('pointerleave', () => { if (!zug && !rahmen && !raeumen && !umzug) { maus = null; vorschau(); } });
  c.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = c.getBoundingClientRect();
    zoome(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
}

function setzeTempo(v: number) {
  tempo = v;
  if (MP?.started) sende({ t: 'tempo', v });
  else meldeTempo();
  zeigeTempo(v);
}
/** Allein steht das Spiel, solange Menü oder Online-Fenster offen sind; die Wahl des Tempos bleibt dabei erhalten */
function meldeTempo() {
  if (MP?.started) return; // online bestimmt nur die Tempowahl, offene Fenster halten nichts an
  const verdeckt = menue.offen() || !$('online').hidden || !$('raten').hidden;
  if (verdeckt || !tempo) klaenge.fabrik(0);
  sende({ t: 'tempo', v: verdeckt ? 0 : tempo });
}
function zeigeTempo(v: number) {
  for (const k of document.querySelectorAll<HTMLElement>('[data-tempo]')) k.classList.toggle('an', +k.dataset.tempo! === v);
}

function taste(e: KeyboardEvent) {
  const k = e.key.toLowerCase();
  if (menue.offen()) { if (k === 'escape') menue.zurueck(); return; }
  if (!$('raten').hidden) { if (k === 'escape') schliesseRaten(); return; }
  if (e.target instanceof HTMLInputElement) return; // Raumcode tippen ist kein Befehl
  if (!$('online').hidden || !$('ende').hidden) return;
  // wer zuschaut, baut nicht
  if (zuschaut() && !['t', 'f', 'n', 'p', ' ', 'escape', 'w', 'a', 's', 'd'].includes(k) && !k.startsWith('arrow')) return;
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && k === 'z') { e.preventDefault(); if (!zug) nimmZurueck(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'c' && auswahl.size) { e.preventDefault(); return kopiereAuswahl(); }
  if ((e.ctrlKey || e.metaKey) && k === 'x' && auswahl.size) { e.preventDefault(); if (!zug && !umzug) schneideAus(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (zug && k === 'c') return setzeAnker();
  if (werkzeug === 'band' && (k === 'e' || k === 'q')) return hebe(k === 'e');
  if (zug && k === 'backspace') { e.preventDefault(); nimmAnker(); return; }
  if (auswahl.size && k === 'c') return kopiereAuswahl();
  if (auswahl.size && (k === 'delete' || k === 'backspace')) { e.preventDefault(); return loescheAuswahl(); }
  if (auswahl.size && k === 'x') return leereAuswahl();
  if (k === 'b') return void oeffneBlaupausen(!$('blaupausen').hidden);
  const w = WERKZEUGE.find(([, t]) => t.toLowerCase() === k);
  if (w) { if (w[0] !== 'sperre' || geteilt()) waehle(w[0]); }
  else if (k === 't') $('forschung').hidden = !$('forschung').hidden;
  else if (k === 'r') drehen(e.shiftKey ? 3 : 1);
  else if (k === 'm') spiegeln();
  else if (k === 'escape') abbrechen();
  else if (k === 'f') einpassen(true);
  else if (k === 'n') waehleTon({ an: !ton.an });
  else if (k === 'p' || k === ' ') { e.preventDefault(); setzeTempo(tempo ? 0 : 1); }
  else {
    const s: Record<string, number> = { a: 0, arrowleft: 0, d: 2, arrowright: 2, w: 1, arrowup: 1, s: 3, arrowdown: 3 };
    if (k in s) { karte.welt.x += DX[s[k]] * 90; karte.welt.y += DY[s[k]] * 90; }
  }
}

/** Esc: erst alles Offene abwählen, ist nichts offen, ins Menü */
function abbrechen() {
  const offen = werkzeug || zug || vorlage || auswahl.size || infoId || !$('forschung').hidden || !$('rezeptkarte').hidden;
  if (!$('blaupausen').hidden) return oeffneBlaupausen(true);
  if (!offen) return entwurf ? elternFenster().schliesseEntwurf() : oeffneMenue();
  $('forschung').hidden = true;
  zeigeRezept(-1);
  if (zug) zug = null;
  else if (umzug) umzug = null;
  else if (vorlage || auswahl.size) { vorlage = null; auswahl = new Set(); zeigeAuswahl(); }
  else waehle(null);
  infoId = 0;
  zeigeInfo(null);
  sende({ t: 'info', id: 0 });
  vorschau();
}

// ---------- Anzeigen ----------
const bild = (ware: number, g = 20) => (ware ? warenBild(ware, g) : '<i class="leer"></i>');
const zeigeRichtung = () => ($('richtung').textContent = ['→', '↓', '←', '↑'][dir]);

let infoText = '';
function zeigeInfo(i: InfoBild | null) {
  info = i;
  const el = $('info');
  const zeile = (name: string, wert: string) => `<div class="kv"><span>${name}</span><b>${wert}</b></div>`;
  // Raten groß und direkt unter dem Namen: was je Minute hineingeht, was herauskommt
  const ratenBlock = (art: Art, gespiegelt: boolean) => {
    const { ein, aus, hinweis } = raten(art, stand.forschung, gespiegelt, werte);
    const spalte = (klasse: string, titel: string, liste: Rate[]) =>
      liste.length ? `<div class="${klasse}"><span>${titel} je Minute</span>${liste.map(([name, wert]) => `<p><b>${wert}</b> ${name}</p>`).join('')}</div>` : '';
    const block = spalte('r-ein', 'Input', ein) + spalte('r-aus', 'Output', aus);
    return (block && `<div class="raten">${block}</div>`) + hinweis.map(([name, wert]) => zeile(name, wert)).join('');
  };
  // ohne angeklicktes Gebäude beschreibt die Karte das, was gerade gebaut wird
  const bau = !info && werkzeug && werkzeug in NAMEN ? (werkzeug as Art) : null;
  el.hidden = !info && !bau;
  if (!info) {
    const neu = bau ? `<h3>${NAMEN[bau]}</h3>${ratenBlock(bau, spiegelVon(bau))}<p>${erklaerung(bau, werte)}</p>` : '';
    if (neu !== infoText) el.innerHTML = infoText = neu;
    return;
  }
  const l = lageText(info, stufenFormen(satz).map(parse), werte);
  const ware = (w: number) => `${bild(w, 22)} <code>${w ? warenName(w) : '–'}</code>`;
  // die eigene Forschung sagt nichts über fremde Gebäude
  const eigene = karte.bauten.get(info.id)?.p === ich ? ratenBlock(info.art, info.spiegel) : '';
  let teile = `<h3>${NAMEN[info.art]}</h3>${eigene}<p>${erklaerung(info.art, werte)}</p>`;
  if (info.spiegel) teile += `<p>${info.art === 'rotor' ? 'Gespiegelt: dreht gegen den Uhrzeigersinn.' : 'Gespiegelt: links und rechts sind vertauscht.'}</p>`;
  info.weiche?.forEach((liste, a) => {
    const rest = AUSGANG_DREH[a] === (info!.spiegel ? 3 : 1);
    if (!liste.length && !rest) return;
    const was = liste.map((w) => (w === ZIELFORMEN ? 'Zielformen' : bild(w, 22)));
    teile += zeile(AUSGANG_NAMEN[a], [...was, ...(rest ? ['alles Übrige'] : [])].join(' '));
  });
  if (istMaschine(info.art)) {
    for (let k = 0; k < eingaenge(info.art); k++) teile += zeile(eingaenge(info.art) > 1 ? `Wartet ${!!k !== info!.spiegel ? 'rechts' : 'links'}` : 'Wartet am Eingang', ware(info.ein[k]));
    info.arbeit.forEach((w) => (teile += zeile('In Arbeit', ware(w))));
    info.aus.forEach((w, k) => w && (teile += zeile(info!.art === 'zerschneider' ? `Fertig ${!!k !== info!.spiegel ? 'rechts' : 'links'}` : 'Fertig', ware(w))));
    if (info.art === 'extraktor') teile += zeile('Vorkommen', ware(info.vorkommen));
    teile += `<div class="balken"><i style="width:${Math.round(info.anteil * 100)}%"></i></div>`;
    teile += zeile('Auslastung (30 s)', `${info.auslastung} %`);
  } else if (info.ware) teile += zeile('Auf dem Feld', ware(info.ware));
  if (info.art === 'untergrund') teile += zeile('Auf der Brücke', `${info.unterwegs} Stück`);
  teile += `<p class="${l.warnung ? 'warn' : ''}">${l.text}</p>`;
  if (teile !== infoText) el.innerHTML = infoText = teile;
}

function zeigeForschung() {
  const t = JSON.stringify(stand);
  if (t === forschText) return;
  forschText = t;
  $('guthaben').textContent = String(Math.floor(stand.punkte));
  for (const { was, wirkung } of FORSCHUNGEN) {
    const n = stand.forschung[was], kosten = FORSCHUNG[was][n];
    $(`w-${was}`).textContent = wirkung(n);
    $(`s-${was}`).innerHTML = FORSCHUNG[was].map((_, i) => `<i class="${i < n ? 'voll' : ''}"></i>`).join('');
    const k = $(`k-${was}`) as HTMLButtonElement;
    k.textContent = kosten === undefined ? 'fertig' : `${kosten} Punkte`;
    k.disabled = kosten === undefined || stand.punkte < kosten;
  }
  // Marke am Knopf, sobald etwas bezahlbar ist
  $('forschknopf').classList.toggle('bezahlbar', FORSCHUNGEN.some(({ was }) => stand.punkte >= (FORSCHUNG[was][stand.forschung[was]] ?? Infinity)));
  for (const k of $('werkzeuge').querySelectorAll<HTMLElement>('button[data-w]')) {
    const art = k.dataset.w as Art;
    k.classList.toggle('gesperrt', !werkbank() && ((AB_STUFE[art] ?? 1) > stand.stufe));
    if (art === 'posten') k.querySelector('span')!.textContent = `Posten ${stand.posten}/${POSTEN_MAX[stand.forschung.posten]}`;
  }
  if (!infoId) zeigeInfo(null); // neue Forschung ändert die Raten
  $('ziele').querySelectorAll('button').forEach((k, i) => k.classList.toggle('gesperrt', i >= stand.stufe));
}

// ---------- Missionen ----------
const uhr = (ticks: number) => { const s = Math.ceil(ticks / 20); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
let missionText = '';
let laufend = -1; // Nummer der angezeigten Mission
let sieger: number[] = []; // zuletzt gesehene Gewinner
/** Tafel links unter den Zielformen: laufende Mission und wer gerade schneller ist */
function zeigeMission(m: Extract<VonWorker, { t: 'stand' }>) {
  const el = $('mission');
  el.hidden = !missionen;
  if (el.hidden) return;
  const liste = teamListe(), farbe = (t: number) => karte.farben.team[t].farbe;
  const a = m.auftrag;
  const boost = liste.filter((t) => m.boost[t] > 0).map((t) => ({ t, rest: uhr(m.boost[t]) }));
  const bild = a?.ware ?? 0;
  // die Namen kommen von den Mitspielern: nur als Text einsetzen
  const zeilen = [
    ...(a ? liste.map((t) => ({ t, text: (n: string) => `${n}: ${a.stand[t]} / ${MISSION.stueck}`, klasse: '' })) : []),
    ...boost.map(({ t, rest }) => ({ t, text: (n: string) => `${n}: +${MISSION.boost} % ${rest}`, klasse: 'boost' })),
  ];
  const html = `<div>${a ? `<b>Mission ${a.nr + 1} · ${uhr(a.rest)}</b>` : ''}<div class="stand">${zeilen.map((z) => `<span class="${z.klasse}" style="color:${farbe(z.t)}"></span>`).join('')}</div></div>`;
  const texte = zeilen.map((z) => z.text(teamName(z.t)));
  el.hidden = !a && !boost.length; // zwischen zwei Missionen steht hier nichts (Henning: kein Countdown)
  // der Knopf bleibt stehen: würde er mit der Uhr neu gebaut, ginge ein Klick dabei verloren
  if (!el.firstElementChild) el.innerHTML = '<button title="Mission: Explosionszeichnung zeigen"></button><div></div>';
  const knopf = el.firstElementChild as HTMLElement;
  knopf.hidden = !bild;
  if (knopf.dataset.ware !== String(bild)) {
    knopf.dataset.ware = String(bild);
    knopf.innerHTML = bild ? warenBild(bild, 34) : '';
  }
  if (html + texte !== missionText) {
    missionText = html + texte;
    knopf.nextElementSibling!.outerHTML = html;
    el.querySelectorAll('.stand span').forEach((s, i) => (s.textContent = texte[i]));
  }
  if (a && a.nr !== laufend) {
    if (laufend >= -1 && m.tick > 1) toast(`Mission ${a.nr + 1} läuft: Wer zuerst fertig ist, bekommt ${MISSION.dauer / 20} Sekunden lang +${MISSION.boost} % auf alles.`);
    laufend = a.nr;
    missionsWare = a.ware;
    baueFilterwahl(); // die Missionsform lässt sich filtern
  }
  if (!a && missionenAngeboten) baueFilterwahl(); // vorbei: sie verschwindet wieder aus dem Menü
  // eine offene Karte folgt der Mission: neue Nummer neu zeichnen, ohne Mission schließen
  const karteMission = !$('rezeptkarte').hidden && $('rezeptkarte').dataset.stufe === 'mission';
  if (karteMission && !a) zeigeRezept(-1);
  else if (karteMission && $('rezeptkarte').querySelector('header b')!.textContent !== `Mission ${a!.nr + 1}`) {
    $('rezeptkarte').hidden = true;
    zeigeRezept('mission');
  }
  m.gewonnen.forEach((t, i) => {
    if (t >= 0 && sieger[i] === -1) toast(`${teamName(t)}: Mission ${i + 1} geschafft, +${MISSION.boost} % auf alles.`);
  });
  sieger = m.gewonnen;
}

/** Explosionszeichnung mit den Teilen je Schicht daneben in Worten */
const zeichnung = (ware: number) => `<div class="zeichnung">${explosionsBild(ware, 140)}<ol class="teileliste">${teileListe(ware).map((t) => `<li>${t.replaceAll(', ', '<br>')}</li>`).join('')}</ol></div>`;
const kartenKopf = (titel: string) => `<header><b>${titel}</b><button data-zu aria-label="Schließen">✕</button></header>`;

/** Karte zur angeklickten Zielform (mit Bauschritten) oder zur laufenden Mission (nur die Zeichnung), -1 schließt */
function zeigeRezept(i: number | 'mission') {
  const el = $('rezeptkarte'), wahl = String(i), zu = i === -1 || (!el.hidden && el.dataset.stufe === wahl);
  el.hidden = zu;
  el.dataset.stufe = wahl;
  if (!zu) $('forschung').hidden = true; // sonst läge die Karte verdeckt darunter
  $('ziele').querySelectorAll('button').forEach((k, n) => k.classList.toggle('offen', !zu && n === i));
  if (zu) return;
  el.scrollTop = 0;
  if (i === 'mission') {
    el.innerHTML = `${kartenKopf(`Mission ${laufend + 1}`)}${zeichnung(missionsWare)}`;
    return;
  }
  const gesperrt = i >= stand.stufe ? ' (noch nicht erforscht)' : '';
  el.innerHTML = `${kartenKopf(`Stufe ${i + 1}${gesperrt}`)}${zeichnung(parse(stufenFormen(satz)[i]))}<p>${rezepte(satz)[i]}</p><small>Im Vortex: ${STUFEN[i].wert === 1 ? '1 Punkt' : `${STUFEN[i].wert} Punkte`} je Stück</small>`;
}
const rezeptListe = () => {
  const schritte = rezepte(satz);
  return stufenFormen(satz).map((f, i) => `<li>${warenBild(parse(f), 30)}<span>${schritte[i]}</span></li>`).join('');
};

/** Bei Zeitlimit läuft die Uhr rückwärts; beim Gebietsziel steht die Schwelle beider Seiten auf der Leiste */
function zeigeUhr(sekunden: number, { art, wert }: Sieg) {
  const uhr = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('zeit').textContent = art === 'zeit' ? `noch ${uhr(Math.max(0, wert * 60 - sekunden))}`
    : art === 'gebiet' ? `Ziel ${wert} % der Karte, gespielt ${uhr(sekunden)}` : uhr(sekunden);
  for (const [p, stelle] of [wert, 100 - wert].entries()) {
    const marke = $(`marke${p}`);
    marke.hidden = art !== 'gebiet' || new Set(teams).size > 2;
    marke.style.left = `${stelle}%`;
    marke.title = `Sieg ab ${wert} %`;
  }
}

/** Capture: Stand der Siegpunkte je Team neben der Uhr */
let punktZahlPartie = 0, anzahlTuerme = 0;
function zeigePunkte(staetten: [number, number, number][], wert: number) {
  const stand = teamListe().map((t) => {
    const el = document.createElement('b');
    el.style.color = karte.farben.team[t].farbe;
    el.textContent = String(staetten.slice(anzahlTuerme).filter(([herr]) => herr === t + 1).length);
    return el;
  });
  $('zeit').prepend('Siegpunkte ', ...stand.flatMap((el, i) => (i ? [' : ', el] : [el])), ` (Sieg ab ${wert} von ${punktZahlPartie}) · `);
}

function zeigeZiele(punkte: number, geliefert: number[]) {
  const t = `${punkte}|${geliefert}`;
  if (t === zielText) return;
  zielText = t;
  $('punkte').textContent = String(punkte);
  geliefert.forEach((n, i) => ($(`anzahl${i}`).textContent = String(n)));
}

/** Zielleiste und Rezepte der laufenden Partie: jede Partie hat eigene Formen */
function baueZiele(neu: Satz) {
  satz = neu;
  const formen = stufenFormen(satz);
  $('ziele').innerHTML = formen.map((f, i) => `<button data-stufe="${i}" title="Stufe ${i + 1}: so entsteht sie">${warenBild(parse(f), 34)}<span id="anzahl${i}">0</span></button>`).join('');
  for (const k of $('ziele').querySelectorAll<HTMLElement>('button'))
    k.addEventListener('click', () => zeigeRezept(+k.dataset.stufe!));
  zeigeRezept(-1);
  weicheWahl = STANDARD_WEICHE;
  weicheSpiegel = false;
  weicheAusgang = 0;
  baueFilterwahl();
  zielText = forschText = ''; // Zähler und gesperrte Stufen neu eintragen
  zeigeAb();
}

/** an den Knöpfen steht, ab welcher Stufe es das Gebäude in dieser Partie gibt */
function zeigeAb() {
  const ab = AB_STUFE;
  for (const k of $('werkzeuge').querySelectorAll<HTMLElement>('button')) {
    const n = ab[k.dataset.w as Art] ?? 1;
    if (n > 1) k.dataset.ab = `Stufe ${n}`;
    else delete k.dataset.ab;
  }
}

const AUSGANG_NAMEN = ['Geradeaus', 'Rechts', 'Links'];
const AUSGANG_PFEIL = ['↑', '→', '←'];
let missionenAngeboten = false; // steht gerade eine Missionsform im Menü?
/** die Formen, die auf der Karte liegen; im Entwurf die der Partie */
const kartenFormen = () => [...new Set(entwurf ? elternFenster().entwurfLage.formen : karte.vorkommen.filter(istForm))];

/**
 * Menü des Filters: erst den Ausgang wählen, dann anklicken, was dort herauskommen soll. Angeboten werden die fünf
 * Stufen, die laufende Mission und die Vorkommen. Beim Extraktor im Entwurf dasselbe Feld für seine Ware.
 */
function baueFilterwahl() {
  const stufen = stufenFormen(satz).map(parse);
  const mission = $('mission').hidden ? 0 : missionsWare;
  missionenAngeboten = !!mission;
  const inhalt = (w: number) => (w === ZIELFORMEN ? 'Zielformen' : warenBild(w, 24) + (stufen.includes(w) ? stufen.indexOf(w) + 1 : w === mission ? 'M' : ''));
  const titel = (w: number) => (w === ZIELFORMEN ? 'Jede Zielform, die gerade zählt' : stufen.includes(w) ? `Stufe ${stufen.indexOf(w) + 1}` : w === mission ? 'Die Missionsform' : vorkommenName(w));
  const knopf = (w: number, an: boolean, marke = '') => `<button data-ware="${w}" title="${titel(w)}" class="${an ? 'an' : ''}">${inhalt(w)}${marke}</button>`;
  const el = $('filterwahl');
  if (werkzeug === 'extraktor') {
    const grund = satz.formen.map((t) => parse(`${t}u`.repeat(4)));
    const waren = [...new Set([...grund, ...kartenFormen(), ...satz.farben])];
    if (!waren.includes(quellWahl)) quellWahl = waren[0];
    el.innerHTML = `<div class="waren"><span>Fördert:</span>${waren.map((w) => knopf(w, w === quellWahl)).join('')}</div>`;
  } else {
    const rest = weicheSpiegel ? 2 : 1;
    const reiter = AUSGANG_NAMEN.map((name, a) => `<button data-ausgang="${a}" class="${a === weicheAusgang ? 'an' : ''}">${AUSGANG_PFEIL[a]} ${name}${weicheWahl[a].map((w) => (w === ZIELFORMEN ? ' Zielformen' : warenBild(w, 18))).join('')}${a === rest ? ' <small>+ Rest</small>' : ''}</button>`).join('');
    const waren = [...new Set([ZIELFORMEN, ...stufen, ...(mission ? [mission] : []), ...kartenFormen(), ...satz.farben, satz.mix, ...weicheWahl.flat()])];
    const wo = (w: number) => weicheWahl.findIndex((l) => l.includes(w));
    el.innerHTML = `<div class="ausgaenge"><span>Ausgang:</span>${reiter}</div><div class="waren">${waren.map((w) => knopf(w, wo(w) === weicheAusgang, wo(w) >= 0 && wo(w) !== weicheAusgang ? `<i>${AUSGANG_PFEIL[wo(w)]}</i>` : '')).join('')}</div>`;
  }
  for (const k of el.querySelectorAll<HTMLElement>('button'))
    k.addEventListener('click', () => {
      if (k.dataset.ausgang) weicheAusgang = +k.dataset.ausgang;
      else if (werkzeug === 'extraktor') quellWahl = +k.dataset.ware!;
      else weicheWahl = schalte(weicheWahl, weicheAusgang, +k.dataset.ware!);
      baueFilterwahl();
    });
}

// ---------- Blaupausen und Entwurf ----------
const blaupausen = () => liesBlaupausen(localStorage.getItem(SPEICHER));
function speichereListe(liste: ReturnType<typeof blaupausen>) {
  localStorage.setItem(SPEICHER, JSON.stringify(liste));
}
/** welcher Eintrag gerade umbenannt wird, -1 keiner */
let umbenennen = -1;
/** im Entwurf: die Blaupause, die gerade bearbeitet wird; ihr Name steht beim Speichern schon da */
let bearbeitet = '';
/** nach dem Laden zum Bearbeiten: alles wählen, was neuer ist als diese Kennung; -1: nichts */
let waehleAb = -1;
function oeffneBlaupausen(zu = false) {
  if (zuschaut()) return;
  $('blaupausen').hidden = zu;
  $('blaupausenknopf').classList.toggle('an', !zu);
  umbenennen = -1;
  if (!zu) zeigeBlaupausen();
}
function zeigeBlaupausen() {
  const el = $('blaupausen'), liste = blaupausen(), n = gewaehlt().length;
  const name = el.querySelector<HTMLInputElement>('.neu input')?.value || bearbeitet;
  el.innerHTML = `<header><b>Blaupausen</b><button data-zu aria-label="Schließen">✕</button></header>
    <div class="neu"><input maxlength="40" placeholder="Name" aria-label="Name der Blaupause"><button data-merken${n ? '' : ' disabled'}>Auswahl speichern</button></div>
    ${n ? '' : '<p>Gespeichert wird nur der ausgewählte Bereich: erst mit V ein Rechteck aufziehen.</p>'}
    <ul>${liste.map((b, i) => (i === umbenennen
      ? `<li><input maxlength="40" aria-label="Neuer Name" data-neu><button data-ok="${i}">OK</button></li>`
      : `<li><span></span><small>${b.vorlage.teile.length + b.vorlage.tunnel.length} Teile</small><button data-nimm="${i}">Einsetzen</button><button data-aendern="${i}">Bearbeiten</button><button data-umbenennen="${i}" aria-label="Umbenennen" title="Umbenennen">✎</button><button data-weg="${i}" aria-label="Löschen" title="Löschen">✕</button></li>`)).join('')}</ul>
    ${entwurf ? '' : '<button data-entwurf class="haupt">Entwurf öffnen</button>'}`;
  // Namen nur als Text einsetzen
  const namen = liste.filter((_, i) => i !== umbenennen);
  el.querySelectorAll('li span').forEach((s, i) => (s.textContent = namen[i].name));
  el.querySelector<HTMLInputElement>('.neu input')!.value = name;
  const feld = el.querySelector<HTMLInputElement>('input[data-neu]');
  if (feld) {
    feld.value = liste[umbenennen].name;
    feld.onkeydown = (e) => { if (e.key === 'Enter') el.querySelector<HTMLButtonElement>('[data-ok]')!.click(); };
    feld.focus();
    feld.select();
  }
}
function klickBlaupausen(e: Event) {
  const k = (e.target as Element).closest('button');
  if (!k) return;
  const liste = blaupausen();
  if (k.dataset.zu !== undefined) oeffneBlaupausen(true);
  else if (k.dataset.merken !== undefined) {
    if (!gewaehlt().length) return;
    const eingabe = $('blaupausen').querySelector<HTMLInputElement>('.neu input')!;
    speichereListe(merke(liste, eingabe.value, kopiere(gewaehlt())));
    eingabe.value = bearbeitet = '';
    toast('Blaupause gespeichert.');
    zeigeBlaupausen();
  } else if (k.dataset.umbenennen !== undefined) {
    umbenennen = +k.dataset.umbenennen;
    zeigeBlaupausen();
  } else if (k.dataset.ok !== undefined) {
    const neu = benenneUm(liste, +k.dataset.ok, $('blaupausen').querySelector<HTMLInputElement>('input[data-neu]')!.value);
    if (!neu) return toast('Der Name ist leer oder schon vergeben.');
    speichereListe(neu);
    umbenennen = -1;
    zeigeBlaupausen();
  } else if (k.dataset.aendern !== undefined) {
    const b = liste[+k.dataset.aendern];
    if (!b) return;
    if (entwurf) ladeZumBearbeiten(b.name);
    else oeffneEntwurf(b.name);
  } else if (k.dataset.nimm !== undefined) {
    const b = liste[+k.dataset.nimm];
    if (!b) return;
    oeffneBlaupausen(true);
    auswahlWerkzeug();
    auswahl = new Set();
    vorlage = b.vorlage;
    zeigeAuswahl();
    if (!entwurf) toast('Klicken setzt sie ab. Was rot ist, geht dort (noch) nicht und wird ausgelassen.');
  } else if (k.dataset.weg !== undefined) {
    const b = liste[+k.dataset.weg];
    if (b && confirm(`Blaupause „${b.name}“ löschen?`)) speichereListe(liste.filter((q) => q.name !== b.name));
    umbenennen = -1;
    zeigeBlaupausen();
  } else if (k.dataset.entwurf !== undefined) oeffneEntwurf();
}

/** die Funktionen, über die sich Partie und Entwurfsfenster verständigen */
interface Bruecke { entwurfLage: EntwurfLage; schliesseEntwurf(): void; entwurfSichtbar?(an: boolean): void; entwurfBearbeite?(name: string): void }
const elternFenster = () => window.parent as unknown as Bruecke;
let entwurfsBild: HTMLIFrameElement | null = null; // bleibt über das Schließen hinweg stehen, bis zur nächsten Partie
/** im Entwurf: die Blaupause in die Mitte der Werkbank legen und wählen, zum Ändern und neu Speichern */
function ladeZumBearbeiten(name: string) {
  const b = blaupausen().find((q) => q.name === name);
  if (!b) return;
  const da = [...karte.bauten.values()];
  if (da.length && !confirm(`Der jetzige Entwurf wird durch „${b.name}“ ersetzt.`)) return;
  oeffneBlaupausen(true);
  abbrechenAlles();
  for (const q of da) sende({ t: 'befehl', c: { t: 'remove', p: ich, x: q.x, y: q.y } });
  const mx = Math.floor(W / 2), my = Math.floor(H / 2);
  for (const t of b.vorlage.teile) sende({ t: 'befehl', c: { t: 'place', p: ich, ...t, x: mx + t.x, y: my + t.y } });
  for (const t of b.vorlage.tunnel) sende({ t: 'befehl', c: { t: 'dig', p: ich, x0: mx + t.x0, y0: my + t.y0, x1: mx + t.x1, y1: my + t.y1, dir: t.dir, einDir: t.einDir } });
  waehleAb = Math.max(0, ...da.map((q) => q.id));
  bearbeitet = b.name;
  verlauf.leere();
  einpassen(false);
  toast('Ändern, den Bereich mit V auswählen und unter Blaupausen speichern.');
}
function abbrechenAlles() {
  zug = rahmen = vorlage = umzug = null;
  auswahl = new Set();
  zeigeAuswahl();
}
function oeffneEntwurf(bearbeite = '') {
  oeffneBlaupausen(true);
  const eigenes = window as unknown as Bruecke;
  eigenes.entwurfLage = { satz, werte, forschung: stand.forschung, formen: kartenFormen(), bearbeite };
  eigenes.schliesseEntwurf = () => {
    $('entwurfsfenster').hidden = true;
    (entwurfsBild?.contentWindow as unknown as Bruecke | null)?.entwurfSichtbar?.(false);
    window.focus();
  };
  $('entwurfsfenster').hidden = false;
  if (!entwurfsBild) {
    entwurfsBild = document.createElement('iframe');
    entwurfsBild.title = 'Blaupausen-Entwurf';
    entwurfsBild.src = `${location.pathname}#entwurf`;
    $('entwurfsfenster').append(entwurfsBild);
  } else {
    const drin = entwurfsBild.contentWindow as unknown as Bruecke;
    drin.entwurfSichtbar?.(true);
    if (bearbeite) drin.entwurfBearbeite?.(bearbeite);
  }
  entwurfsBild.focus();
}
/** neue Partie, neue Formen: der alte Entwurf passt nicht mehr */
function verwirfEntwurf() {
  $('entwurfsfenster').hidden = true;
  entwurfsBild?.remove();
  entwurfsBild = null;
}

/** Sperren gibt es nur, wenn mehrere an derselben Fabrik bauen */
function zeigeSperrknopf() {
  const k = $('werkzeuge').querySelector<HTMLElement>('[data-w="sperre"]')!;
  if (k.hidden === !geteilt()) return;
  k.hidden = !geteilt();
  if (k.hidden && werkzeug === 'sperre') waehle(null);
}

/** die Bilder der Bauleiste im gewählten Design */
function zeigeSymbole() {
  for (const i of $('werkzeuge').querySelectorAll<HTMLImageElement>('img[data-bild]')) i.src = bauBild(i.dataset.bild as Art).toDataURL();
}

// ---------- Design ----------
function nimmDesign(id: DesignId) {
  setzeDesign(id);
  klaenge.setzeSet(id);
  document.documentElement.dataset.design = id;
}
function waehleDesign(id: DesignId) {
  nimmDesign(id);
  localStorage.setItem('neu-design', id);
  klaenge.spiele({ name: 'forschung' }); // gleich hören, wie es klingt
  zeigeSymbole();
  karte.zeichneNeu();
  vorschau();
}

function baueLeisten() {
  baueZiele(satz);
  const kachel = ([w, t, n]: [Werkzeug, string, string]) => {
    const symbol = SYMBOL[w!] ?? `<img alt="" data-bild="${w}">`;
    return `<button data-w="${w}" title="${n} (Taste ${t})">${symbol}<span>${n}</span><kbd>${t}</kbd></button>`;
  };
  $('werkzeuge').innerHTML = GRUPPEN.map((g) => `<div class="gruppe">${g.map(kachel).join('')}</div>`).join('');
  zeigeSymbole();
  zeigeAb();
  for (const k of $('werkzeuge').querySelectorAll<HTMLElement>('button')) k.addEventListener('click', () => waehle(k.dataset.w as Werkzeug));
  $('werkzeuge').lastElementChild!.insertAdjacentHTML('beforeend', '<button id="blaupausenknopf" title="Blaupausen (Taste B)"><svg viewBox="0 0 16 16"><path d="M2 2h12v12H2zm2 2v3h3V4zm5 0v3h3V4zM4 9v3h3V9zm5 0v3h3V9z" fill-rule="evenodd"/></svg><span>Blaupausen</span><kbd>B</kbd></button>');
  $('blaupausenknopf').addEventListener('click', () => oeffneBlaupausen(!$('blaupausen').hidden));
  $('blaupausen').addEventListener('click', klickBlaupausen);
  $('merken').addEventListener('click', () => { oeffneBlaupausen(); $('blaupausen').querySelector('input')!.focus(); });
  $('entwurfzu').addEventListener('click', () => elternFenster().schliesseEntwurf());
  $('werkzeuge').querySelector<HTMLElement>('[data-w="sperre"]')!.hidden = true;
  for (const k of document.querySelectorAll<HTMLElement>('[data-tempo]')) k.addEventListener('click', () => setzeTempo(+k.dataset.tempo!));
  $('drehen').addEventListener('click', () => drehen());
  $('spiegeln').addEventListener('click', spiegeln);
  $('kopieren').addEventListener('click', kopiereAuswahl);
  $('loeschen').addEventListener('click', loescheAuswahl);
  $('leeren').addEventListener('click', leereAuswahl);
  $('ganz').addEventListener('click', () => einpassen(true));
  $('tonknopf').addEventListener('click', () => waehleTon({ an: !ton.an }));
  zeigeTon();
  // jeder Knopf klickt; die erste Eingabe schaltet den Ton frei
  addEventListener('pointerdown', () => klaenge.wecke(), { capture: true });
  addEventListener('keydown', () => klaenge.wecke(), { capture: true });
  addEventListener('click', (e) => { if ((e.target as Element).closest('button, label')) klaenge.spiele({ name: 'klick' }); });
  document.addEventListener('visibilitychange', () => (document.hidden ? klaenge.ruhe() : klaenge.wecke()));
  $('menueknopf').addEventListener('click', oeffneMenue);
  $('ratenknopf').addEventListener('click', () => zeigeRaten());
  $('raumchip').addEventListener('click', raumFenster);
  $('forschung-liste').innerHTML = FORSCHUNGEN.map(({ was, name }) => `<div><span><b>${name}</b><i class="schritte" id="s-${was}"></i><small id="w-${was}"></small></span><button id="k-${was}" data-was="${was}"></button></div>`).join('');
  for (const k of $('forschung-liste').querySelectorAll<HTMLElement>('button')) k.addEventListener('click', () => sende({ t: 'befehl', c: { t: 'research', p: ich, was: k.dataset.was as Forschung } }));
  $('rezeptkarte').addEventListener('click', (e) => { if ((e.target as Element).closest('[data-zu]')) zeigeRezept(-1); });
// die Tafel wird laufend neu geschrieben, deshalb hört sie selbst auf den Klick
$('mission').addEventListener('click', (e) => { if ((e.target as Element).closest('button')) zeigeRezept('mission'); });
$('forschknopf').addEventListener('click', () => ($('forschung').hidden = !$('forschung').hidden));
  $('forschzu').addEventListener('click', () => ($('forschung').hidden = true));
  $('nochmal').addEventListener('click', () => starte());
  $('endmenue').addEventListener('click', () => { $('ende').hidden = true; oeffneMenue(); });
  $('ansehen').addEventListener('click', () => ($('ende').hidden = true));
}

// ---------- Start ----------
const lasttest = () => location.hash.includes('lasttest');
/** ohne Gebiet und Forschung: Leistungstest und Entwurf */
const werkbank = () => lasttest() || entwurf;
/** Anzeige auf den Anfang einer Partie stellen */
function setzeZurueck() {
  infoId = 0;
  zeigeInfo(null);
  verlauf.leere();
  zug = rahmen = vorlage = umzug = null;
  auswahl = new Set();
  zeigeAktionen();
  beendet = false;
  ratenHaelt = false;
  $('ende').hidden = $('forschung').hidden = $('raten').hidden = true;
}
function starte() {
  if (entwurf) {
    setzeZurueck();
    const { satz, werte, forschung } = elternFenster().entwurfLage;
    worker.postMessage({ t: 'entwurf', satz, werte, forschung } satisfies AnWorker);
    return setzeTempo(1);
  }
  if (MP?.started) return sende({ t: 'neu', seed: 0, blau: 'mensch', rot: 'uebung' }); // neue Partie im Raum
  setzeZurueck();
  ratenFaellig = begonnen && !lasttest(); // die Partie hinter dem Menü beim Laden braucht keine
  const { blau, rot, sieg } = wahl;
  const eigene = lasttest() ? undefined : meineKarte(2, sieg.art === 'capture');
  document.body.classList.toggle('zuschauen', blau !== 'mensch');
  if (blau !== 'mensch') waehle(null);
  zeigeNamen();
  // jede Partie eigene Formen; der Zufall steht außerhalb der Simulation
  sende({ t: 'neu', seed: (Math.random() * 2 ** 31) | 0, lasttest: lasttest(), blau, rot, sieg, karte: eigene, raten: ratenOption() });
  setzeTempo(1);
}

// ---------- Raten-Übersicht ----------
const uebersicht = baueUebersicht($('raten'), schliesseRaten);
/** vor dem Start steht die Partie, bis die Übersicht geschlossen ist; online hält der Gastgeber sie an */
function zeigeRaten(vorStart = false) {
  ratenFaellig = false;
  if (vorStart && MP?.started && MP.host) {
    ratenHaelt = true;
    setzeTempo(0);
  }
  uebersicht.zeige(werte, vorStart ? 'Los geht’s' : 'Weiter');
  meldeTempo();
}
function schliesseRaten() {
  $('raten').hidden = true;
  if (ratenHaelt) {
    ratenHaelt = false;
    setzeTempo(1);
  } else meldeTempo();
}

// ---------- Menü ----------
/** zuletzt gewählte Gegner, im Browser gemerkt */
const wahl: Wahl = {
  blau: (localStorage.getItem('neu-blau') as Spieler) || 'mensch',
  rot: (localStorage.getItem('neu-rot') as Gegner) || 'normal',
  sieg: leseSieg(localStorage.getItem('neu-sieg')),
  ratenModus: leseModus(localStorage.getItem('neu-raten')),
  eigeneRaten: liesRaten(JSON.parse(localStorage.getItem('neu-eigene-raten') ?? 'null')),
};
let siegPartie: Sieg = wahl.sieg; // was in der laufenden Partie gilt
function waehleSieg(sieg: Sieg) {
  wahl.sieg = sieg;
  localStorage.setItem('neu-sieg', JSON.stringify(sieg));
}
function waehleRaten(neu: Partial<Pick<Wahl, 'ratenModus' | 'eigeneRaten'>>) {
  Object.assign(wahl, neu);
  localStorage.setItem('neu-raten', wahl.ratenModus);
  localStorage.setItem('neu-eigene-raten', JSON.stringify(wahl.eigeneRaten));
}
/** was die Simulation aus der Wahl macht */
function ratenOption(): RatenOption | undefined {
  return wahl.ratenModus === 'zufall' ? 'zufall' : wahl.ratenModus === 'manuell' ? wahl.eigeneRaten : undefined;
}
const istCapture = () => wahl.sieg.art === 'capture';
let begonnen = false; // gibt es eine Partie, zu der das Menü zurückführen kann?
const oeffneMenue = () => menue.zeige('haupt');
const menue = baueMenue($('menue'), {
  lage: () => ({ ton, wahl, karten: waehlbar(2, istCapture()), karte: gewaehlteKarte(2, istCapture()), punkte: punktZahl(), laeuft: begonnen && !beendet, raum: MP?.started ? MP.code : null, sieg: begonnen && !beendet ? siegPartie : wahl.sieg, rezepte: rezeptListe }),
  waehleSieg,
  waehleRaten,
  waehleDesign,
  waehleKarte: (wert) => waehleKarte(wert, 2, istCapture()),
  waehleTon,
  editor: () => {
    // eine Online-Partie lässt sich fortsetzen, eine allein gespielte nicht
    if (begonnen && !beendet && !MP?.started && !confirm('Zum Map-Designer? Die laufende Partie geht dabei verloren.')) return;
    location.href = 'editor.html';
  },
  umgeschaltet: () => meldeTempo(),
  starte: (neu) => {
    Object.assign(wahl, neu);
    localStorage.setItem('neu-blau', wahl.blau);
    localStorage.setItem('neu-rot', wahl.rot);
    begonnen = true;
    starte();
    einpassen(false);
  },
  online: onlineFenster,
  neuImRaum: () => { if (confirm('Neu beginnen? Das gilt für alle im Raum.')) starte(); },
});
const zuschaut = () => document.body.classList.contains('zuschauen');
/** wie die Spieler heißen, in der Auswertung */
const namen = (): string[] => (MP?.started ? teams.map((_, p) => (p !== ich || MP!.zuschauer ? MP!.wer.namen[p] : MP!.wer.kennungen[p].length > 1 ? 'Ihr' : 'Du')) : zuschaut() ? ['Blau', 'Rot'] : ['Du', 'Gegner']);
const teamListe = () => [...new Set(teams)].sort();
/** ein Team in Worten: die Namen seiner Spieler */
const teamName = (t: number) => namen().filter((_, p) => teams[p] === t).join(' & ');
/** Frontanzeige: Namen und Farben der Teams */
function zeigeNamen() {
  const liste = teamListe(), farbe = karte.farben.team;
  // bei zwei Teams steht je ein Name neben der Leiste, sonst sagt es der Tooltip
  liste.slice(0, 2).forEach((t, i) => {
    const el = $(`name${i}`);
    el.textContent = liste.length > 2 ? (i ? `${liste.length} Spieler` : zuschaut() ? '' : 'Du') : teamName(t);
    el.style.color = liste.length > 2 ? (i ? 'inherit' : karte.farben.spieler[ich]?.farbe ?? '') : farbe[t].farbe;
    $(`marke${i}`).style.background = farbe[t].farbe;
  });
  $('anteil').classList.toggle('viele', liste.length > 2);
}
let stapelText = '';
/**
 * Gebietsleiste: zwei Teams wachsen von ihrem Rand aufeinander zu. Zum Vergleichen (Zeitlimit) und beim
 * Gebietsziel mit mehr Teams stattdessen ein Balken je Team untereinander.
 */
function zeigeAnteil(herr: number[], { art, wert }: Sieg) {
  const liste = teamListe();
  const zonen = liste.map((t) => herr.filter((h) => h === t + 1).length);
  const stapelt = art === 'zeit' || (art === 'gebiet' && liste.length > 2);
  const ziel = art === 'gebiet' ? `<b style="left:${wert}%"></b>` : '';
  $('front').classList.toggle('stapelt', stapelt);
  $('stapel').hidden = !stapelt;
  if (stapelt) {
    const html = liste.map((t, i) => {
      const prozent = (100 * zonen[i]) / herr.length, farbe = karte.farben.team[t].farbe;
      return `<span class="seite" style="color:${farbe}"></span><div class="bahn"><i style="width:${prozent}%;background:${farbe}"></i>${ziel}</div><span class="wert">${prozent.toFixed(1).replace('.', ',')} %</span>`;
    }).join('');
    // die Namen kommen von den Mitspielern: nur als Text einsetzen
    const namenListe = liste.map(teamName), neu = html + namenListe;
    if (neu !== stapelText) {
      stapelText = neu;
      $('stapel').innerHTML = html;
      $('stapel').querySelectorAll('.seite').forEach((el, i) => (el.textContent = namenListe[i]));
    }
  }
  $('anteil').querySelectorAll<HTMLElement>('i').forEach((el, i) => {
    el.style.width = `${(100 * (zonen[i] ?? 0)) / herr.length}%`;
    el.style.background = i < liste.length ? karte.farben.team[liste[i]].farbe : '';
  });
  $('anteil').title = `Gebiet: ${liste.map((t, i) => `${teamName(t)} ${zonen[i]} Zonen`).join(', ')}`;
}

// ---------- Online ----------
function status(titel: string | null, html = '', knoepfe: { text: string; tu: () => void; wichtig?: boolean }[] = []) {
  lobbyOffen = false;
  $('online').hidden = titel === null;
  meldeTempo();
  if (titel === null) return;
  $('onlinetitel').textContent = titel;
  $('onlinetext').innerHTML = html;
  $('onlineknoepfe').replaceChildren(...knoepfe.map((k) => {
    const b = document.createElement('button');
    b.textContent = k.text;
    if (k.wichtig) b.className = 'haupt';
    b.addEventListener('click', k.tu);
    return b;
  }));
}
let toastUhr: ReturnType<typeof setTimeout>;
function toast(t: string) {
  $('toast').textContent = t;
  $('toast').hidden = false;
  clearTimeout(toastUhr);
  toastUhr = setTimeout(() => ($('toast').hidden = true), 3500);
}
function chip() {
  document.body.classList.toggle('online', !!MP?.started);
  $('raumchip').hidden = !MP;
  if (MP) $('raumchip').textContent = `Raum ${MP.code.toUpperCase()} · ${MP.online ? 'verbunden' : 'getrennt'}`;
}
function onlineFenster() {
  if (MP) return raumFenster();
  const sv = mpSaved();
  status('Mehrspieler', `<p>Bis zu vier Spieler: jeder gegen jeden, oder in zwei Teams mit eigenen oder gemeinsamen Fabriken. Freie Plätze kann eine KI übernehmen. Einer erstellt den Raum, die anderen treten mit dem Code oder Link bei. Pause und Tempo gelten für alle.</p><p>Karte und Siegbedingung wählt der Gastgeber in der Lobby.</p><p><input id="name" maxlength="16" placeholder="Dein Name" aria-label="Dein Name"></p><p><input id="raumcode" maxlength="5" placeholder="Raumcode" aria-label="Raumcode"> <button id="beitreten">Mitspielen</button></p>`, [
    { text: 'Raum erstellen', wichtig: true, tu: () => void mpHost() },
    ...(sv ? [{ text: `Partie in Raum ${sv.code.toUpperCase()} fortsetzen`, tu: () => void mpResume() }] : []),
    { text: 'Zurück', tu: () => { status(null); oeffneMenue(); } },
  ]);
  const name = $('name') as HTMLInputElement;
  name.value = meinName();
  name.addEventListener('change', () => mpName(name.value));
  const beitreten = () => mpJoin(($('raumcode') as HTMLInputElement).value);
  $('beitreten').addEventListener('click', beitreten);
  $('raumcode').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') beitreten(); });
}
function raumFenster() {
  if (!MP) return;
  if (!MP.started) return zeigeLobby(true);
  const fehlt = mpFehlende();
  const rolle = MP.zuschauer ? 'schaust zu' : `spielst ${karte.farben.spieler[ich]?.name ?? ''}`;
  status(`Raum ${MP.code.toUpperCase()}`, `<p>Du ${rolle}${MP.host ? ' und bist Gastgeber' : ''}.${MP.host ? '' : ` Verbindung: ${MP.online ? 'steht' : 'getrennt'}.`}</p>${fehlt.length ? `<p>Nicht verbunden: ${fehlt.map((f) => f.name).join(', ')}. Die Partie steht, bis alle wieder da sind.</p>` : ''}`, [
    { text: 'Weiter', wichtig: true, tu: () => status(null) },
    ...fehlt.map((f) => ({ text: `Ohne ${f.name} weiter`, tu: () => { mpUebernimm(f.kennung); status(null); } })),
    { text: 'Raum verlassen', tu: () => void mpLeave(true) },
  ]);
}
let lobbyOffen = false; // das Fenster zeigt gerade die Lobby
function zeigeLobby(zeigen = false) {
  if (!MP) return;
  // in der laufenden Partie nur das Raumfenster auffrischen, falls es offen ist
  if (MP.started) { if (!$('online').hidden) raumFenster(); else if (mpFehlende().length) raumFenster(); return; }
  if (!zeigen && !(lobbyOffen && !$('online').hidden)) return;
  menue.zu();
  zeichneLobby(MP, status, { sieg: wahl.sieg, waehleSieg, raten: ({ standard: '', zufall: ' Mit zufälligen Raten.', manuell: ' Mit eigenen Raten.' })[wahl.ratenModus], toast, neu: () => zeigeLobby(), zurueck: () => { status(null); oeffneMenue(); } });
  lobbyOffen = true;
}
/** neue oder neu aufgebaute Online-Partie */
function netzStart() {
  const vorher = ich;
  ich = MP!.ich;
  teams = MP!.wer.teams;
  setzeZurueck();
  document.body.classList.toggle('zuschauen', MP!.zuschauer);
  if (MP!.zuschauer) waehle(null);
  begonnen = true;
  menue.zu();
  zeigeNamen();
  chip();
  if (ich !== vorher || !MP!.upTo) kartenLage = ''; // der Ausschnitt wird mit der Karte neu gesetzt
  ratenFaellig = !MP!.upTo; // nicht beim Wiedereinstieg in eine laufende Partie
}

// ---------- Auswertung ----------
const verlaufAn: Record<Groesse, boolean> = { punkte: true, druck: true, zonen: true };

/** die Kurven samt Schaltern, Missionsliste und Ablesen mit der Maus */
function zeigeVerlauf(a: Auswertung, el: HTMLElement) {
  if (a.verlauf.length < 2) return;
  const liste = teamListe(), farbe = karte.farben.team;
  el.innerHTML = `<h3>Verlauf</h3><div class="schalter">${GROESSEN.map(({ was, name }) => `<label><input type="checkbox" data-was="${was}"${verlaufAn[was] ? ' checked' : ''}> ${name}</label>`).join('')}</div>`
    + `<div class="legende">${liste.map((t) => `<span style="color:${farbe[t].farbe}"></span>`).join('')}</div>`
    + '<div class="felder"></div><p class="ablesen"></p>'
    + `<ul class="erfolge">${a.missionen.map((m) => `<li style="color:${farbe[m.team].farbe}">${warenBild(m.ware, 20)} Mission ${m.nr + 1} · ${zeit(m.tick)} · <b></b></li>`).join('')}</ul>`;
  // die Namen kommen von den Mitspielern: nur als Text einsetzen
  el.querySelectorAll('.legende span').forEach((s, i) => (s.textContent = teamName(liste[i])));
  el.querySelectorAll('.erfolge b').forEach((s, i) => (s.textContent = teamName(a.missionen[i].team)));
  const felder = el.querySelector<HTMLElement>('.felder')!, ablesen = el.querySelector<HTMLElement>('.ablesen')!;
  const zeichne = () => {
    felder.innerHTML = verlaufsBild({ punkte: a.verlauf, missionen: a.missionen, teams: liste.map((t) => ({ t, farbe: farbe[t].farbe })), felder: a.felder, an: verlaufAn });
    ablesen.textContent = GROESSEN.some((g) => verlaufAn[g.was]) ? `Spielzeit ${zeit(a.verlauf[a.verlauf.length - 1].tick)} · zum Ablesen über eine Kurve fahren` : 'Alles ausgeblendet.';
  };
  zeichne();
  el.querySelectorAll('input').forEach((i) => (i.onchange = () => { verlaufAn[i.dataset.was as Groesse] = i.checked; zeichne(); }));
  felder.onpointermove = felder.onpointerdown = (e) => {
    const svg = (e.target as Element).closest('svg');
    if (!svg) return;
    const r = svg.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * BILD.breite;
    const p = werteBei(a.verlauf, (x - BILD.links) / (BILD.breite - BILD.links - BILD.rechts))!;
    const stelle = String(BILD.links + ((BILD.breite - BILD.links - BILD.rechts) * p.tick) / a.verlauf[a.verlauf.length - 1].tick);
    felder.querySelectorAll('.zeiger').forEach((z) => { z.setAttribute('x1', stelle); z.setAttribute('x2', stelle); });
    ablesen.textContent = `${zeit(p.tick)} · ` + GROESSEN.filter((g) => verlaufAn[g.was])
      .map(({ was, name }) => `${name}: ${liste.map((t) => `${teamName(t)} ${zahl(wert(p, was, t, a.felder))}${was === 'zonen' ? ' %' : ''}`).join(', ')}`).join(' · ');
  };
}

function zeigeAuswertung(a: Auswertung) {
  const zeile = (name: string, werte: (string | number)[]) => `<tr><td>${name}</td>${werte.map((w) => `<td>${w}</td>`).join('')}</tr>`;
  $('auswertung').innerHTML = `<table><tr><th></th>${namen().map((_, p) => `<th style="color:${karte.farben.spieler[p].farbe}"></th>`).join('')}</tr>`
    + stufenFormen(satz).map((f, i) => zeile(`${warenBild(parse(f), 18)} an den Vortex`, a.geliefert.map((g) => g[i]))).join('')
    + zeile('Punkte verdient', a.verdient)
    + FORSCHUNGEN.map(({ was, name }) => zeile(`Forschung: ${name}`, a.forschung.map((f) => f[was]))).join('')
    + zeile('Frontposten am Ende', a.posten)
    + zeile('Zonen (Team)', teams.map((t) => a.zonen[t]))
    + zeile('Missionen gewonnen (Team)', teams.map((t) => a.missionen.filter((m) => m.team === t).length))
    + '</table><div id="verlaufsbild"></div>';
  $('auswertung').querySelectorAll('th[style]').forEach((th, p) => (th.textContent = namen()[p]));
  zeigeVerlauf(a, $('verlaufsbild'));
}

worker.onmessage = (e: MessageEvent<VonWorker>) => {
  const m = e.data;
  if (mpFromWorker(m)) return;
  if (m.t === 'durchsatz') {
    const zahl = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
    karte.setzeRaten(m.liste.flatMap(([id, ist]): [number, string, boolean][] => {
      const b = karte.bauten.get(id);
      if (!b) return [];
      if (!istMaschine(b.art)) return ist ? [[id, `${zahl(ist)}/min`, true]] : [];
      const moeglich = raten(b.art, stand.forschung, b.spiegel, werte).aus[0][1];
      return [[id, `${zahl(ist)}/${moeglich}`, ist >= 0.95 * Number(moeglich.replace(',', '.'))]];
    }));
  } else if (m.t === 'karte') {
    verwirfEntwurf();
    // Blaupausen gelten nur in ihrer Runde, die Raten wechseln; Fortsetzen und Abgleich zählen als dieselbe
    if (!entwurf && begonnen) {
      const runde = JSON.stringify([m.satz, m.werte, m.vorkommen.reduce((h, v, i) => (v ? (Math.imul(h, 31) + i + v) | 0 : h), 0)]);
      if (localStorage.getItem('neu-runde') !== runde) {
        localStorage.removeItem(SPEICHER);
        localStorage.setItem('neu-runde', runde);
      }
    }
    werte = m.werte;
    infoText = ''; // die Infokarte zeigt die neuen Raten
    setzeMasse(m.breite, m.hoehe);
    // neue Lage auf der Karte: den Ausschnitt neu setzen
    const lage = JSON.stringify([m.breite, m.hoehe, m.vortex]), neueLage = lage !== kartenLage;
    kartenLage = lage;
    teams = m.teams;
    lebt = teams.map(() => true);
    karte.farben = farben(teams);
    karte.setzeKarte(m.vorkommen, m.loch, m.vortex, m.tuerme, m.punkte);
    punktZahlPartie = m.punkte.length;
    anzahlTuerme = m.tuerme.length;
    horcher.neu();
    gehoert = null;
    zeigeNamen();
    missionen = m.missionen;
    missionsWare = 0;
    missionText = '';
    laufend = -1;
    sieger = [];
    baueZiele(m.satz);
    if (neueLage) einpassen(lasttest() || !!MP?.zuschauer);
    const bearbeite = entwurf && elternFenster().entwurfLage.bearbeite;
    if (bearbeite) ladeZumBearbeiten(bearbeite);
    if (ratenFaellig) zeigeRaten(true);
  }
  else if (m.t === 'bauten') {
    karte.setzeBauten(m.liste, ich);
    bautenNeu = true;
    auswahl = new Set([...auswahl].filter((id) => karte.bauten.has(id)));
    const geladen = waehleAb < 0 ? [] : m.liste.filter((b) => b.id > waehleAb);
    if (geladen.length) {
      waehleAb = -1;
      auswahlWerkzeug();
      auswahl = new Set(geladen.map((b) => b.id));
      zeigeAuswahl();
    }
    $('kopieren').hidden = $('loeschen').hidden = $('leeren').hidden = !auswahl.size;
    vorschau();
  }
  else if (m.t === 'stand') {
    ich = m.ich;
    if (MP?.started) { tempo = m.tempo; zeigeTempo(m.tempo); }
    karte.setzeStand(m.waren, m.takt, m.tempo, m.lagen, m.unterwegs);
    karte.setzeLand(m.herr, m.wert, m.anspruch);
    karte.setzeStaetten(m.staetten);
    sperre = m.sperre;
    karte.setzeSperren(sperre, ich, meineSperre());
    zeigeSperrknopf();
    if (!zuschaut() && lebt[ich] && !m.lebt[ich] && m.sieger < 0) toast('Dein Vortex ist gefallen: du bist ausgeschieden.');
    lebt = [...m.lebt];
    karte.setzeWarnungen(m.warnungen);
    hoere(m);
    zeigeZiele(m.punkte, m.geliefert);
    const geaendert = m.stufe !== stand.stufe || m.posten !== stand.posten;
    stand = { stufe: m.stufe, posten: m.posten, punkte: m.punkte, forschung: m.forschung };
    zeigeForschung();
    if (geaendert) vorschau();
    siegPartie = m.sieg;
    const s = Math.floor(m.tick / 20);
    zeigeUhr(s, m.sieg);
    if (m.sieg.art === 'capture') zeigePunkte(m.staetten, m.sieg.wert);
    zeigeAnteil(m.herr, m.sieg);
    zeigeMission(m);
    if (m.sieger >= 0 && !beendet) {
      beendet = true;
      const zu = zuschaut(), gewonnen = m.sieger === teams[ich];
      $('endtitel').textContent = m.sieger === UNENTSCHIEDEN ? 'Unentschieden' : zu ? `${teamName(m.sieger)} gewinnt` : gewonnen ? 'Gewonnen' : 'Verloren';
      const zonen = teamListe().map((t) => `${teamName(t)} ${m.herr.filter((h) => h === t + 1).length} Zonen`).join(', ');
      $('endtext').textContent = m.grund === 'vortex'
        ? (zu || teams.length > 2 ? (m.sieger === UNENTSCHIEDEN ? 'Die letzten Vortexe sind zugleich gefallen.' : `Alle gegnerischen Vortexe sind gefallen: ${teamName(m.sieger)} bleibt übrig.`) : gewonnen ? 'Du hast den gegnerischen Vortex übernommen.' : 'Dein Vortex ist gefallen.')
        : m.grund === 'punkte' ? `${m.sieger === UNENTSCHIEDEN ? 'Gleichstand bei den Siegpunkten' : `${teamName(m.sieger)}: ${m.sieg.wert} Siegpunkte gehalten`}.`
        : `${m.grund === 'zeit' ? 'Zeit abgelaufen' : `${m.sieg.wert} % der Karte erreicht`}. Gebiet: ${zonen}.`;
      if (m.auswertung) zeigeAuswertung(m.auswertung);
      menue.zu();
      $('raten').hidden = true;
      verwirfEntwurf();
      $('ende').hidden = false;
    }
    if (infoId) zeigeInfo(m.info);
  }
};

async function neueVersion() {
  try {
    const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (r.ok && (await r.json()).build !== __BUILD__) $('neueversion').hidden = false;
  } catch { /* offline: später noch einmal */ }
}

nimmDesign(leseDesign(localStorage.getItem('neu-design')));
await karte.init($('spiel'));
baueLeisten();
zeiger();
addEventListener('keydown', taste);
// Erst die Fläche an die gefüllten Leisten anpassen, sonst sitzt der erste Ausschnitt daneben
// Diagnose zum offenen Fehler „Gast kann nicht einfügen“: kommt der Klick an, und bricht etwas ab?
addEventListener('pointerdown', (e: PointerEvent) => {
  if (!vorlage) return;
  const t = e.target as Element;
  toast(`Klick ${e.button} auf ${t.tagName}${t.id ? '#' + t.id : ''}, Werkzeug ${werkzeug}, Version ${__BUILD__.slice(0, 7)}`);
}, { capture: true });
addEventListener('error', (e) => toast(`Fehler: ${e.message} (${__BUILD__.slice(0, 7)})`));
karte.app.resize();
einpassen(false);
waehle(null);
zeigeRichtung();
if (entwurf) {
  document.body.classList.add('entwurf');
  $('werkzeuge').querySelector<HTMLElement>('[data-w="posten"]')!.parentElement!.hidden = true;
  (window as unknown as Bruecke).entwurfSichtbar = (an) => setzeTempo(an ? 1 : 0);
  (window as unknown as Bruecke).entwurfBearbeite = ladeZumBearbeiten;
} else mpInit({
  sieg: () => wahl.sieg,
  raten: ratenOption,
  karte: (teams) => { const n = vortexeFuer(teams); return n ? meineKarte(n, istCapture()) : undefined; },
  worker: (m) => worker.postMessage(m),
  status,
  toast,
  chip,
  lobby: zeigeLobby,
  start: netzStart,
  solo: () => { ich = 0; teams = [0, 1]; document.body.classList.remove('zuschauen'); chip(); begonnen = false; starte(); einpassen(false); oeffneMenue(); },
});
starte();
if (lasttest()) einpassen(true);
// Einladungslink: …?raum=code
const einladung = entwurf ? null : new URLSearchParams(location.search).get('raum');
if (entwurf) begonnen = true;
else if (einladung) {
  history.replaceState(null, '', location.pathname);
  mpJoin(einladung);
} else if (lasttest()) begonnen = true;
else oeffneMenue();
if (!entwurf) addEventListener('hashchange', () => location.reload());
$('neuladen').addEventListener('click', () => location.reload());
if (!import.meta.env.DEV && !entwurf) setInterval(neueVersion, 60000);

// Bilder je Sekunde: für die Abnahme (mindestens 50 mit 2.000 Bändern, Adresse mit #lasttest)
if (lasttest()) setInterval(() => ($('bps').textContent = `${Math.round(karte.app.ticker.FPS)} Bilder/s`), 500);
