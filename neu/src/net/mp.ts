import type { Sieg } from '../config';
// Online-Partie: Raum, Beitreten, Wiederaufnahme. Übernommen aus dem alten Spiel.
// Ablauf: hello (Gast tritt bei) → start (Startwert und bisherige Befehle) → rahmen … ; cmd und ctl vom Gast,
// need (ab Tick n erneut), desync (Prüfsumme weicht ab → Neuaufbau), bye.
// Die Partie liegt im Speicher des Browsers, damit sie nach dem Neuladen weitergeht.
import type { AnWorker, VonWorker } from '../protokoll';
import { Landkarte, pruefeKarte } from '../sim/landkarte';
import type { Eintrag, Rahmen } from './gleichlauf';
import { joinRoom, newCode, type Room } from './peer';

declare const __BUILD__: string;
export const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';

export interface Partie {
  code: string;
  host: boolean;
  room: Room;
  started: boolean;
  seed: number;
  sieg?: Sieg; // Wahl des Gastgebers
  karte?: Landkarte; // Karte des Gastgebers, ohne die Standardkarte
  log: Eintrag[]; // nur beim Gastgeber
  upTo: number;
  tempo: number; // zuletzt gemeldet
  online: boolean;
  subs: (() => void)[];
  hello?: ReturnType<typeof setInterval>;
  saveT?: ReturnType<typeof setInterval>;
  bad: number;
}

export interface Hooks {
  worker(m: AnWorker): void;
  /** Fenster über der Karte; null schließt es */
  status(titel: string | null, html?: string, knoepfe?: { text: string; tu: () => void; wichtig?: boolean }[]): void;
  toast(t: string): void;
  /** Raum, Verbindung oder Rolle haben sich geändert */
  chip(): void;
  /** neue oder neu aufgebaute Partie: Anzeige zurücksetzen */
  start(): void;
  /** zurück zum Spiel gegen die KI */
  solo(): void;
  /** gewählte Siegbedingung; fehlt sie, gilt der Standard */
  sieg?(): Sieg | undefined;
  /** gewählte eigene Karte; fehlt sie, gilt die Standardkarte */
  karte?(): Landkarte | undefined;
}

const KEY = 'abattler-neu-mp';
export let MP: Partie | null = null;
let H: Hooks;
let gen = 0; // zählt wie der Worker die 'netz'-Nachrichten

export function mpInit(hooks: Hooks) {
  H = hooks;
}

function zumWorker(rolle: 'gastgeber' | 'gast', log: Eintrag[], upTo: number, tempo: number) {
  gen++;
  H.start();
  H.worker({ t: 'netz', rolle, seed: MP!.seed, log, upTo, tempo, da: MP!.room.online(), sieg: MP!.sieg, karte: MP!.karte });
}

function save() {
  if (!MP?.started) return;
  const { code, host, seed, log, upTo, sieg, karte } = MP;
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, host, seed, log, upTo, sieg, karte, ts: Date.now(), v: BUILD }));
  } catch { /* Speicher voll oder gesperrt: dann ohne Wiederaufnahme */ }
}
export function mpForget() {
  try {
    localStorage.removeItem(KEY);
  } catch { /* gesperrt */ }
}
export function mpSaved(): { code: string; host: boolean; seed: number; log: Eintrag[]; upTo: number; sieg?: Sieg; karte?: Landkarte } | null {
  try {
    const sv = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (sv && sv.code && Array.isArray(sv.log) && sv.v === BUILD && Date.now() - sv.ts < 6 * 3600e3) return sv;
  } catch { /* unlesbar */ }
  return null;
}

const emit = (t: string, d?: unknown) => MP?.room.emit(t, d);
const schliessen = { text: 'Schließen', tu: () => void mpLeave() };

function alteVersion(wer: string) {
  H.status('Andere Spielversion', `<p>${wer} hat eine andere Version des Spiels geladen. Bitte auf beiden Geräten neu laden und einen neuen Raum erstellen.</p>`, [schliessen]);
}

async function open(code: string, host: boolean): Promise<boolean> {
  let room: Room;
  try {
    room = await joinRoom(code, host);
  } catch (e) {
    H.status('Keine Verbindung', `<p>${(e as { type?: string })?.type === 'unavailable-id' ? 'Dieser Raumcode ist gerade belegt. Bitte noch einmal versuchen.' : 'Der Vermittlungsserver ist nicht erreichbar. Besteht eine Internetverbindung?'}</p>`, [{ text: 'Schließen', tu: () => H.status(null) }]);
    return false;
  }
  MP = { code, host, room, started: false, seed: 0, log: [], upTo: 0, tempo: 1, online: false, subs: [], bad: 0 };
  // fremde Daten: alles, was kommt, ist erst einmal unbekannt
  const on = (t: string, f: (d: any) => void) => MP!.subs.push(room.on(t, (d) => f(d || {})));
  if (host) {
    on('hello', (d) => {
      if (d.v !== BUILD) {
        emit('start', { v: BUILD });
        if (!MP!.started) alteVersion('Der Mitspieler');
        return;
      }
      if (!MP!.started) begin(neuerSeed());
      sendStart();
    });
    on('cmd', (d) => H.worker({ t: 'fern', c: d.cmd }));
    on('ctl', (d) => {
      if (d.t === 'tempo') H.worker({ t: 'tempo', v: [0, 1, 2, 4, 8, 16].includes(d.v) ? d.v : 1 });
      else if (d.t === 'neu') mpRestart();
    });
    on('need', (d) => sendFrom(+d.from || 0));
    on('desync', () => {
      if (MP!.started) sendStart();
    });
  } else {
    on('start', (d) => {
      clearInterval(MP!.hello);
      if (d.v !== BUILD) return alteVersion('Der Gastgeber');
      MP!.started = true;
      MP!.seed = d.seed;
      MP!.sieg = d.sieg;
      MP!.karte = pruefeKarte(d.karte) ?? undefined;
      MP!.upTo = d.upTo;
      H.status(null);
      zumWorker('gast', d.log, d.upTo, d.tempo);
      save();
      H.chip();
    });
    on('rahmen', (r: Rahmen) => {
      if (!MP!.started) return;
      if (r.from > MP!.upTo) return emit('need', { from: MP!.upTo }); // Lücke: ab dem eigenen Stand nachfordern
      MP!.upTo = Math.max(MP!.upTo, r.upTo);
      H.worker({ t: 'rahmen', rahmen: r });
    });
    on('bye', () => {
      H.status('Mitspieler hat den Raum verlassen', '<p>Der Gastgeber hat die Partie beendet.</p>', [{ text: 'Zurück zum Spiel gegen die KI', wichtig: true, tu: () => void mpLeave(true) }]);
    });
  }
  MP.subs.push(
    room.onPeers((o) => {
      if (!MP) return;
      const war = MP.online;
      MP.online = o;
      if (MP.started && war !== o) H.toast(o ? 'Mitspieler wieder verbunden.' : 'Verbindung unterbrochen. Sie wird neu aufgebaut …');
      if (MP.host) H.worker({ t: 'da', da: o });
      else if (o && MP.started) emit('need', { from: MP.upTo });
      else if (o) emit('hello', { v: BUILD });
      H.chip();
    }),
  );
  MP.saveT = setInterval(save, 3000);
  return true;
}

const neuerSeed = () => (Math.random() * 2 ** 31) | 0; // außerhalb der Simulation erlaubt

function begin(seed: number, log: Eintrag[] = [], upTo = 0, tempo = 1, sieg = H.sieg?.(), ...rest: [karte?: Landkarte]) {
  const karte = rest.length ? rest[0] : H.karte?.();
  const m = MP!;
  m.sieg = sieg;
  m.karte = karte;
  Object.assign(m, { started: true, seed, log, upTo, tempo });
  H.status(null);
  zumWorker('gastgeber', [...log], upTo, tempo);
  save();
  H.chip();
}

function sendStart() {
  const m = MP!;
  emit('start', { v: BUILD, seed: m.seed, sieg: m.sieg, karte: m.karte, log: m.log, upTo: m.upTo, tempo: m.tempo });
}
function sendFrom(from: number) {
  const m = MP!;
  if (!m.started) return;
  const r: Rahmen = { from, upTo: m.upTo, cmds: m.log.filter((e) => e[0] >= from), summen: [], tempo: m.tempo };
  emit('rahmen', r);
}

/** Nachrichten des Workers, die das Netz betreffen; true, wenn erledigt */
export function mpFromWorker(m: VonWorker): boolean {
  if (m.t !== 'rahmen' && m.t !== 'abweichung') return false;
  if (!MP || m.gen !== gen) return true; // Nachricht einer alten Partie
  if (m.t === 'rahmen') {
    if (!MP.host) return true;
    for (const e of m.rahmen.cmds) MP.log.push(e);
    MP.upTo = m.rahmen.upTo;
    MP.tempo = m.rahmen.tempo;
    emit('rahmen', m.rahmen);
  } else if (++MP.bad > 3) {
    H.status('Spielstände weichen ab', '<p>Die beiden Geräte rechnen trotz Abgleich unterschiedlich. Bitte auf beiden neu laden und „Partie fortsetzen“ wählen.</p>', [{ text: 'Raum verlassen', tu: () => void mpLeave(true) }]);
  } else {
    H.toast('Spielstand wird mit dem Gastgeber abgeglichen …');
    emit('desync');
  }
  return true;
}

/** Eingaben des eigenen Spielers; true, wenn sie nicht direkt an den Worker gehen */
export function mpLocal(m: AnWorker): boolean {
  if (!MP?.started) return false;
  if (m.t === 'neu') {
    if (MP.host) mpRestart();
    else emit('ctl', { t: 'neu' });
    return true;
  }
  if (MP.host) return false;
  if (m.t === 'befehl') emit('cmd', { cmd: m.c });
  else if (m.t === 'tempo') emit('ctl', { t: 'tempo', v: m.v });
  else return false;
  return true;
}

export function mpRestart() {
  if (!MP?.host) return;
  begin(neuerSeed());
  sendStart();
}

function raumLink(code: string) {
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('raum', code);
  return u.toString();
}

const raum = (code: string) => `Raum ${code.toUpperCase()}`;
const abbrechen = { text: 'Abbrechen', tu: () => void mpLeave(true) };

export async function mpHost() {
  if (MP) await mpLeave();
  const code = newCode();
  H.status('Raum wird geöffnet …', '<p>Verbinde mit dem Vermittlungsserver …</p>', [abbrechen]);
  if (!(await open(code, true))) return;
  const link = raumLink(code);
  H.status(raum(code), `<p>Schicke deinem Mitspieler den Link. Wer lieber den Code eintippt, muss dafür auch dieses neue Spiel öffnen (Adresse mit /neu/), im bisherigen Spiel findet er den Raum nicht.</p><p class="code">${code.toUpperCase()}</p><p><input id="raumlink" readonly value="${link}"></p><p>Warte auf Mitspieler … Du spielst Blau, dein Gegner Rot.</p><p id="raumstand"></p>`, [
    { text: 'Link kopieren', tu: () => void navigator.clipboard?.writeText(link).then(() => H.toast('Link kopiert')) },
    abbrechen,
  ]);
  // zeigt beim Warten, ob der Raum erreichbar ist und ob eine Anfrage ankommt
  const zeige = () => {
    if (!MP || MP.code !== code || MP.started) return clearInterval(uhr);
    const el = document.getElementById('raumstand');
    if (el) el.textContent = gastgeberStand(MP.room);
  };
  const uhr = setInterval(zeige, 1000);
  zeige();
}

/** Ursache in Worten: kein Raum unter diesem Code, oder Raum da, aber keine direkte Verbindung */
export function warumNicht(r: { srv?: string; err?: string; ice?: string; antwort?: boolean }) {
  if (!r.srv) return 'Der Vermittlungsserver ist nicht erreichbar. Besteht eine Internetverbindung?';
  if (!r.ice && !r.antwort && r.err !== 'peer-unavailable') return 'Der Gastgeber antwortet nicht. Er soll das Spiel im Vordergrund lassen. Versucht es noch einmal. Hilft das nicht, soll der Gastgeber einen neuen Raum erstellen.';
  if (r.ice || r.antwort) return 'Der Raum wurde gefunden, aber die direkte Verbindung zwischen euren Geräten kam nicht zustande. Meist blockiert das ein Netzwerk: probiert ein anderes WLAN oder einen Handy-Hotspot.';
  return 'Unter diesem Code ist kein Raum offen. Stimmt der Code, ist das Fenster beim Gastgeber noch offen, und hat er den Raum in diesem neuen Spiel (/neu/) erstellt?';
}

export const wegeText = (w?: Set<string>) => `Wege: ${w?.size ? [...w].sort().join(', ') : 'keine'}`;

export function gastgeberStand(r: { angemeldet(): boolean; klopfen: number; ice?: string; wege?: Set<string> }) {
  if (r.klopfen) return `Anfrage deines Mitspielers ist angekommen, die direkte Verbindung wird aufgebaut … (${[`${r.klopfen}. Versuch`, r.ice && 'ICE ' + r.ice, wegeText(r.wege)].filter(Boolean).join(', ')})`;
  return r.angemeldet() ? 'Raum ist offen, noch keine Anfrage angekommen.' : 'Verbindung zum Vermittlungsserver verloren, wird neu aufgebaut …';
}

export async function mpJoin(roh: string) {
  const code = (roh || '').trim().toLowerCase();
  if (!/^[a-z0-9]{5}$/.test(code)) return H.toast('Bitte den 5-stelligen Raumcode eingeben.');
  if (MP) await mpLeave();
  H.status(raum(code), '<p>Verbinde mit dem Gastgeber …</p>', [abbrechen]);
  if (!(await open(code, false))) return;
  let tries = 0;
  const ask = () => {
    if (!MP || MP.started) return;
    if (++tries > 45) {
      clearInterval(MP.hello);
      const r = MP.room;
      H.status(raum(code), `<p>${warumNicht(r)}</p><p>Technisch: ${[r.srv || 'Vermittlungsserver nicht erreicht', r.err ? 'Fehler ' + r.err : '', r.ice ? 'ICE ' + r.ice : '', wegeText(r.wege)].filter(Boolean).join(' · ')}</p>`, [{ text: 'Schließen', tu: () => void mpLeave(true) }]);
      return;
    }
    emit('hello', { v: BUILD });
  };
  MP!.hello = setInterval(ask, 2000);
  ask();
}

/** Laufende Partie nach dem Neuladen fortsetzen */
export async function mpResume() {
  const sv = mpSaved();
  if (!sv) return;
  if (MP) await mpLeave();
  if (!sv.host) return mpJoin(sv.code);
  H.status(raum(sv.code), '<p>Partie wird fortgesetzt …</p>', [abbrechen]);
  if (!(await open(sv.code, true))) return;
  begin(sv.seed, sv.log, sv.upTo, 0, sv.sieg, pruefeKarte(sv.karte) ?? undefined); // fortgesetzte Partie startet angehalten
  H.status(raum(sv.code), `<p>Die Partie ist wiederhergestellt und angehalten. Dein Mitspieler verbindet sich von selbst wieder oder gibt den Code erneut ein.</p><p class="code">${sv.code.toUpperCase()}</p>`, [{ text: 'Weiter', wichtig: true, tu: () => H.status(null) }]);
}

export async function mpLeave(toSolo = false) {
  const m = MP;
  MP = null;
  if (m) {
    try {
      m.room.emit('bye');
    } catch { /* schon getrennt */ }
    clearInterval(m.hello);
    clearInterval(m.saveT);
    m.subs.forEach((u) => u());
    setTimeout(() => m.room.leave(), 200);
    mpForget();
  }
  H.status(null);
  H.chip();
  if (toSolo && m?.started) H.solo();
}
