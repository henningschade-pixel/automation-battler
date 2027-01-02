import type { Sieg } from './config';
// Rechnet die Partie: 20 Ticks je Sekunde, die Anzeige bekommt nur Abbilder.
import { BAND_TICKS, FRONTPOSTEN, Profil, STUFEN, TICKS_PRO_SEKUNDE } from './config';
import { Gast, Gastgeber } from './net/gleichlauf';
import type { AnWorker, Auswertung, Gegner, InfoBild, Spieler, VonWorker } from './protokoll';
import { parse } from './sim/formen';
import { KI } from './sim/ki';
import { istMaschine, lage } from './sim/lage';
import type { Landkarte } from './sim/landkarte';
import { werkeBild } from './sim/maschinen';
import { zielSeite } from './sim/transport';
import { H, nachbar, richtung, W } from './sim/raster';
import { Sim } from './sim/sim';
import type { RatenOption } from './sim/werte';
import { entpacke, lies, loesche, packe, schreibe, SPIELSTAND } from './spielstand';
import { Mitschrift, verdient } from './statistik';

const FENSTER = 600; // Messfenster der Auslastung: 30 s

let sim: Sim;
let kis: KI[] = [];
let zuschauen = false; // beide Seiten spielt die KI
let tempo = 1;
let infoId = 0;
let gesendet = -1;
let messung = new Map<number, { an: number; ticks: number; wert: number }>();
let mitschrift = new Mitschrift();
let auswertung: Auswertung | null = null;
// Online-Partie: beim Gastgeber läuft die Partie frei, der Gast rechnet nach
let gastgeber: Gastgeber | null = null;
let gast: Gast | null = null;
let ich = 0; // eigene Seite
let mitglied = 0; // welcher Mensch an der eigenen Fabrik
let fehlt: number[] = []; // Gastgeber: Plätze ohne verbundenen Menschen
const wartet = () => fehlt.some((p) => sim.lebt[p]); // dann steht die Partie
let gen = 0; // zählt die Online-Partien, damit späte Nachrichten einer alten nichts durcheinanderbringen
let abweichungGemeldet = false;
// Speichern: nur die Solopartie, die ein Mensch begonnen oder fortgesetzt hat
let sichern = false;
let ungesichert = false;
let gegner: Gegner = 'uebung';
let ablage = Promise.resolve(); // Schreiben und Löschen nacheinander

const sende = (m: VonWorker) => postMessage(m);

const meldeKarte = () => sende({
  t: 'karte', werte: sim.werte, breite: W, hoehe: H, vorkommen: sim.vorkommen, loch: sim.loch, tuerme: sim.tuerme, punkte: sim.punkte, satz: sim.satz, teams: sim.teams, missionen: sim.missionen.length > 0,
  vortex: sim.teams.map((_, p) => p).map((p) => ({ x: sim.vortex(p).x, y: sim.vortex(p).y, front: sim.front(p) })),
});

/** Ringe voller Waren für den Leistungstest: gut 2.000 Bänder, alle in Bewegung */
function lasttest() {
  const ware = parse('CrCrRrRr:--CbCb--:SgSgSgSg');
  for (let sx = 0; sx < 3; sx++)
    for (let r = 0; r < 17; r++) {
      const x = 14 + 21 * sx, y = 3 * r;
      for (let i = 0; i < 20; i++) {
        sim.setze('band', 0, x + i, y, i === 19 ? 1 : 0).ware = ware;
        sim.setze('band', 0, x + i, y + 1, i === 0 ? 3 : 2).ware = ware;
      }
    }
}

/** alles zurücksetzen, was zur Anzeige der vorigen Partie gehört */
function frisch() {
  messung = new Map();
  mitschrift = new Mitschrift();
  auswertung = null;
  gesendet = -1;
}

function netz(m: Extract<AnWorker, { t: 'netz' }>) {
  frisch();
  sichern = false;
  gen++;
  kis = [];
  zuschauen = m.zuschauer; // wer keine Fabrik hat, befiehlt nichts
  abweichungGemeldet = false;
  fehlt = m.fehlt;
  tempo = m.tempo;
  rest = 0;
  ich = m.ich;
  mitglied = m.mitglied;
  gast = m.rolle === 'gast' ? new Gast(m.seed, m.log, m.upTo, m.sieg, m.karte, m.wer, m.raten) : null;
  gastgeber = m.rolle === 'gastgeber' ? new Gastgeber(m.seed, m.log, m.upTo, proben, m.sieg, m.karte, m.wer, m.raten) : null;
  sim = (gast ?? gastgeber)!.sim;
  meldeKarte();
}

function neu(seed: number, last: boolean, blau: Spieler, rot: Gegner, sieg?: Sieg, karte?: Landkarte, raten?: RatenOption) {
  gast = gastgeber = null;
  ich = 0;
  frisch();
  // der Lasttest ist eine Werkbank ohne Gebiet und Gegner
  sim = new Sim(seed, last ? { frei: true } : { uebung: rot === 'uebung', wechselnd: true, sieg, karte, raten });
  zuschauen = !last && blau !== 'mensch';
  kis = [];
  if (zuschauen) kis.push(new KI(0, blau as Profil));
  if (!last && rot !== 'uebung') kis.push(new KI(1, rot));
  if (last) lasttest();
  meldeKarte();
}

/** Stand ablegen; eine entschiedene Partie wird gelöscht */
function sichere() {
  if (!sichern || !sim || !ungesichert) return;
  ungesichert = false;
  if (sim.sieger >= 0) {
    sichern = false;
    ablage = ablage.then(loesche).then(() => sende({ t: 'spielstand', info: null })).catch(() => {});
    return;
  }
  const stand = packe(sim, kis, mitschrift, messung, gegner), tick = sim.tick;
  ablage = ablage.then(() => schreibe(stand)).then(() => sende({ t: 'spielstand', info: { rot: stand.rot, tick } })).catch(() => {});
}

async function lade() {
  await ablage;
  const roh = await lies();
  const s = entpacke(roh);
  if (!s) {
    await loesche().catch(() => {});
    return sende({ t: 'spielstand', info: null, unlesbar: true });
  }
  gast = gastgeber = null;
  ich = 0;
  frisch();
  ({ sim, kis, mitschrift, messung } = s);
  gegner = s.rot;
  zuschauen = false;
  sichern = true;
  ungesichert = false;
  rest = 0;
  meldeKarte();
  melde();
  sende({ t: 'geladen', rot: s.rot });
}

function info(): InfoBild | null {
  const b = sim.bauten.get(infoId);
  if (!b) return null;
  const m = messung.get(b.id);
  const takt = sim.werte.takt[b.art] * 100;
  return {
    id: b.id, art: b.art, spiegel: b.spiegel, weiche: b.weiche, ware: b.ware, wartet: b.alter >= BAND_TICKS[sim.seiten[b.p].forschung.band],
    ein: b.ein, gesammelt: b.gesammelt, aus: b.aus, arbeit: b.arbeit, laeuft: b.laeuft,
    anteil: takt ? Math.min(1, b.fortschritt / takt) : 0,
    auslastung: m ? (m.wert >= 0 ? m.wert : Math.round((100 * m.an) / Math.max(1, m.ticks))) : 0,
    unterwegs: (sim.bauten.get(b.einstieg ? b.id : b.partner)?.schlange.length) ?? 0,
    vorkommen: sim.vorkommen[b.felder[0]],
    vorrat: b.vorrat, kraft: b.kraft || (b.uebung ? STUFEN[b.uebung - 1].wert : 0),
    // schub: Tausendstel einer Form je FRONTPOSTEN.takt
    stueck: Math.round((b.schub * TICKS_PRO_SEKUNDE * 60) / (1000 * FRONTPOSTEN.takt)),
    wert: b.schub ? Math.round((10 * b.wucht) / b.schub) / 10 : 0,
    aufbau: Math.round((100 * b.aufbau) / FRONTPOSTEN.aufbau),
  };
}

/** Bänder und Maschinenausgänge vor Vortex oder Frontposten, deren Form dort nicht zählt */
function warnungen(): number[] {
  const out: number[] = [];
  const pruefe = (p: number, f: number, d: number, ware: number) => {
    const z = sim.bauten.get(sim.belegt[nachbar(f, d)] ?? 0);
    // Form zählt nicht, oder an dieser Stelle ist kein Eingang
    const mission = z?.art === 'vortex' && sim.auftrag?.ware === ware;
    if (ware && z && (z.art === 'vortex' || z.art === 'posten') && ((!sim.zaehlt(p, ware) && !mission) || !sim.eingaenge(z).some((e) => e.f === nachbar(f, d) && e.d === d))) out.push(f);
  };
  for (const b of sim.bauten.values()) {
    if (b.p !== ich) continue;
    if (b.ware) pruefe(b.p, b.felder[0], sim.ausgang(b, b.ware), b.ware);
    b.aus.forEach((w, i) => w && pruefe(b.p, b.felder[i], b.dir, w));
  }
  return out;
}

function melde() {
  if (sim.stand !== gesendet) {
    gesendet = sim.stand;
    sende({
      t: 'bauten',
      liste: [...sim.bauten.values()].map((b) => ({
        id: b.id, art: b.art, p: b.p, x: b.x, y: b.y, dir: b.dir, spiegel: b.spiegel, filter: b.filter, weiche: b.weiche, felder: b.felder, eingaenge: b.art === 'vortex' || b.art === 'posten' ? sim.eingaenge(b) : undefined,
        einstieg: b.einstieg, partner: b.partner, weg: b.weg,
      })),
    });
  }
  const waren: number[] = [];
  const lagen: [number, 0 | 1 | 2][] = [];
  for (const b of sim.bauten.values()) {
    if (b.ware) {
      // verlässt die Ware den Filter zur Seite, steht die Seite (1 rechts, 3 links) mit in der Zahl
      const seite = b.art === 'filter' ? richtung(sim.ausgang(b, b.ware) - b.dir) : 0;
      // beim Verteiler stehen Lauf- und Ausgangsrichtung mit in der Zahl
      waren.push(b.id, b.ware, b.art === 'verteiler' ? -1 - (16 * b.alter + 4 * b.her + zielSeite(sim, b)) : seite ? -1 - (4 * b.alter + seite) : b.alter);
    }
    if (istMaschine(b.art) || (b.art === 'posten' && b.p === ich)) lagen.push([b.id, lage(b)]);
  }
  // nur für die Brücken-Ansicht: wo die Ware zwischen den Schächten ist; wartende stauen sich am Ende
  const unterwegs: number[] = [];
  for (const b of sim.bauten.values()) {
    const dauer = b.weg.length * BAND_TICKS[sim.seiten[b.p].forschung.band];
    b.schlange.forEach(([ware, ankunft], i) =>
      unterwegs.push(b.id, ware, Math.max(0, Math.min(1 - i / (b.weg.length + 1), 1 - (ankunft - sim.tick) / dauer))));
  }
  const s = sim.seiten[ich];
  if (sim.sieger >= 0) auswertung ??= werteAus();
  sende({
    t: 'stand', tick: sim.tick, tempo, waren: new Float64Array(waren), werke: new Float64Array(werkeBild(sim)), verschluckt: sim.verschluckt.splice(0), takt: BAND_TICKS[s.forschung.band], unterwegs,
    lagen, punkte: s.punkte, geliefert: s.geliefert, info: info(),
    herr: sim.gebiet.herr, wert: sim.gebiet.wert, anspruch: sim.gebiet.anspruch, vorn: sim.gebiet.vorn, stark: sim.gebiet.stark, schwach: sim.gebiet.schwach, lebt: sim.lebt, sperre: sim.sperre, forschung: s.forschung, stufe: sim.stufe(ich), posten: sim.posten(ich),
    auftrag: sim.auftrag && { nr: sim.auftrag.nr, stufe: sim.auftrag.stufe, ware: sim.auftrag.ware, rest: sim.auftrag.bis - sim.tick, stand: [...sim.auftrag.stand] },
    boost: sim.boost.map((bis) => Math.max(0, bis - sim.tick)), gewonnen: [...sim.gewonnen],
    warnungen: warnungen(), staetten: sim.staetten.map((q) => [q.herr, q.anspruch, q.zeit]), sieger: sim.sieger, grund: sim.grund, sieg: sim.sieg, ich, auswertung,
  });
}

/** Verlauf mitschreiben, nach jedem Tick */
function proben(s: Sim) {
  mitschrift.merke(s);
}

function werteAus(): Auswertung {
  return {
    geliefert: sim.seiten.map((s) => [...s.geliefert]),
    forschung: sim.seiten.map((s) => ({ ...s.forschung })),
    posten: sim.seiten.map((_, p) => sim.posten(p)),
    zonen: sim.gebiet.anteile(),
    verlauf: mitschrift.punkte,
    missionen: mitschrift.missionen,
    verdient: sim.seiten.map((_, p) => verdient(sim, p)),
    felder: sim.gebiet.herr.length,
  };
}

function messe() {
  for (const b of sim.bauten.values()) {
    if (!istMaschine(b.art)) continue;
    let m = messung.get(b.id);
    if (!m) messung.set(b.id, (m = { an: 0, ticks: 0, wert: -1 }));
    m.ticks++;
    if (b.laeuft) m.an++;
    if (m.ticks >= FENSTER) Object.assign(m, { wert: Math.round((100 * m.an) / m.ticks), an: 0, ticks: 0 });
  }
}

onmessage = (e: MessageEvent<AnWorker>) => {
  const m = e.data;
  if (m.t === 'neu') {
    neu(m.seed, !!m.lasttest, m.blau, m.rot, m.sieg, m.karte, m.raten);
    sichern = !!m.sichern;
    ungesichert = false; // erst nach dem ersten Takt oder Befehl ersetzt sie den alten Stand
    gegner = m.rot;
  } else if (m.t === 'laden') return void lade();
  else if (m.t === 'sichern') return sichere();
  else if (m.t === 'netz') netz(m);
  else if (m.t === 'info') infoId = m.id;
  else if (m.t === 'da') fehlt = m.fehlt;
  else if (m.t === 'uebernahme') return gastgeber?.uebernahme(m.p);
  else if (m.t === 'rahmen') {
    if (!gast) return;
    gast.nimm(m.rahmen);
    pruefe();
    if (tempo === m.rahmen.tempo) return;
    tempo = m.rahmen.tempo; // Pause oder Tempo geändert: auch ohne neuen Takt anzeigen
  } else if (m.t === 'fern') return gastgeber?.befehl(m.c, m.p, m.wer); // die Seite bestimmt der Gastgeber
  else if (m.t === 'gibFrei') return gastgeber?.gibFrei(m.p, m.wer);
  else if (m.t === 'tempo') tempo = m.v;
  else if (zuschauen || gast) return; // die Befehle des Gasts gehen übers Netz
  else if (gastgeber) return gastgeber.befehl(m.c, ich, mitglied);
  else if (tempo) return void sim.befehle.push(m.c);
  else {
    sim.anwenden(m.c); // in der Pause wird sofort gebaut
    ungesichert = true;
  }
  melde();
};

function pruefe() {
  if (gast && gast.abweichung >= 0 && !abweichungGemeldet) {
    abweichungGemeldet = true;
    sende({ t: 'abweichung', gen });
  }
}

function schritt() {
  if (gast) gast.schritt();
  else if (gastgeber) gastgeber.schritt();
  else {
    for (const k of kis) k.schritt(sim);
    sim.schritt();
  }
  messe();
  proben(sim);
}

let zuletzt = performance.now(), rest = 0;
setInterval(() => {
  const jetzt = performance.now();
  const takte = ((jetzt - zuletzt) * TICKS_PRO_SEKUNDE * tempo) / 1000;
  zuletzt = jetzt;
  if (!sim) return;
  const hoechstens = (TICKS_PRO_SEKUNDE / 2) * Math.max(1, tempo);
  if (gast) {
    // so schnell wie der Gastgeber; wer zurückliegt (Beitritt, Netzruckler), holt auf
    const fehlt = gast.upTo - sim.tick;
    rest = Math.min(rest + takte, hoechstens);
    if (!tempo) rest = fehlt; // angehalten: bis zum Stand des Gastgebers aufschließen
    else if (fehlt > 8) rest = Math.max(rest, fehlt - 4);
    let n = 0;
    for (; rest >= 1 && gast.kann() && performance.now() - jetzt < 35; rest--, n++) schritt();
    if (sim.tick >= gast.upTo) rest = Math.min(rest, 1);
    pruefe();
    if (n) melde();
    return;
  }
  // nach einer Unterbrechung (Tab im Hintergrund) höchstens eine halbe Sekunde nachholen
  rest = gastgeber && wartet() ? 0 : Math.min(rest + takte, hoechstens);
  const rechnet = sim.sieger < 0 && rest >= 1;
  if (rechnet) {
    for (; rest >= 1; rest--) schritt();
    ungesichert = true;
    if (sim.sieger >= 0) sichere();
  }
  // der Gastgeber meldet auch im Stillstand, damit der Gast von Pause und Tempo erfährt
  if (gastgeber) sende({ t: 'rahmen', gen, rahmen: gastgeber.rahmen(wartet() ? 0 : tempo) });
  if (rechnet) melde();
}, 1000 / TICKS_PRO_SEKUNDE);

setInterval(sichere, 10_000);
void lies().then((roh) => {
  const s = roh as { rot: Gegner; sim: { tick: number }; version: number } | null;
  if (s?.version === SPIELSTAND) sende({ t: 'spielstand', info: { rot: s.rot, tick: s.sim.tick } });
}).catch(() => {});
