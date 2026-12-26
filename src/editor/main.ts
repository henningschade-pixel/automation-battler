// Map-Designer: zeichnet eigene Karten. Format, Symmetrie und Prüfung stehen in sim/landkarte.ts.
import '@fontsource-variable/figtree';
import '@fontsource-variable/fredoka';
import '../stil.css';
import './editor.css';
import { GEBIET, KARTEN_GRENZEN, SIEG } from '../config';
import { leseSieg } from '../ansicht/menue';
import { warenBild } from '../ansicht/formbild';
import { ladeKarten, loescheKarte, MITGELIEFERT, speichereKarte, Vortexe, waehleKarte } from '../karten';
import { MISCH_ARTEN, MISCH_STANDARD, MischArt, MISCHZEICHEN, Mischzeichen } from '../sim/misch';
import { parse } from '../sim/formen';
import { STANDARDKARTEN } from '../sim/vorlagen';
import {
  gegenstuecke, imStartgebiet, kopie, Landkarte, LEER, LOCH, maengel, male, mitVortexen, NAME_VON, neueKarte, neueMasse, pruefeKarte, setzePunkt, setzeTurm, setzeVortex,
  spiegleNeu, standardVorlage, Symmetrie, VORKOMMEN, vortexName, Zeichen,
} from '../sim/landkarte';
import { KLASSISCH, vorkommenWare } from '../sim/satz';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const eingabe = (id: string) => $<HTMLInputElement>(id);
const cv = $<HTMLCanvasElement>('karte'), c = cv.getContext('2d')!;
const ENTWURF = 'neu-entwurf';
const ZEICHEN = Object.keys(VORKOMMEN) as Zeichen[];
const FARBE: Partial<Record<Zeichen, string>> = { r: '#f0444f', g: '#ffd93d', b: '#3d7bff' };
const BLAU = '#3aa0ff', ROT = '#ff5b45';

type Werkzeug = Zeichen | Mischzeichen | typeof LOCH | typeof LEER | 'turm' | 'punkt' | `vortex${number}`;
let werkzeug: Werkzeug = 'K';
let pinsel = 3;
let werkzeugeStand = ''; // für diese Vortexe und Mischfelder steht die Werkzeugleiste
let k: Landkarte = entwurf() ?? standardVorlage();
const zurueck: Landkarte[] = []; // Stände zum Zurücknehmen
let maus: [number, number] | null = null;
let malt: string | null = null; // Zeichen des laufenden Strichs
let schiebt: { x: number; y: number } | null = null;
let blick = { x: 0, y: 0, z: 10 }; // Lage und Bildpunkte je Feld

const vortexVon = (w: Werkzeug) => (w.startsWith('vortex') ? +w.slice(6) : -1);
const istRot = (p: number) => p >= k.vortex.length / 2;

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

const istMisch = (z: string): z is Mischzeichen => (MISCHZEICHEN as readonly string[]).includes(z);
const mischArten = () => k.misch ?? MISCH_STANDARD;
/** ein Beispiel dafür, was in einem Mischfeld liegen kann */
function mischBild(art: MischArt, px: number) {
  const beispiel = { KQ: 'CuRuCuRu', 'KQ-': 'CuRu--Cu', 'K-': 'Cu--Cu--', 'Q-': 'Ru--Ru--' }[art];
  return `data:image/svg+xml,${encodeURIComponent(warenBild(parse(beispiel), px))}`;
}
const mischSymbole = new Map(MISCH_ARTEN.map((art) => {
  const img = new Image();
  img.src = mischBild(art, 64);
  img.onload = () => zeichne();
  return [art, img] as const;
}));

/** je Mischfeld, welche Elemente verbunden werden dürfen; mindestens zwei, sonst gibt es nichts zu mischen */
function baueMisch() {
  $('misch').replaceChildren(...MISCHZEICHEN.map((z, i) => {
    const zeile = document.createElement('div');
    zeile.append(Object.assign(document.createElement('b'), { textContent: `Feld ${z}` }));
    for (const [element, name] of [['K', 'Kreis'], ['Q', 'Quadrat'], ['-', 'leer']] as const) {
      const haken = Object.assign(document.createElement('input'), { type: 'checkbox', checked: mischArten()[i].includes(element) });
      haken.addEventListener('change', () => {
        const wahl = ['K', 'Q', '-'].filter((e) => (e === element ? haken.checked : mischArten()[i].includes(e))).join('');
        if (!(MISCH_ARTEN as readonly string[]).includes(wahl)) {
          haken.checked = !haken.checked;
          return void meldung('Ein Mischfeld braucht mindestens zwei der drei.');
        }
        merke();
        k.misch = mischArten().map((alt, j) => (j === i ? (wahl as MischArt) : alt));
        meldung('');
        geaendert();
      });
      const label = document.createElement('label');
      label.append(haken, name);
      zeile.append(label);
    }
    return zeile;
  }));
}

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
  for (let p = 0; p < k.vortex.length; p++) {
    c.fillStyle = istRot(p) ? '#ff5b4526' : '#3aa0ff26';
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
    const s = istMisch(was) ? mischSymbole.get(mischArten()[MISCHZEICHEN.indexOf(was)])! : symbole.get(was as Zeichen)!;
    if (s.complete && z >= 5) c.drawImage(s, x + z * 0.12, y + z * 0.12, z * 0.76, z * 0.76);
    // die Nummer unterscheidet die Mischfelder
    if (istMisch(was) && z >= 9) {
      c.fillStyle = '#ffc845';
      c.font = `bold ${Math.round(z * 0.45)}px sans-serif`;
      c.fillText(was, x + 1, y + z * 0.42);
    }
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
  if (k.symmetrie === 'links' || k.symmetrie === 'kreuz') { c.moveTo((B * z) / 2, 0); c.lineTo((B * z) / 2, H * z); }
  if (k.symmetrie === 'oben' || k.symmetrie === 'kreuz') { c.moveTo(0, (H * z) / 2); c.lineTo(B * z, (H * z) / 2); }
  c.stroke();
  c.setLineDash([]);
  if (k.symmetrie === 'dreh') {
    c.beginPath();
    c.arc((B * z) / 2, (H * z) / 2, Math.max(4, z * 0.7), 0, Math.PI * 2);
    c.stroke();
  }
  k.vortex.forEach(([x, y], p) => maleVortex(x * z, y * z, z, istRot(p) ? ROT : BLAU, 1));
  for (const [x, y] of k.tuerme ?? []) maleTurm(x * z, y * z, z, 1);
  for (const [x, y] of k.punkte ?? []) malePunkt(x * z, y * z, z, 1);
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

function malePunkt(x: number, y: number, z: number, deckung: number) {
  const s = GEBIET.zone * z;
  c.globalAlpha = deckung;
  c.fillStyle = '#2b3353';
  c.strokeStyle = '#ffc845';
  c.lineWidth = Math.max(1, z * 0.2);
  c.beginPath();
  c.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = '#ffc845';
  c.fillRect(x + 0.32 * s, y + 0.18 * s, 0.08 * s, 0.64 * s);
  c.beginPath();
  for (const [a, b] of [[0.4, 0.18], [0.76, 0.32], [0.4, 0.46]]) c.lineTo(x + a * s, y + b * s);
  c.fill();
  c.globalAlpha = 1;
}

/** wo der nächste Klick wirkt, samt Gegenstück */
function zeigeMaus(x: number, y: number) {
  const z = blick.z;
  const p = vortexVon(werkzeug);
  if (p >= 0) {
    const probe = kopie(k);
    setzeVortex(probe, p, x - 1, y - 1);
    // nur, was sich bewegt
    probe.vortex.forEach(([a, b], q) => (q === p || a !== k.vortex[q][0] || b !== k.vortex[q][1]) && maleVortex(a * z, b * z, z, istRot(q) ? ROT : BLAU, 0.45));
    return;
  }
  if (werkzeug === 'turm' || werkzeug === 'punkt') {
    const turm = werkzeug === 'turm', probe = kopie(k);
    probe.tuerme = [];
    probe.punkte = [];
    (turm ? setzeTurm : setzePunkt)(probe, x, y);
    (turm ? probe.tuerme : probe.punkte).forEach(([a, b]) => (turm ? maleTurm : malePunkt)(a * z, b * z, z, 0.45));
    return;
  }
  const halb = Math.floor((pinsel - 1) / 2), ecke: [number, number] = [x - halb, y - halb];
  c.strokeStyle = '#ffffff';
  c.lineWidth = 2;
  c.strokeRect(ecke[0] * z, ecke[1] * z, pinsel * z, pinsel * z);
  for (const gegen of gegenstuecke(k, ...ecke, pinsel)) {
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
  $<HTMLSelectElement>('spieler').value = String(k.vortex.length);
  $<HTMLOptionElement>('kreuz').disabled = k.vortex.length !== 4;
  // die Bilder der Mischfelder folgen ihren Elementen
  const stand = `${k.vortex.length},${mischArten()}`;
  if (stand !== werkzeugeStand) baueWerkzeuge();
  werkzeugeStand = stand;
  baueMisch();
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
  if (e.button === 0 && vortexVon(werkzeug) >= 0) {
    if (!inKarte(maus)) return;
    merke();
    setzeVortex(k, vortexVon(werkzeug), maus[0] - 1, maus[1] - 1);
    return geaendert();
  }
  if (e.button === 0 && (werkzeug === 'turm' || werkzeug === 'punkt')) {
    if (!inKarte(maus)) return;
    merke();
    (werkzeug === 'turm' ? setzeTurm : setzePunkt)(k, ...maus);
    return geaendert();
  }
  merke();
  malt = e.button === 2 || werkzeug === 'turm' || werkzeug === 'punkt' ? LEER : werkzeug;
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
/** die Zeichenwerkzeuge; je Vortex der Karte eines */
function baueWerkzeuge() {
  if (vortexVon(werkzeug) >= k.vortex.length) werkzeug = 'K';
  const werte: [Werkzeug, string, string][] = [
    ...ZEICHEN.map((z): [Werkzeug, string, string] => [z, NAME_VON[z], `<img alt="" src="data:image/svg+xml,${encodeURIComponent(warenBild(vorkommenWare(KLASSISCH, VORKOMMEN[z]), 26))}">`]),
    ...MISCHZEICHEN.map((z, i): [Werkzeug, string, string] => [z, `Mischfeld ${z}`, `<img alt="" src="${mischBild(mischArten()[i], 26)}">`]),
    [LOCH, 'Loch', '<i style="background:#030405;border-top:6px solid #4a5663"></i>'],
    [LEER, 'Radierer', '<i style="border:2px dashed var(--leise)"></i>'],
    ['turm', 'Turm', '<i style="background:#c3cad3;border-radius:3px 3px 50% 50%"></i>'],
    ['punkt', 'Siegpunkt', '<i style="background:#ffc845;border-radius:50%"></i>'],
    ...k.vortex.map((_, p): [Werkzeug, string, string] => [`vortex${p}`, `Vortex ${vortexName(k, p)}`, `<i style="background:${istRot(p) ? ROT : BLAU};border-radius:50%"></i>`]),
  ];
  knoepfe($('werkzeug'), werte.map(([w, n, bild]) => [w, `${bild}<span>${n}</span>`]), () => werkzeug, (w) => (werkzeug = w));
}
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
$('spieler').addEventListener('change', (e) => {
  merke();
  k = mitVortexen(k, +(e.target as HTMLSelectElement).value as Vortexe);
  meldung('Die Vortexe stehen neu. Strg+Z nimmt es zurück.');
  geaendert();
});
$('auslosen').addEventListener('change', () => { merke(); k.auslosen = eingabe('auslosen').checked; geaendert(); });

let offenerName = k.name; // unter diesem Namen darf ohne Rückfrage überschrieben werden
const VORLAGEN = [{ ...standardVorlage(), name: 'Standardkarte' }, ...STANDARDKARTEN];
/** die mitgelieferte Karte, wenn an ihr nichts geändert ist */
const unveraendert = () => STANDARDKARTEN.find((v) => JSON.stringify(v) === JSON.stringify(k));

function liste() {
  const gruppe = (titel: string, eintraege: HTMLOptionElement[]) => {
    const g = Object.assign(document.createElement('optgroup'), { label: titel });
    g.append(...eintraege);
    return g;
  };
  const eigene = ladeKarten();
  $('gespeichert').replaceChildren(
    ...(eigene.length ? [gruppe('Deine Karten', eigene.map((a) => new Option(a.name, a.name, false, a.name === k.name)))] : []),
    gruppe('Mitgelieferte', VORLAGEN.map((a) => new Option(a.name, MITGELIEFERT + a.name, false, !eigene.length && a.name === k.name))),
  );
  zeigeLoeschen();
}
const zeigeLoeschen = () => ($<HTMLButtonElement>('loeschen').disabled = $<HTMLSelectElement>('gespeichert').value.startsWith(MITGELIEFERT));
$('gespeichert').addEventListener('change', zeigeLoeschen);
function speichere(): boolean {
  k.name = k.name.trim();
  if (!k.name) { meldung('Gib der Karte zuerst einen Namen.'); eingabe('name').focus(); return false; }
  // eine geänderte mitgelieferte Karte wird zur eigenen, unter eigenem Namen
  if (VORLAGEN.some((v) => v.name === k.name)) k.name = `${k.name.slice(0, 32)} (meine)`;
  if (k.name !== offenerName && ladeKarten().some((a) => a.name === k.name) && !confirm(`„${k.name}“ gibt es schon. Überschreiben?`)) return false;
  if (!speichereKarte(k)) { meldung('Der Browser lässt das Speichern nicht zu. Sichere die Karte als Datei.'); return false; }
  offenerName = k.name;
  eingabe('name').value = k.name;
  geaendert();
  liste();
  meldung(`„${k.name}“ gespeichert.`);
  return true;
}
$('speichern').addEventListener('click', speichere);
$('spielen').addEventListener('click', () => {
  const fehler = maengel(k);
  if (fehler.length) return void meldung('Noch nicht spielbar, siehe oben.');
  const mitgeliefert = unveraendert();
  if (!mitgeliefert && !speichere()) return;
  // eine Karte mit Siegpunkten spielt man in Capture, eine ohne in einem anderen Modus
  const capture = !!k.punkte?.length, sieg = leseSieg(localStorage.getItem('neu-sieg'));
  if (capture !== (sieg.art === 'capture')) localStorage.setItem('neu-sieg', JSON.stringify(capture ? { art: 'capture', wert: 0 } : SIEG));
  waehleKarte(mitgeliefert ? MITGELIEFERT + mitgeliefert.name : k.name, k.vortex.length as Vortexe, capture);
  location.href = './';
});
$('laden').addEventListener('click', () => {
  const wert = $<HTMLSelectElement>('gespeichert').value;
  const a = wert.startsWith(MITGELIEFERT) ? VORLAGEN.find((v) => MITGELIEFERT + v.name === wert) : ladeKarten().find((v) => v.name === wert);
  if (a) { offenerName = a.name; uebernimm(kopie(a)); }
});
$('loeschen').addEventListener('click', () => {
  const name = $<HTMLSelectElement>('gespeichert').value;
  if (name.startsWith(MITGELIEFERT) || !confirm(`Karte „${name}“ löschen?`)) return;
  loescheKarte(name);
  liste();
  meldung(`„${name}“ gelöscht.`);
});
$('neu').addEventListener('click', () => { offenerName = ''; uebernimm(neueKarte('Neue Karte', k.breite, k.hoehe, k.symmetrie, k.vortex.length as Vortexe)); });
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
