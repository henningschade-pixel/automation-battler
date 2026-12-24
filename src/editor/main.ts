// Map-Designer: zeichnet eigene Karten. Format, Symmetrie und Prüfung stehen in sim/landkarte.ts.
import '@fontsource-variable/figtree';
import '@fontsource-variable/fredoka';
import '../stil.css';
import './editor.css';
import { GEBIET, KARTEN_GRENZEN } from '../config';
import { warenBild } from '../ansicht/formbild';
import { ladeKarten, loescheKarte, speichereKarte, waehleKarte } from '../karten';
import {
  imStartgebiet, kopie, Landkarte, LEER, LOCH, maengel, male, NAME_VON, neueKarte, neueMasse, partner, pruefeKarte, setzeTurm, setzeVortex, spiegleNeu,
  standardVorlage, Symmetrie, VORKOMMEN, Zeichen,
} from '../sim/landkarte';
import { KLASSISCH, vorkommenWare } from '../sim/satz';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const eingabe = (id: string) => $<HTMLInputElement>(id);
const cv = $<HTMLCanvasElement>('karte'), c = cv.getContext('2d')!;
const ENTWURF = 'neu-entwurf';
const ZEICHEN = Object.keys(VORKOMMEN) as Zeichen[];
const FARBE: Partial<Record<Zeichen, string>> = { r: '#f0444f', g: '#6ee75a', b: '#3d7bff' };
const BLAU = '#3aa0ff', ROT = '#ff5b45';

type Werkzeug = Zeichen | typeof LOCH | typeof LEER | 'blau0' | 'rot1' | 'turm';
let werkzeug: Werkzeug = 'K';
let pinsel = 3;
let k: Landkarte = entwurf() ?? standardVorlage();
const zurueck: Landkarte[] = []; // Stände zum Zurücknehmen
let maus: [number, number] | null = null;
let malt: string | null = null; // Zeichen des laufenden Strichs
let schiebt: { x: number; y: number } | null = null;
let blick = { x: 0, y: 0, z: 10 }; // Lage und Bildpunkte je Feld

function entwurf(): Landkarte | null {
  try {
    return pruefeKarte(JSON.parse(localStorage.getItem(ENTWURF) ?? 'null'));
  } catch {
    return null;
  }
}

const symbole = new Map(ZEICHEN.map((z) => {
  const img = new Image();
  img.src = `data:image/svg+xml,${encodeURIComponent(warenBild(vorkommenWare(KLASSISCH, VORKOMMEN[z]), 64))}`;
  img.onload = () => zeichne();
  return [z, img] as const;
}));

// ---------- Zeichnen ----------
function zeichne() {
  const r = cv.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) {
    cv.width = Math.round(r.width * dpr);
    cv.height = Math.round(r.height * dpr);
  }
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, r.width, r.height);
  const { x: ox, y: oy, z } = blick, B = k.breite, H = k.hoehe;
  c.translate(ox, oy);
  c.fillStyle = '#191f38';
  c.fillRect(0, 0, B * z, H * z);
  // Startgebiete
  for (let p = 0; p < 2; p++) {
    c.fillStyle = p ? '#ff5b4526' : '#3aa0ff26';
    for (let y = 0; y < H; y += GEBIET.zone)
      for (let x = 0; x < B; x += GEBIET.zone) if (imStartgebiet(k, p, x, y)) c.fillRect(x * z, y * z, GEBIET.zone * z, GEBIET.zone * z);
  }
  for (let f = 0; f < k.felder.length; f++) {
    const was = k.felder[f];
    if (was === LEER) continue;
    const x = (f % B) * z, y = Math.floor(f / B) * z;
    if (was === LOCH) {
      c.fillStyle = '#030405';
      c.fillRect(x, y, z, z);
      c.fillStyle = '#4a5663';
      if (k.felder[f - B] !== LOCH) c.fillRect(x, y, z, Math.max(1, z * 0.22));
      continue;
    }
    c.fillStyle = `${FARBE[was as Zeichen] ?? '#c3cad3'}55`;
    c.fillRect(x + 0.5, y + 0.5, z - 1, z - 1);
    const s = symbole.get(was as Zeichen)!;
    if (s.complete && z >= 5) c.drawImage(s, x + z * 0.12, y + z * 0.12, z * 0.76, z * 0.76);
  }
  // Raster, Zonen kräftiger
  for (const [schritt, farbe] of [[1, '#262e4d'], [GEBIET.zone, '#333d66']] as const) {
    if (schritt === 1 && z < 6) continue;
    c.strokeStyle = farbe;
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 0; x <= B; x += schritt) { c.moveTo(x * z, 0); c.lineTo(x * z, H * z); }
    for (let y = 0; y <= H; y += schritt) { c.moveTo(0, y * z); c.lineTo(B * z, y * z); }
    c.stroke();
  }
  // Spiegelachsen
  c.strokeStyle = '#ffc84599';
  c.lineWidth = 1.5;
  c.setLineDash([6, 6]);
  c.beginPath();
  if (k.symmetrie === 'links') { c.moveTo((B * z) / 2, 0); c.lineTo((B * z) / 2, H * z); }
  if (k.symmetrie === 'oben') { c.moveTo(0, (H * z) / 2); c.lineTo(B * z, (H * z) / 2); }
  c.stroke();
  c.setLineDash([]);
  if (k.symmetrie === 'dreh') {
    c.beginPath();
    c.arc((B * z) / 2, (H * z) / 2, Math.max(4, z * 0.7), 0, Math.PI * 2);
    c.stroke();
  }
  k.vortex.forEach(([x, y], p) => maleVortex(x * z, y * z, z, p ? ROT : BLAU, 1));
  for (const [x, y] of k.tuerme ?? []) maleTurm(x * z, y * z, z, 1);
  if (maus && !schiebt) zeigeMaus(...maus);
}

function maleVortex(x: number, y: number, z: number, farbe: string, deckung: number) {
  c.globalAlpha = deckung;
  c.fillStyle = farbe;
  c.fillRect(x, y, 3 * z, 3 * z);
  c.strokeStyle = '#0b0e12';
  c.lineWidth = Math.max(1, z * 0.22);
  for (const [r, a] of [[1.15, 0], [0.75, 2], [0.35, 4]]) {
    c.beginPath();
    c.arc(x + 1.5 * z, y + 1.5 * z, r * z, a, a + 4.3);
    c.stroke();
  }
  c.globalAlpha = 1;
}

function maleTurm(x: number, y: number, z: number, deckung: number) {
  const s = GEBIET.zone * z;
  c.globalAlpha = deckung;
  c.fillStyle = '#2b3353';
  c.fillRect(x, y, s, s);
  c.strokeStyle = '#c3cad3';
  c.lineWidth = Math.max(1, z * 0.2);
  c.strokeRect(x, y, s, s);
  c.fillStyle = '#c3cad3';
  c.beginPath();
  for (const [a, b] of [[0.25, 0.22], [0.75, 0.22], [0.75, 0.55], [0.5, 0.82], [0.25, 0.55]]) c.lineTo(x + a * s, y + b * s);
  c.fill();
  c.globalAlpha = 1;
}

/** wo der nächste Klick wirkt, samt Gegenstück */
function zeigeMaus(x: number, y: number) {
  const z = blick.z;
  if (werkzeug === 'blau0' || werkzeug === 'rot1') {
    const p = werkzeug === 'rot1' ? 1 : 0, probe = kopie(k);
    setzeVortex(probe, p, x - 1, y - 1);
    probe.vortex.forEach(([a, b], q) => (q === p || k.symmetrie !== 'keine') && maleVortex(a * z, b * z, z, q ? ROT : BLAU, 0.45));
    return;
  }
  if (werkzeug === 'turm') {
    const probe = kopie(k);
    probe.tuerme = [];
    setzeTurm(probe, x, y);
    probe.tuerme.forEach(([a, b]) => maleTurm(a * z, b * z, z, 0.45));
    return;
  }
  const halb = Math.floor((pinsel - 1) / 2), ecke: [number, number] = [x - halb, y - halb];
  c.strokeStyle = '#ffffff';
  c.lineWidth = 2;
  c.strokeRect(ecke[0] * z, ecke[1] * z, pinsel * z, pinsel * z);
  const gegen = partner(k, ...ecke, pinsel);
  if (gegen) {
    c.strokeStyle = '#ffffff88';
    c.strokeRect(gegen[0] * z, gegen[1] * z, pinsel * z, pinsel * z);
  }
}

function einpassen() {
  const r = cv.getBoundingClientRect();
  const z = Math.max(2, Math.min((r.width - 24) / k.breite, (r.height - 60) / k.hoehe));
  blick = { z, x: (r.width - k.breite * z) / 2, y: (r.height - 40 - k.hoehe * z) / 2 + 10 };
  zeichne();
}

// ---------- Ändern ----------
function merke() {
  zurueck.push(kopie(k));
  if (zurueck.length > 100) zurueck.shift();
}

/** nach jeder Änderung: Entwurf sichern, Felder, Mängel und Bild neu */
function geaendert() {
  try {
    localStorage.setItem(ENTWURF, JSON.stringify(k));
  } catch { /* ohne Zwischenstand */ }
  zeige();
}

function zeige() {
  if (document.activeElement !== $('name')) eingabe('name').value = k.name;
  eingabe('breite').value = String(k.breite);
  eingabe('hoehe').value = String(k.hoehe);
  $<HTMLSelectElement>('symmetrie').value = k.symmetrie;
  eingabe('auslosen').checked = k.auslosen;
  // während des Strichs nicht: die Prüfung läuft über die ganze Karte
  if (!malt) $('maengel').replaceChildren(...maengel(k).map((m) => Object.assign(document.createElement('li'), { textContent: m })));
  zeichne();
}

/** eine ganz andere Karte: neu, geöffnet, aus Datei */
function uebernimm(neu: Landkarte) {
  merke();
  k = neu;
  meldung('');
  geaendert();
  einpassen();
}
const meldung = (t: string) => ($('meldung').textContent = t);

function nimmZurueck() {
  const alt = zurueck.pop();
  if (!alt) return;
  const andereGroesse = alt.breite !== k.breite || alt.hoehe !== k.hoehe;
  k = alt;
  geaendert();
  if (andereGroesse) einpassen();
}

// ---------- Eingabe ----------
function feldVon(e: PointerEvent | WheelEvent): [number, number] {
  const r = cv.getBoundingClientRect();
  return [Math.floor((e.clientX - r.left - blick.x) / blick.z), Math.floor((e.clientY - r.top - blick.y) / blick.z)];
}
const inKarte = ([x, y]: [number, number]) => x >= 0 && y >= 0 && x < k.breite && y < k.hoehe;

/** Strich von a nach b ohne Lücken */
function strich(a: [number, number], b: [number, number]) {
  const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1);
  for (let i = 0; i <= n; i++) male(k, Math.round(a[0] + ((b[0] - a[0]) * i) / n), Math.round(a[1] + ((b[1] - a[1]) * i) / n), malt!, pinsel);
  geaendert();
}

cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  cv.setPointerCapture(e.pointerId);
  (document.activeElement as HTMLElement | null)?.blur();
  maus = feldVon(e);
  if (e.button === 1) { e.preventDefault(); schiebt = { x: e.clientX, y: e.clientY }; return; }
  if (e.button !== 0 && e.button !== 2) return;
  if (e.button === 0 && (werkzeug === 'blau0' || werkzeug === 'rot1')) {
    if (!inKarte(maus)) return;
    merke();
    setzeVortex(k, werkzeug === 'rot1' ? 1 : 0, maus[0] - 1, maus[1] - 1);
    return geaendert();
  }
  if (e.button === 0 && werkzeug === 'turm') {
    if (!inKarte(maus)) return;
    merke();
    setzeTurm(k, ...maus);
    return geaendert();
  }
  merke();
  malt = e.button === 2 || werkzeug === 'turm' ? LEER : werkzeug;
  strich(maus, maus);
});
cv.addEventListener('pointermove', (e) => {
  if (schiebt) {
    blick.x += e.clientX - schiebt.x;
    blick.y += e.clientY - schiebt.y;
    schiebt = { x: e.clientX, y: e.clientY };
    return zeichne();
  }
  const neu = feldVon(e), alt = maus;
  if (alt && neu[0] === alt[0] && neu[1] === alt[1]) return;
  maus = neu;
  $('lage').textContent = inKarte(neu) ? `Feld ${neu[0] + 1}, ${neu[1] + 1}` : '';
  if (malt && alt) strich(alt, neu);
  else zeichne();
});
const ende = () => {
  schiebt = null;
  if (!malt) return;
  malt = null;
  zeige();
};
cv.addEventListener('pointerup', ende);
cv.addEventListener('pointercancel', ende);
cv.addEventListener('pointerleave', () => { if (!malt && !schiebt) { maus = null; zeichne(); } });
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const z = Math.max(2, Math.min(60, blick.z * Math.exp(-e.deltaY * 0.0015))), f = z / blick.z;
  blick = { z, x: x - (x - blick.x) * f, y: y - (y - blick.y) * f };
  zeichne();
}, { passive: false });
addEventListener('keydown', (e: KeyboardEvent) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); nimmZurueck(); }
  else if (e.key.toLowerCase() === 'f') einpassen();
});

// ---------- Leiste ----------
const WERKZEUGE: [Werkzeug, string, string][] = [
  ...ZEICHEN.map((z): [Werkzeug, string, string] => [z, NAME_VON[z], `<img alt="" src="data:image/svg+xml,${encodeURIComponent(warenBild(vorkommenWare(KLASSISCH, VORKOMMEN[z]), 26))}">`]),
  [LOCH, 'Loch', '<i style="background:#030405;border-top:6px solid #4a5663"></i>'],
  [LEER, 'Radierer', '<i style="border:2px dashed var(--leise)"></i>'],
  ['turm', 'Turm', '<i style="background:#c3cad3;border-radius:3px 3px 50% 50%"></i>'],
  ['blau0', 'Vortex Blau', `<i style="background:${BLAU};border-radius:50%"></i>`],
  ['rot1', 'Vortex Rot', `<i style="background:${ROT};border-radius:50%"></i>`],
];
function knoepfe<T extends string | number>(el: HTMLElement, werte: [T, string][], gewaehlt: () => T, waehle: (w: T) => void) {
  const zeigeWahl = () => [...el.children].forEach((b, i) => {
    b.classList.toggle('an', werte[i][0] === gewaehlt());
    b.setAttribute('aria-pressed', String(werte[i][0] === gewaehlt()));
  });
  el.replaceChildren(...werte.map(([w, html]) => {
    const b = document.createElement('button');
    b.innerHTML = html;
    b.addEventListener('click', () => { waehle(w); zeigeWahl(); });
    return b;
  }));
  zeigeWahl();
}
knoepfe($('werkzeug'), WERKZEUGE.map(([w, n, bild]) => [w, `${bild}<span>${n}</span>`]), () => werkzeug, (w) => (werkzeug = w));
knoepfe($('pinsel'), [1, 3, 5, 7].map((n): [number, string] => [n, String(n)]), () => pinsel, (n) => (pinsel = n));

eingabe('name').addEventListener('input', (e) => { k.name = (e.target as HTMLInputElement).value; geaendert(); });
for (const id of ['breite', 'hoehe'] as const) {
  const g = KARTEN_GRENZEN[id];
  Object.assign(eingabe(id), { min: g.von, max: g.bis });
  eingabe(id).addEventListener('change', () => {
    const wert = +eingabe(id).value || k[id];
    merke();
    k = neueMasse(k, id === 'breite' ? wert : k.breite, id === 'hoehe' ? wert : k.hoehe);
    geaendert();
    einpassen();
  });
}
$('symmetrie').addEventListener('change', (e) => {
  merke();
  k.symmetrie = (e.target as HTMLSelectElement).value as Symmetrie;
  spiegleNeu(k);
  if (k.symmetrie !== 'keine') meldung('Die Hälfte mit dem blauen Vortex wurde auf die andere übertragen (Strg+Z nimmt es zurück).');
  geaendert();
});
$('auslosen').addEventListener('change', () => { merke(); k.auslosen = eingabe('auslosen').checked; geaendert(); });

let offenerName = k.name; // unter diesem Namen darf ohne Rückfrage überschrieben werden
function liste() {
  const karten = ladeKarten();
  $('gespeichert').replaceChildren(...(karten.length ? karten.map((a) => new Option(a.name, a.name, false, a.name === k.name)) : [new Option('noch keine gespeichert', '')]));
  $<HTMLButtonElement>('laden').disabled = $<HTMLButtonElement>('loeschen').disabled = !karten.length;
}
function speichere(): boolean {
  k.name = k.name.trim();
  if (!k.name) { meldung('Gib der Karte zuerst einen Namen.'); eingabe('name').focus(); return false; }
  if (k.name !== offenerName && ladeKarten().some((a) => a.name === k.name) && !confirm(`„${k.name}“ gibt es schon. Überschreiben?`)) return false;
  if (!speichereKarte(k)) { meldung('Der Browser lässt das Speichern nicht zu. Sichere die Karte als Datei.'); return false; }
  offenerName = k.name;
  geaendert();
  liste();
  meldung(`„${k.name}“ gespeichert.`);
  return true;
}
$('speichern').addEventListener('click', speichere);
$('spielen').addEventListener('click', () => {
  const fehler = maengel(k);
  if (fehler.length) return void meldung('Noch nicht spielbar, siehe oben.');
  if (!speichere()) return;
  waehleKarte(k.name);
  location.href = './';
});
$('laden').addEventListener('click', () => {
  const a = ladeKarten().find((a) => a.name === $<HTMLSelectElement>('gespeichert').value);
  if (a) { offenerName = a.name; uebernimm(a); }
});
$('loeschen').addEventListener('click', () => {
  const name = $<HTMLSelectElement>('gespeichert').value;
  if (!name || !confirm(`Karte „${name}“ löschen?`)) return;
  loescheKarte(name);
  liste();
  meldung(`„${name}“ gelöscht.`);
});
$('neu').addEventListener('click', () => { offenerName = ''; uebernimm(neueKarte('Neue Karte', k.breite, k.hoehe, k.symmetrie)); });
$('vorlage').addEventListener('click', () => { offenerName = ''; uebernimm(standardVorlage()); });
$('export').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(k)], { type: 'application/json' }));
  a.download = `${k.name.replace(/[^\p{L}\p{N} _-]/gu, '') || 'karte'}.karte.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('import').addEventListener('click', () => eingabe('datei').click());
eingabe('datei').addEventListener('change', async () => {
  const datei = eingabe('datei').files?.[0];
  eingabe('datei').value = '';
  if (!datei) return;
  let a: Landkarte | null = null;
  try {
    a = pruefeKarte(JSON.parse(await datei.text()));
  } catch { /* kein JSON */ }
  if (!a) return void meldung('Das ist keine Kartendatei.');
  offenerName = '';
  uebernimm(a);
  meldung(`„${a.name}“ geöffnet. Zum Spielen noch speichern.`);
});

liste();
new ResizeObserver(() => einpassen()).observe($('flaeche'));
zeige();
