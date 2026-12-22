// Oberfläche: Kamera, Bauleiste, Eingabe, Infokarte, Zielleiste.
import { AB_STUFE, FORSCHUNG, Forschung, GEBIET, STUFEN } from './config';
import { planeBaender, strecke } from './ansicht/bauen';
import { bauBild } from './ansicht/grafik';
import { Geist, Karte, T } from './ansicht/karte';
import { ERKLAERUNG, FORSCHUNGEN, lageText, NAMEN, REZEPTE, vorkommenName, warenName } from './ansicht/texte';
import { warenBild } from './ansicht/formbild';
import type { AnWorker, BauBild, InfoBild, VonWorker } from './protokoll';
import { parse } from './sim/formen';
import { eingaenge, istMaschine } from './sim/lage';
import { Art, DX, DY, feld, felder, H, inKarte, W } from './sim/raster';
import { bauverbot } from './sim/regeln';
import { zoneVon } from './sim/gebiet';
import { untergrundWeg } from './sim/transport';

declare const __BUILD__: string;

const $ = (id: string) => document.getElementById(id)!;
const karte = new Karte();
const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
const sende = (m: AnWorker) => worker.postMessage(m);

type Werkzeug = Art | 'abriss' | null;
const WERKZEUGE: [Werkzeug, string, string][] = [
  ['extraktor', '1', 'Extraktor'], ['band', '2', 'Band'], ['verteiler', '3', 'Verteiler'], ['untergrund', '4', 'Untergrund'], ['muell', '5', 'Müll'],
  ['zerschneider', '6', 'Zerschneider'], ['rotor', '7', 'Rotor'], ['stapler', '8', 'Stapler'], ['faerber', '9', 'Färber'], ['posten', '0', 'Frontposten'], ['abriss', 'X', 'Abreißen'],
];

let werkzeug: Werkzeug = null;
let dir = 0;
let maus: [number, number] | null = null; // Feld unter der Maus
let zug: { x: number; y: number; xZuerst: boolean | null } | null = null; // laufender Bandzug
let einstieg: [number, number] | null = null; // gesetzter, noch nicht gegrabener Untergrund-Einstieg
let abreissen = false;
let schieben: { x: number; y: number } | null = null;
let untergrundAn = false;
let infoId = 0;
let info: InfoBild | null = null;
let tempo = 1;
let grundhinweis = '';
let stand = { stufe: 1, posten: 0, punkte: 0, forschung: { stufe: 0, posten: 0, band: 0, maschine: 0, druck: 0 } as Record<Forschung, number> };
let beendet = false;

// ---------- Kamera ----------
function einpassen(ganz: boolean) {
  const { width, height } = karte.app.screen;
  // Start: beide Vorkommen an der Basis samt Namen im Bild
  const z = ganz ? Math.min(width / (W * T), height / (H * T)) : Math.min(1.5, width / (32 * T), height / (25 * T));
  karte.welt.scale.set(z);
  if (ganz) karte.welt.position.set((width - W * T * z) / 2, (height - H * T * z) / 2);
  else karte.welt.position.set(width / 2 - 18 * T * z, height / 2 - 28.5 * T * z); // eigene Basis
}
function zoome(faktor: number, x: number, y: number) {
  const w = karte.welt, z = Math.max(0.18, Math.min(3, w.scale.x * faktor)), f = z / w.scale.x;
  w.position.set(x - (x - w.x) * f, y - (y - w.y) * f);
  w.scale.set(z);
}

// ---------- Eingabe ----------
const bei = (x: number, y: number): BauBild | undefined => (inKarte(x, y) ? karte.belegt.get(feld(x, y)) : undefined);

const eigen = (f: number) => lasttest() || karte.herr[zoneVon(f)] === 1;
const verbot = (art: Art, x: number, y: number, d: number) =>
  bauverbot(art, felder(art, x, y, d), {
    belegt: (f) => karte.belegt.has(f),
    eigen,
    vorkommen: (f) => karte.vorkommen[f],
    stufe: lasttest() ? STUFEN.length : stand.stufe,
    posten: stand.posten,
    postenMax: 1 + stand.forschung.posten,
  });
const darf = (art: Art, x: number, y: number, d: number) => verbot(art, x, y, d) === null;
/** der Frontposten wird mit der Maus in seiner Mitte gesetzt */
const anker = (art: Art, x: number, y: number): [number, number] => (art === 'posten' ? [x - 1, y - 1] : [x, y]);
function setze(art: Art, x: number, y: number) {
  sende({ t: 'befehl', c: { t: 'place', p: 0, art, x, y, dir } });
}
function abriss(x: number, y: number) {
  const b = bei(x, y);
  if (b && b.p === 0 && b.art !== 'vortex') sende({ t: 'befehl', c: { t: 'remove', p: 0, x, y } });
}
const bandPlan = () => {
  if (!zug || !maus) return [];
  return planeBaender(strecke(zug.x, zug.y, maus[0], maus[1], zug.xZuerst ?? true), dir, bei);
};
const gesperrtUnten = () => {
  const belegt = new Set<number>();
  for (const b of karte.bauten.values()) if (b.art === 'untergrund') { belegt.add(b.felder[0]); b.weg.forEach((f) => belegt.add(f)); }
  return belegt;
};
function grabung(x: number, y: number) {
  if (!einstieg) return null;
  const gesperrt = gesperrtUnten(), a = feld(...einstieg), e = feld(x, y);
  if (a === e || karte.belegt.has(e) || gesperrt.has(e) || gesperrt.has(a) || karte.belegt.has(a) || !eigen(a) || !eigen(e)) return null;
  return untergrundWeg((f) => gesperrt.has(f), a, e);
}

function vorschau() {
  const b = maus ? bei(...maus) : undefined;
  const v = maus && inKarte(...maus) ? karte.vorkommen[feld(...maus)] : 0;
  let nein: string | null = null;
  if (maus && werkzeug && werkzeug !== 'abriss' && werkzeug !== 'untergrund' && !zug) nein = verbot(werkzeug, ...anker(werkzeug, ...maus), dir);
  $('hinweis').textContent = (v ? `Vorkommen: ${vorkommenName(v)}. ` : '') + (nein && !b ? nein : grundhinweis);
  karte.zeigeUnter(untergrundAn || werkzeug === 'untergrund', b?.art === 'untergrund' ? b.id : 0);
  if (!maus) return karte.vorschau([]);
  const [x, y] = maus;
  if (werkzeug === 'abriss') return karte.vorschau([], [], b && b.p === 0 && b.art !== 'vortex' ? b : null);
  if (!werkzeug) return karte.vorschau([], [], null, b?.art === 'posten' ? [b.x + 1, b.y + 1] : null);
  if (werkzeug === 'band' && zug) return karte.vorschau(bandPlan().map((s): Geist => ({ art: 'band', ...s })));
  if (werkzeug === 'untergrund') {
    if (!einstieg) return karte.vorschau([{ art: 'untergrund', x, y, dir, ok: !b, einstieg: true }]);
    const weg = grabung(x, y);
    return karte.vorschau(
      [{ art: 'untergrund', x: einstieg[0], y: einstieg[1], dir, ok: true, einstieg: true }, { art: 'untergrund', x, y, dir, ok: !!weg, einstieg: false }],
      weg ?? [],
    );
  }
  const [ax, ay] = anker(werkzeug, x, y);
  karte.vorschau([{ art: werkzeug, x: ax, y: ay, dir, ok: darf(werkzeug, ax, ay, dir) }], [], null, werkzeug === 'posten' ? [x, y] : null);
}

function waehle(w: Werkzeug) {
  werkzeug = w === werkzeug ? null : w;
  zug = einstieg = null;
  for (const k of $('werkzeuge').children) k.classList.toggle('an', (k as HTMLElement).dataset.w === werkzeug);
  grundhinweis = werkzeug === 'abriss' ? 'Klicken oder ziehen reißt ab.' : werkzeug ? ERKLAERUNG[werkzeug] : 'Ziehen verschiebt die Karte, Mausrad zoomt. Gebäude anklicken zeigt Details.';
  vorschau();
}

function feldVon(e: PointerEvent): [number, number] {
  const r = karte.app.canvas.getBoundingClientRect(), w = karte.welt;
  return [Math.floor((e.clientX - r.left - w.x) / w.scale.x / T), Math.floor((e.clientY - r.top - w.y) / w.scale.y / T)];
}

function zeiger() {
  const c = karte.app.canvas;
  c.addEventListener('contextmenu', (e) => e.preventDefault());
  c.addEventListener('pointerdown', (e) => {
    c.setPointerCapture(e.pointerId);
    maus = feldVon(e);
    const [x, y] = maus;
    if (e.button === 2) {
      if (zug || einstieg) zug = einstieg = null;
      else abreissen = true, abriss(x, y);
    } else if (e.button === 1 || !werkzeug) {
      schieben = { x: e.clientX, y: e.clientY };
      infoId = bei(x, y)?.id ?? 0;
      sende({ t: 'info', id: infoId });
      if (!infoId) zeigeInfo(null);
      const ziel = bei(x, y);
      if (e.button === 0 && ziel?.art === 'vortex' && ziel.p === 0) $('forschung').hidden = false;
    } else if (werkzeug === 'abriss') abreissen = true, abriss(x, y);
    else if (werkzeug === 'band') zug = { x, y, xZuerst: null };
    else if (werkzeug === 'untergrund') {
      if (!einstieg) { if (inKarte(x, y) && !bei(x, y)) einstieg = [x, y]; }
      else if (grabung(x, y)) {
        sende({ t: 'befehl', c: { t: 'dig', p: 0, x0: einstieg[0], y0: einstieg[1], x1: x, y1: y, dir } });
        einstieg = null;
      }
    } else if (darf(werkzeug, ...anker(werkzeug, x, y), dir)) setze(werkzeug, ...anker(werkzeug, x, y));
    vorschau();
  });
  c.addEventListener('pointermove', (e) => {
    if (schieben) {
      karte.welt.x += e.clientX - schieben.x;
      karte.welt.y += e.clientY - schieben.y;
      schieben = { x: e.clientX, y: e.clientY };
      return;
    }
    const neu = feldVon(e);
    if (maus && neu[0] === maus[0] && neu[1] === maus[1]) return;
    maus = neu;
    // die erste Bewegung des Zugs legt fest, welches gerade Stück zuerst kommt
    if (zug && zug.xZuerst === null) zug.xZuerst = Math.abs(maus[0] - zug.x) >= Math.abs(maus[1] - zug.y);
    if (abreissen) abriss(...maus);
    vorschau();
  });
  const ende = (e: PointerEvent) => {
    if (zug) {
      maus = feldVon(e);
      for (const s of bandPlan()) if (s.ok) sende({ t: 'befehl', c: { t: 'place', p: 0, art: 'band', x: s.x, y: s.y, dir: s.dir } });
      zug = null;
    }
    abreissen = false;
    schieben = null;
    vorschau();
  };
  c.addEventListener('pointerup', ende);
  c.addEventListener('pointercancel', () => { zug = null; abreissen = false; schieben = null; });
  c.addEventListener('pointerleave', () => { if (!zug) { maus = null; vorschau(); } });
  c.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = c.getBoundingClientRect();
    zoome(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
}

function setzeTempo(v: number) {
  tempo = v;
  sende({ t: 'tempo', v });
  for (const k of document.querySelectorAll<HTMLElement>('[data-tempo]')) k.classList.toggle('an', +k.dataset.tempo! === v);
}

function taste(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  const w = WERKZEUGE.find(([, t]) => t.toLowerCase() === k);
  if (w) waehle(w[0]);
  else if (k === 't') $('forschung').hidden = !$('forschung').hidden;
  else if (k === 'r') { dir = (dir + (e.shiftKey ? 3 : 1)) % 4; vorschau(); zeigeRichtung(); }
  else if (k === 'escape') { $('forschung').hidden = true; if (zug || einstieg) zug = einstieg = null; else waehle(null); infoId = 0; zeigeInfo(null); sende({ t: 'info', id: 0 }); vorschau(); }
  else if (k === 'u') { untergrundAn = !untergrundAn; $('unterknopf').classList.toggle('an', untergrundAn); vorschau(); }
  else if (k === 'f') einpassen(true);
  else if (k === 'p' || k === ' ') { e.preventDefault(); setzeTempo(tempo ? 0 : 1); }
  else {
    const s: Record<string, number> = { a: 0, arrowleft: 0, d: 2, arrowright: 2, w: 1, arrowup: 1, s: 3, arrowdown: 3 };
    if (k in s) { karte.welt.x += DX[s[k]] * 90; karte.welt.y += DY[s[k]] * 90; }
  }
}

// ---------- Anzeigen ----------
const bild = (ware: number, g = 20) => (ware ? warenBild(ware, g) : '<i class="leer"></i>');
const zeigeRichtung = () => ($('richtung').textContent = `Richtung ${['→', '↓', '←', '↑'][dir]}`);

let infoText = '';
function zeigeInfo(i: InfoBild | null) {
  info = i;
  const el = $('info');
  el.hidden = !info;
  if (!info) return void (infoText = el.innerHTML = '');
  const l = lageText(info);
  const zeile = (name: string, wert: string) => `<div class="kv"><span>${name}</span><b>${wert}</b></div>`;
  const ware = (w: number) => `${bild(w, 22)} <code>${w ? warenName(w) : '–'}</code>`;
  let teile = `<h3>${NAMEN[info.art]}</h3><p>${ERKLAERUNG[info.art]}</p>`;
  if (istMaschine(info.art)) {
    for (let k = 0; k < eingaenge(info.art); k++) teile += zeile(eingaenge(info.art) > 1 ? `Wartet ${k ? 'rechts' : 'links'}` : 'Wartet am Eingang', ware(info.ein[k]));
    info.arbeit.forEach((w) => (teile += zeile('In Arbeit', ware(w))));
    info.aus.forEach((w, k) => w && (teile += zeile(info!.art === 'zerschneider' ? `Fertig ${k ? 'rechts' : 'links'}` : 'Fertig', ware(w))));
    if (info.art === 'extraktor') teile += zeile('Vorkommen', ware(info.vorkommen));
    teile += `<div class="balken"><i style="width:${Math.round(info.anteil * 100)}%"></i></div>`;
    teile += zeile('Auslastung (30 s)', `${info.auslastung} %`);
  } else if (info.ware) teile += zeile('Auf dem Feld', ware(info.ware));
  if (info.art === 'untergrund') teile += zeile('Unter der Erde', `${info.unterwegs} Stück`);
  teile += `<p class="${l.warnung ? 'warn' : ''}">${l.text}</p>`;
  if (teile !== infoText) el.innerHTML = infoText = teile;
}

let forschText = '';
function zeigeForschung() {
  const t = JSON.stringify(stand);
  if (t === forschText) return;
  forschText = t;
  $('guthaben').textContent = String(Math.floor(stand.punkte));
  for (const { was, wirkung } of FORSCHUNGEN) {
    const n = stand.forschung[was], kosten = FORSCHUNG[was][n];
    $(`w-${was}`).textContent = `${wirkung(n)} · Schritt ${n}/${FORSCHUNG[was].length}`;
    const k = $(`k-${was}`) as HTMLButtonElement;
    k.textContent = kosten === undefined ? 'fertig' : `${kosten} Punkte`;
    k.disabled = kosten === undefined || stand.punkte < kosten;
  }
  // Marke am Knopf, sobald etwas bezahlbar ist
  $('forschknopf').classList.toggle('bezahlbar', FORSCHUNGEN.some(({ was }) => stand.punkte >= (FORSCHUNG[was][stand.forschung[was]] ?? Infinity)));
  for (const k of $('werkzeuge').querySelectorAll<HTMLElement>('button')) {
    const art = k.dataset.w as Art;
    k.classList.toggle('gesperrt', !lasttest() && (AB_STUFE[art] ?? 1) > stand.stufe);
    if (art === 'posten') k.querySelector('span')!.textContent = `Frontposten ${stand.posten}/${1 + stand.forschung.posten}`;
  }
  $('ziele').querySelectorAll('button').forEach((k, i) => k.classList.toggle('gesperrt', i >= stand.stufe));
}

let zielText = '';
function zeigeZiele(punkte: number, geliefert: number[]) {
  const t = `${punkte}|${geliefert}`;
  if (t === zielText) return;
  zielText = t;
  $('punkte').textContent = String(punkte);
  geliefert.forEach((n, i) => ($(`anzahl${i}`).textContent = String(n)));
}

function baueLeisten() {
  $('ziele').innerHTML = STUFEN.map((s, i) => `<button data-stufe="${i}" title="Stufe ${i + 1}: ${s.form}">${warenBild(parse(s.form), 30)}<span>Stufe ${i + 1}<b id="anzahl${i}">0</b></span></button>`).join('');
  for (const k of $('ziele').querySelectorAll<HTMLElement>('button'))
    k.addEventListener('click', () => {
      const i = +k.dataset.stufe!;
      $('hinweis').textContent = grundhinweis = `Stufe ${i + 1} (${STUFEN[i].punkte} Punkte je Stück): ${REZEPTE[i]}`;
    });
  $('werkzeuge').innerHTML = WERKZEUGE.map(([w, t, n]) => {
    const symbol = w === 'abriss' ? '<em>✕</em>' : `<img alt="" src="${bauBild(w!).toDataURL()}">`;
    return `<button data-w="${w}" title="${n} (Taste ${t})">${symbol}<span>${n}</span><kbd>${t}</kbd></button>`;
  }).join('');
  for (const k of $('werkzeuge').querySelectorAll<HTMLElement>('button')) k.addEventListener('click', () => waehle(k.dataset.w as Werkzeug));
  for (const k of document.querySelectorAll<HTMLElement>('[data-tempo]')) k.addEventListener('click', () => setzeTempo(+k.dataset.tempo!));
  $('drehen').addEventListener('click', () => { dir = (dir + 1) % 4; zeigeRichtung(); vorschau(); });
  $('unterknopf').addEventListener('click', () => { untergrundAn = !untergrundAn; $('unterknopf').classList.toggle('an', untergrundAn); vorschau(); });
  $('ganz').addEventListener('click', () => einpassen(true));
  $('neustart').addEventListener('click', () => { if (confirm('Neu beginnen? Alles Gebaute geht verloren.')) starte(); });
  $('forschung-liste').innerHTML = FORSCHUNGEN.map(({ was, name }) => `<div><span><b>${name}</b><small id="w-${was}"></small></span><button id="k-${was}" data-was="${was}"></button></div>`).join('');
  for (const k of $('forschung-liste').querySelectorAll<HTMLElement>('button')) k.addEventListener('click', () => sende({ t: 'befehl', c: { t: 'research', p: 0, was: k.dataset.was as Forschung } }));
  $('forschknopf').addEventListener('click', () => ($('forschung').hidden = !$('forschung').hidden));
  $('forschzu').addEventListener('click', () => ($('forschung').hidden = true));
  $('nochmal').addEventListener('click', () => starte());
  $('ansehen').addEventListener('click', () => ($('ende').hidden = true));
  $('hilfeknopf').addEventListener('click', () => ($('hilfe').hidden = false));
  $('hilfezu').addEventListener('click', () => ($('hilfe').hidden = true));
  $('rezepte').innerHTML = REZEPTE.map((r, i) => `<li>${warenBild(parse(STUFEN[i].form), 26)} <span>${r}</span></li>`).join('');
}

// ---------- Start ----------
const lasttest = () => location.hash.includes('lasttest');
function starte() {
  infoId = 0;
  zeigeInfo(null);
  zug = einstieg = null;
  sende({ t: 'neu', lasttest: lasttest() });
  beendet = false;
  $('ende').hidden = $('forschung').hidden = true;
  setzeTempo(1);
}

worker.onmessage = (e: MessageEvent<VonWorker>) => {
  const m = e.data;
  if (m.t === 'karte') karte.setzeKarte(m.vorkommen);
  else if (m.t === 'bauten') { karte.setzeBauten(m.liste); vorschau(); }
  else {
    karte.setzeStand(m.waren, m.takt, m.tempo, m.lagen);
    karte.setzeLand(m.herr, m.wert);
    karte.setzeWarnungen(m.warnungen);
    zeigeZiele(m.punkte, m.geliefert);
    const geaendert = m.stufe !== stand.stufe || m.posten !== stand.posten;
    stand = { stufe: m.stufe, posten: m.posten, punkte: m.punkte, forschung: m.forschung };
    zeigeForschung();
    if (geaendert) vorschau();
    const s = Math.floor(m.tick / 20);
    $('zeit').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} / ${GEBIET.zeitlimit / 20 / 60}:00`;
    const zonen = [1, 2].map((p) => m.herr.filter((h) => h === p).length);
    ($('anteil0') as HTMLElement).style.width = `${(100 * zonen[0]) / m.herr.length}%`;
    ($('anteil1') as HTMLElement).style.width = `${(100 * zonen[1]) / m.herr.length}%`;
    $('anteil').title = `Gebiet: du ${zonen[0]} Zonen, Gegner ${zonen[1]}`;
    if (m.sieger >= 0 && !beendet) {
      beendet = true;
      $('endtitel').textContent = m.sieger === 0 ? 'Gewonnen' : m.sieger === 1 ? 'Verloren' : 'Unentschieden';
      $('endtext').textContent = m.grund === 'vortex'
        ? (m.sieger === 0 ? 'Du hast den gegnerischen Vortex übernommen.' : 'Dein Vortex ist gefallen.')
        : `Zeit abgelaufen. Gebiet: du ${zonen[0]} Zonen, Gegner ${zonen[1]}.`;
      $('ende').hidden = false;
    }
    if (infoId) zeigeInfo(m.info);
  }
};

async function neueVersion() {
  try {
    const r = await fetch(`../version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (r.ok && (await r.json()).build !== __BUILD__) $('neueversion').hidden = false;
  } catch { /* offline: später noch einmal */ }
}

await karte.init($('spiel'));
baueLeisten();
zeiger();
addEventListener('keydown', taste);
// Erst die Fläche an die gefüllten Leisten anpassen, sonst sitzt der erste Ausschnitt daneben
karte.app.resize();
einpassen(false);
waehle(null);
zeigeRichtung();
starte();
if (lasttest()) einpassen(true);
addEventListener('hashchange', () => location.reload());
$('neuladen').addEventListener('click', () => location.reload());
if (!import.meta.env.DEV) setInterval(neueVersion, 60000);

// Bilder je Sekunde: für die Abnahme (mindestens 50 mit 2.000 Bändern, Adresse mit #lasttest)
setInterval(() => ($('bps').textContent = `${Math.round(karte.app.ticker.FPS)} Bilder/s`), 500);
