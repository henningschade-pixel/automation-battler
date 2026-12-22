// Rechnet die Partie: 20 Ticks je Sekunde, die Anzeige bekommt nur Abbilder.
import { BAND_TICKS, FRONTPOSTEN, GEBAEUDE, Profil, STUFEN, TICKS_PRO_SEKUNDE } from './config';
import type { AnWorker, Gegner, InfoBild, Spieler, VonWorker } from './protokoll';
import { parse } from './sim/formen';
import { KI } from './sim/ki';
import { istMaschine, lage } from './sim/lage';
import { nachbar } from './sim/raster';
import { Sim } from './sim/sim';

const FENSTER = 600; // Messfenster der Auslastung: 30 s

let sim: Sim;
let kis: KI[] = [];
let zuschauen = false; // beide Seiten spielt die KI
let tempo = 1;
let infoId = 0;
let gesendet = -1;
let messung = new Map<number, { an: number; ticks: number; wert: number }>();

const sende = (m: VonWorker) => postMessage(m);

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

function neu(last: boolean, blau: Spieler, rot: Gegner) {
  // der Lasttest ist eine Werkbank ohne Gebiet und Gegner
  sim = new Sim(1, last ? { frei: true } : { uebung: rot === 'uebung' });
  zuschauen = !last && blau !== 'mensch';
  kis = [];
  if (zuschauen) kis.push(new KI(0, blau as Profil));
  if (!last && rot !== 'uebung') kis.push(new KI(1, rot));
  messung = new Map();
  gesendet = -1;
  if (last) lasttest();
  sende({ t: 'karte', vorkommen: sim.vorkommen });
}

function info(): InfoBild | null {
  const b = sim.bauten.get(infoId);
  if (!b) return null;
  const m = messung.get(b.id);
  const takt = GEBAEUDE[b.art].takt * 100;
  return {
    id: b.id, art: b.art, spiegel: b.spiegel, ware: b.ware, wartet: b.alter >= BAND_TICKS[sim.seiten[b.p].forschung.band],
    ein: b.ein, aus: b.aus, arbeit: b.arbeit, laeuft: b.laeuft,
    anteil: takt ? Math.min(1, b.fortschritt / takt) : 0,
    auslastung: m ? (m.wert >= 0 ? m.wert : Math.round((100 * m.an) / Math.max(1, m.ticks))) : 0,
    unterwegs: (sim.bauten.get(b.einstieg ? b.id : b.partner)?.schlange.length) ?? 0,
    vorkommen: sim.vorkommen[b.felder[0]],
    vorrat: b.vorrat, kraft: b.kraft || (b.uebung ? STUFEN[b.uebung - 1].druck : 0),
    aufbau: Math.round((100 * b.aufbau) / FRONTPOSTEN.aufbau),
  };
}

/** Bänder und Maschinenausgänge vor Vortex oder Frontposten, deren Form dort nicht zählt */
function warnungen(): number[] {
  const out: number[] = [];
  const pruefe = (p: number, f: number, d: number, ware: number) => {
    const z = sim.bauten.get(sim.belegt[nachbar(f, d)] ?? 0);
    if (ware && z && (z.art === 'vortex' || z.art === 'posten') && !sim.zaehlt(p, ware)) out.push(f);
  };
  for (const b of sim.bauten.values()) {
    if (b.p !== 0) continue;
    if (b.ware) pruefe(b.p, b.felder[0], b.dir, b.ware);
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
        id: b.id, art: b.art, p: b.p, x: b.x, y: b.y, dir: b.dir, spiegel: b.spiegel, felder: b.felder,
        einstieg: b.einstieg, partner: b.partner, weg: b.weg,
      })),
    });
  }
  const waren: number[] = [];
  const lagen: [number, 0 | 1 | 2][] = [];
  for (const b of sim.bauten.values()) {
    if (b.ware) waren.push(b.id, b.ware, b.alter);
    if (istMaschine(b.art) || (b.art === 'posten' && b.p === 0)) lagen.push([b.id, lage(b)]);
  }
  const s = sim.seiten[0];
  sende({
    t: 'stand', tick: sim.tick, tempo, waren: new Float64Array(waren), takt: BAND_TICKS[s.forschung.band],
    lagen, punkte: s.punkte, geliefert: s.geliefert, info: info(),
    herr: sim.gebiet.herr, wert: sim.gebiet.wert, forschung: s.forschung, stufe: sim.stufe(0), posten: sim.posten(0),
    warnungen: warnungen(), sieger: sim.sieger, grund: sim.grund,
  });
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
  if (m.t === 'neu') neu(!!m.lasttest, m.blau, m.rot);
  else if (m.t === 'tempo') tempo = m.v;
  else if (m.t === 'info') infoId = m.id;
  else if (zuschauen) return;
  else if (tempo) return void sim.befehle.push(m.c);
  else sim.anwenden(m.c); // in der Pause wird sofort gebaut
  melde();
};

let zuletzt = performance.now(), rest = 0;
setInterval(() => {
  const jetzt = performance.now();
  // nach einer Unterbrechung (Tab im Hintergrund) höchstens eine halbe Sekunde nachholen
  rest = Math.min(rest + ((jetzt - zuletzt) * TICKS_PRO_SEKUNDE * tempo) / 1000, (TICKS_PRO_SEKUNDE / 2) * Math.max(1, tempo));
  zuletzt = jetzt;
  if (!sim || sim.sieger >= 0 || rest < 1) return;
  for (; rest >= 1; rest--) {
    for (const k of kis) k.schritt(sim);
    sim.schritt();
    messe();
  }
  melde();
}, 1000 / TICKS_PRO_SEKUNDE);
