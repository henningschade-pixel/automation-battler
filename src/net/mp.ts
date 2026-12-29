import type { Sieg } from '../config';
// Online-Partie: Raum, Beitreten, Wiederaufnahme. Übernommen aus dem alten Spiel.
// Ablauf: hello (Gast tritt bei) → start (Startwert und bisherige Befehle) → rahmen … ; cmd und ctl vom Gast,
// need (ab Tick n erneut), desync (Prüfsumme weicht ab → Neuaufbau), bye.
// Die Partie liegt im Speicher des Browsers, damit sie nach dem Neuladen weitergeht.
import type { Profil } from '../config';
import type { RatenOption } from '../sim/werte';
import type { AnWorker, VonWorker } from '../protokoll';
import { Landkarte, pruefeKarte } from '../sim/landkarte';
import type { Eintrag, Rahmen } from './gleichlauf';
import { Aufstellung, aufstellung, beitreten, fabrikVon, Lobby, neueLobby, PlatzArt, platzVon, sauber, setzeGastgeber, verlasse, waehleTeam, ZU_ZWEIT } from './lobby';
import { joinRoom, newCode, type Room } from './peer';
import { Ergebnis, TempoRegel } from './tempo';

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
  raten?: RatenOption; // Wahl des Gastgebers
  kennung: string; // wer ich bin, auch nach dem Neuladen
  name: string;
  lobby: Lobby; // beim Gast: die zuletzt gemeldete
  platz: number; // eigener Platz in der Lobby, -1 solange unbekannt
  wer: Aufstellung; // erst ab dem Start
  ich: number; // eigener Platz in der Partie
  zuschauer: boolean; // Gastgeber ohne eigene Fabrik
  gaeste: Map<string, string>; // beim Gastgeber: Verbindung → Kennung
  log: Eintrag[]; // nur beim Gastgeber
  upTo: number;
  tempo: number; // zuletzt gemeldet, 0 auch solange jemand fehlt
  regel: TempoRegel; // nur beim Gastgeber: gewähltes Tempo und offene Frage
  online: boolean;
  subs: (() => void)[];
  hello?: ReturnType<typeof setInterval>;
  saveT?: ReturnType<typeof setInterval>;
  bad: number;
}

/** offene Frage zum Tempo, aus der Sicht eines Spielers */
export interface TempoFrage { nr: number; v: number; name: string; gefragt: boolean }

export interface Hooks {
  worker(m: AnWorker): void;
  /** Fenster über der Karte; null schließt es */
  status(titel: string | null, html?: string, knoepfe?: { text: string; tu: () => void; wichtig?: boolean }[]): void;
  toast(t: string): void;
  /** Frage zum Tempo zeigen; null blendet sie aus */
  tempofrage(f: TempoFrage | null): void;
  /** Raum, Verbindung oder Rolle haben sich geändert */
  chip(): void;
  /** neue oder neu aufgebaute Partie: Anzeige zurücksetzen */
  start(): void;
  /** zurück zum Spiel gegen die KI */
  solo(): void;
  /** die Lobby hat sich geändert: neu zeichnen, falls sie offen ist oder `zeigen` */
  lobby(zeigen?: boolean): void;
  /** gewählte Siegbedingung; fehlt sie, gilt der Standard */
  sieg?(): Sieg | undefined;
  /** gewählte Karte für diese Aufstellung; fehlt sie, gilt die Standardkarte */
  karte?(teams: readonly number[]): Landkarte | undefined;
  /** Spieloption „Zufällige Raten“ */
  raten?(): RatenOption | undefined;
}

const KEY = 'abattler-neu-mp';
export let MP: Partie | null = null;
let H: Hooks;
let gen = 0; // zählt wie der Worker die 'netz'-Nachrichten

export function mpInit(hooks: Hooks) {
  H = hooks;
}

/** gilt je Browser-Tab: so erkennt der Gastgeber einen Mitspieler nach dem Neuladen wieder */
function eigeneKennung(): string {
  try {
    let k = sessionStorage.getItem('neu-kennung');
    if (!k) sessionStorage.setItem('neu-kennung', (k = newCode() + newCode()));
    return k;
  } catch {
    return newCode() + newCode();
  }
}
export function meinName(): string {
  try {
    return localStorage.getItem('neu-name') ?? '';
  } catch {
    return '';
  }
}
export function mpName(name: string) {
  const n = sauber(name, '');
  try {
    localStorage.setItem('neu-name', n);
  } catch { /* gesperrt */ }
  if (!MP || MP.started) return;
  MP.name = n;
  if (MP.host) {
    if (MP.lobby.plaetze[0].art === 'mensch') MP.lobby.plaetze[0].name = n || 'Gastgeber';
    lobbyGeaendert();
  } else emit('wunsch', { name: n });
}

/** an welcher Stelle der eigenen Fabrik man sitzt */
export const mpMitglied = () => (MP?.started ? Math.max(0, MP.wer.kennungen[MP.ich]?.indexOf(MP.kennung) ?? 0) : 0);

/** Menschen der Partie, die gerade nicht verbunden sind, mit ihrer Fabrik */
function fehlende(): { p: number; kennung: string }[] {
  const m = MP!;
  const da = new Set([m.kennung, ...m.gaeste.values()]);
  return m.wer.kennungen.flatMap((menschen, p) => menschen.filter((k) => k && !da.has(k)).map((kennung) => ({ p, kennung })));
}
const fehltAn = () => fehlende().map((f) => f.p);
export const mpFehlende = () => (MP?.host && MP.started ? fehlende().map((f) => ({ ...f, name: nameVon(f.kennung) })) : []);
const nameVon = (kennung: string) => MP!.lobby.plaetze[platzVon(MP!.lobby, kennung)]?.name || MP!.wer.namen[fabrikVon(MP!.wer, kennung)] || 'Mitspieler';

/** Ohne diesen Menschen weiterspielen: an seine Stelle tritt die KI, außer jemand aus dem Team baut an derselben Fabrik */
export function mpUebernimm(kennung: string) {
  const m = MP;
  if (!m?.host || !m.started || kennung === m.kennung) return;
  const p = fabrikVon(m.wer, kennung);
  if (p < 0) return;
  const name = nameVon(kennung);
  // die Stelle bleibt leer stehen: die Nummern der anderen ändern sich nicht
  const wer = m.wer.kennungen[p].indexOf(kennung);
  m.wer.kennungen[p][wer] = '';
  const allein = !m.wer.kennungen[p].some(Boolean);
  H.worker(allein ? { t: 'uebernahme', p } : { t: 'gibFrei', p, wer });
  H.worker({ t: 'da', fehlt: fehltAn() });
  H.toast(allein ? `Die KI spielt für ${name} weiter.` : `${name} ist nicht mehr dabei.`);
  save();
}

function zumWorker(rolle: 'gastgeber' | 'gast', log: Eintrag[], upTo: number, tempo: number) {
  gen++;
  H.start();
  const m = MP!;
  H.worker({ t: 'netz', rolle, seed: m.seed, log, upTo, tempo, sieg: m.sieg, karte: m.karte, raten: m.raten, wer: m.wer, ich: m.ich, mitglied: mpMitglied(), fehlt: rolle === 'gastgeber' ? fehltAn() : [], zuschauer: m.zuschauer });
}

export interface Gespeichert { code: string; host: boolean; seed: number; log: Eintrag[]; upTo: number; sieg?: Sieg; karte?: Landkarte; raten?: RatenOption; wer: Aufstellung; ich: number; kennung: string }

function save() {
  if (!MP?.started) return;
  const { code, host, seed, log, upTo, sieg, karte, raten, wer, ich, kennung } = MP;
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, host, seed, log, upTo, sieg, karte, raten, wer, ich, kennung, ts: Date.now(), v: BUILD }));
  } catch { /* Speicher voll oder gesperrt: dann ohne Wiederaufnahme */ }
}
export function mpForget() {
  try {
    localStorage.removeItem(KEY);
  } catch { /* gesperrt */ }
}
export function mpSaved(): Gespeichert | null {
  try {
    const sv = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (sv && sv.code && Array.isArray(sv.log) && Array.isArray(sv.wer?.teams) && sv.v === BUILD && Date.now() - sv.ts < 6 * 3600e3) return sv;
  } catch { /* unlesbar */ }
  return null;
}

const emit = (t: string, d?: unknown, an?: string) => MP?.room.emit(t, d, an);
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
  const kennung = eigeneKennung(), name = meinName();
  MP = { code, host, room, started: false, seed: 0, kennung, name, lobby: neueLobby(name, kennung), platz: host ? 0 : -1, wer: ZU_ZWEIT, ich: 0, zuschauer: false, gaeste: new Map(), log: [], upTo: 0, tempo: 1, regel: new TempoRegel(1), online: false, subs: [], bad: 0 };
  // fremde Daten: alles, was kommt, ist erst einmal unbekannt
  const on = (t: string, f: (d: any, von: string) => void) => MP!.subs.push(room.on(t, (d, von) => f(d || {}, von)));
  if (host) gastgeberEmpfang(on);
  else gastEmpfang(on);
  MP.subs.push(
    room.onPeers((o, wer) => {
      if (!MP) return;
      MP.online = room.online();
      if (MP.host) {
        if (!o) abgang(wer);
      } else {
        if (MP.started) H.toast(o ? 'Wieder mit dem Gastgeber verbunden.' : 'Verbindung unterbrochen. Sie wird neu aufgebaut …');
        if (o && MP.started) emit('need', { from: MP.upTo });
        if (o) melde();
      }
      H.chip();
    }),
  );
  MP.saveT = setInterval(save, 3000);
  return true;
}

type Empfang = (t: string, f: (d: any, von: string) => void) => void;

/** eine Verbindung ist weg */
function abgang(von: string) {
  const m = MP!, k = m.gaeste.get(von);
  if (k === undefined) return;
  m.gaeste.delete(von);
  verwirfFrage();
  if (!m.started) {
    verlasse(m.lobby, k);
    lobbyGeaendert();
  } else {
    if (fabrikVon(m.wer, k) < 0) return;
    H.toast(`Verbindung zu ${nameVon(k)} unterbrochen. Die Partie steht.`);
    H.worker({ t: 'da', fehlt: fehltAn() });
    H.lobby();
  }
}

function lobbyGeaendert() {
  const m = MP!;
  for (const [wer, k] of m.gaeste) emit('lobby', { lobby: m.lobby, du: platzVon(m.lobby, k) }, wer);
  H.lobby();
}

function gastgeberEmpfang(on: Empfang) {
  const absender = (von: string) => MP!.gaeste.get(von) ?? '';
  const platz = (von: string) => (absender(von) ? fabrikVon(MP!.wer, absender(von)) : -1);
  on('hello', (d, von) => {
    const m = MP!;
    if (d.v !== BUILD) {
      emit('start', { v: BUILD }, von);
      if (!m.started) H.toast('Ein Mitspieler hat eine andere Spielversion. Bitte beide neu laden.');
      return;
    }
    const k = typeof d.kennung === 'string' ? d.kennung.slice(0, 20) : '';
    if (!k || k === m.kennung) return;
    if (m.started) {
      if (fabrikVon(m.wer, k) < 0) return emit('voll', { laeuft: true }, von);
      m.gaeste.set(von, k);
      verwirfFrage();
      sendStart(von);
      H.worker({ t: 'da', fehlt: fehltAn() });
      H.lobby();
    } else {
      if (beitreten(m.lobby, k, d.name) < 0) return emit('voll', {}, von);
      m.gaeste.set(von, k);
      lobbyGeaendert();
    }
  });
  on('wunsch', (d, von) => {
    const m = MP!, i = platzVon(m.lobby, absender(von));
    if (m.started || i < 0) return;
    if (typeof d.name === 'string') m.lobby.plaetze[i].name = sauber(d.name, `Spieler ${i + 1}`);
    if (d.team !== undefined) waehleTeam(m.lobby, i, d.team);
    lobbyGeaendert();
  });
  on('cmd', (d, von) => {
    const p = platz(von);
    if (MP!.started && p >= 0) H.worker({ t: 'fern', c: d.cmd, p, wer: MP!.wer.kennungen[p].indexOf(absender(von)) });
  });
  on('ctl', (d, von) => {
    if (platz(von) < 0) return;
    if (d.t === 'tempo' && [0, 1, 2, 4, 8, 16].includes(d.v)) tempoWunsch(d.v, absender(von));
    if (d.t === 'antwort') tempoAntwort(+d.nr, !!d.ja, absender(von));
  });
  on('need', (d, von) => {
    if (platz(von) >= 0) sendFrom(+d.from || 0, von);
  });
  on('desync', (_, von) => {
    if (MP!.started && platz(von) >= 0) sendStart(von);
  });
  // wer den Raum bewusst verlässt, wird in einer laufenden Partie von der KI ersetzt
  on('bye', (_, von) => {
    const k = absender(von);
    abgang(von);
    if (MP!.started && k) mpUebernimm(k);
  });
}

function gastEmpfang(on: Empfang) {
  on('lobby', (d) => {
    const m = MP!;
    if (m.started || !d.lobby?.plaetze) return;
    clearInterval(m.hello);
    const erst = m.platz < 0;
    m.lobby = d.lobby;
    m.platz = d.du;
    H.lobby(erst);
  });
  on('voll', (d) => {
    clearInterval(MP!.hello);
    H.status('Kein Platz frei', `<p>${d.laeuft ? 'In diesem Raum läuft schon eine Partie ohne dich.' : 'Alle Plätze sind belegt. Bitte den Gastgeber, einen zu öffnen.'}</p>`, [{ text: 'Schließen', tu: () => void mpLeave(true) }]);
  });
  on('start', (d) => {
    const m = MP!;
    clearInterval(m.hello);
    if (d.v !== BUILD) return alteVersion('Der Gastgeber');
    m.started = true;
    m.seed = d.seed;
    m.sieg = d.sieg;
    m.karte = pruefeKarte(d.karte) ?? undefined;
    m.raten = d.raten;
    m.wer = d.wer;
    m.ich = d.ich;
    m.upTo = d.upTo;
    H.status(null);
    H.tempofrage(null);
    zumWorker('gast', d.log, d.upTo, d.tempo);
    save();
    H.chip();
  });
  on('frage', (d) => H.tempofrage(d.frage ?? null));
  on('meldung', (d) => H.toast(String(d.text)));
  on('rahmen', (r: Rahmen) => {
    if (!MP!.started) return;
    if (r.from > MP!.upTo) return emit('need', { from: MP!.upTo }); // Lücke: ab dem eigenen Stand nachfordern
    MP!.upTo = Math.max(MP!.upTo, r.upTo);
    H.worker({ t: 'rahmen', rahmen: r });
  });
  on('bye', () => {
    H.status('Der Gastgeber hat den Raum verlassen', '<p>Die Partie ist damit beendet.</p>', [{ text: 'Zurück zum Spiel gegen die KI', wichtig: true, tu: () => void mpLeave(true) }]);
  });
}

/** Gast: sich beim Gastgeber melden */
const melde = () => emit('hello', { v: BUILD, kennung: MP!.kennung, name: MP!.name });

const neuerSeed = () => (Math.random() * 2 ** 31) | 0; // außerhalb der Simulation erlaubt

function begin(seed: number, log: Eintrag[] = [], upTo = 0, tempo = 1) {
  const m = MP!;
  Object.assign(m, { started: true, seed, log, upTo, tempo, regel: new TempoRegel(tempo) });
  verteileFrage();
  H.status(null);
  zumWorker('gastgeber', [...log], upTo, tempo);
  save();
  H.chip();
}

/** Menschen mit eigener oder geteilter Fabrik, die gerade verbunden sind */
const amSpiel = () => [...new Set([MP!.kennung, ...MP!.gaeste.values()])].filter((k) => fabrikVon(MP!.wer, k) >= 0);

/** eine Nachricht an genau einen Menschen, auch an sich selbst */
function anKennung(kennung: string, t: 'frage' | 'meldung', d: { frage?: TempoFrage | null; text?: string }) {
  if (kennung === MP!.kennung) return t === 'frage' ? H.tempofrage(d.frage ?? null) : H.toast(d.text!);
  for (const [wer, k] of MP!.gaeste) if (k === kennung) emit(t, d, wer);
}

function verteileFrage() {
  const m = MP!, a = m.regel.antrag;
  for (const k of new Set([m.kennung, ...m.gaeste.values()])) {
    const gefragt = !!a?.offen.includes(k);
    anKennung(k, 'frage', { frage: a && (gefragt || a.von === k) ? { nr: a.nr, v: a.v, name: nameVon(a.von), gefragt } : null });
  }
}

function verwirfFrage() {
  if (!MP!.started || !MP!.regel.antrag) return;
  MP!.regel.antrag = null;
  verteileFrage();
}

function tempoFolge(e: Ergebnis) {
  if (e === 'gilt') H.worker({ t: 'tempo', v: MP!.regel.tempo });
  if (e !== 'nichts' && e !== 'belegt') verteileFrage();
}

function tempoWunsch(v: number, von: string) {
  const e = MP!.regel.wunsch(v, von, amSpiel().filter((k) => k !== von));
  if (e === 'belegt') anKennung(von, 'meldung', { text: 'Es ist schon eine Frage zum Tempo offen.' });
  tempoFolge(e);
}

function tempoAntwort(nr: number, ja: boolean, von: string) {
  const frager = MP!.regel.antrag?.von;
  const e = MP!.regel.antwort(nr, von, ja);
  if (e === 'abgelehnt') anKennung(frager!, 'meldung', { text: `${nameVon(von)} hat abgelehnt.` });
  tempoFolge(e);
}

/** Antwort des eigenen Spielers; ja = false beim Fragenden zieht die Frage zurück */
export function mpAntwort(nr: number, ja: boolean) {
  if (!MP?.started) return;
  H.tempofrage(null);
  if (MP.host) tempoAntwort(nr, ja, MP.kennung);
  else emit('ctl', { t: 'antwort', nr, ja });
}

/** Gastgeber: vor dem Start für die Raten-Übersicht anhalten und wieder freigeben, ohne Rückfrage */
export function mpHalt(an: boolean) {
  if (!MP?.host || !MP.started || (!an && MP.regel.tempo)) return;
  MP.regel.setze(an ? 0 : 1);
  H.worker({ t: 'tempo', v: MP.regel.tempo });
  verteileFrage();
}

/** Gastgeber: aus der Lobby in die Partie. Liefert den Grund, falls es noch nicht geht */
export function mpStart(): string | null {
  const m = MP;
  if (!m?.host || m.started) return null;
  const wer = aufstellung(m.lobby);
  if (typeof wer === 'string') return wer;
  m.wer = wer;
  setzeSitz(fabrikVon(wer, m.kennung));
  m.sieg = H.sieg?.();
  m.karte = H.karte?.(wer.teams);
  m.raten = H.raten?.();
  begin(neuerSeed());
  for (const wen of m.gaeste.keys()) sendStart(wen);
  return null;
}

/** ohne eigene Fabrik schaut man zu; die Anzeige folgt dann dem ersten Platz */
function setzeSitz(fabrik: number) {
  MP!.zuschauer = fabrik < 0;
  MP!.ich = Math.max(0, fabrik);
}

/** Gastgeber: den eigenen Platz selbst spielen, an eine KI geben oder räumen */
export function mpGastgeber(art: PlatzArt, profil: Profil = 'normal') {
  mpLobby((l) => setzeGastgeber(l, art, profil, MP!.name, MP!.kennung));
}

/** Gastgeber: Lobby ändern */
export function mpLobby(aendern: (l: Lobby) => void) {
  const m = MP;
  if (!m?.host || m.started) return;
  aendern(m.lobby);
  // wessen Platz neu besetzt wurde, fliegt raus
  for (const [wer, k] of m.gaeste)
    if (platzVon(m.lobby, k) < 0) {
      emit('voll', {}, wer);
      m.gaeste.delete(wer);
    }
  lobbyGeaendert();
}

/** Gastgeber: die gewählte Regel an die Mitspieler; zeichnet nicht neu, das tut der Aufrufer */
export function mpRegel(regel: string) {
  const m = MP;
  if (!m?.host || m.started || m.lobby.regel === regel) return;
  m.lobby.regel = regel;
  for (const [wer, k] of m.gaeste) emit('lobby', { lobby: m.lobby, du: platzVon(m.lobby, k) }, wer);
}

/** eigenes Team in der Lobby */
export function mpTeam(team: number) {
  if (!MP || MP.started) return;
  if (MP.host) mpLobby((l) => waehleTeam(l, 0, team));
  else emit('wunsch', { team });
}

function sendStart(an: string) {
  const m = MP!, k = m.gaeste.get(an);
  if (!k) return;
  emit('start', { v: BUILD, seed: m.seed, sieg: m.sieg, karte: m.karte, raten: m.raten, wer: m.wer, ich: fabrikVon(m.wer, k), log: m.log, upTo: m.upTo, tempo: m.tempo }, an);
}
function sendFrom(from: number, an: string) {
  const m = MP!;
  if (!m.started) return;
  const r: Rahmen = { from, upTo: m.upTo, cmds: m.log.filter((e) => e[0] >= from), summen: [], tempo: m.tempo };
  emit('rahmen', r, an);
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
    H.status('Spielstände weichen ab', '<p>Die Geräte rechnen trotz Abgleich unterschiedlich. Bitte alle neu laden und „Partie fortsetzen“ wählen.</p>', [{ text: 'Raum verlassen', tu: () => void mpLeave(true) }]);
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
    else H.toast('Eine neue Partie startet der Gastgeber.');
    return true;
  }
  if (MP.host) {
    if (m.t !== 'tempo') return false;
    tempoWunsch(m.v, MP.kennung);
    return true;
  }
  if (m.t === 'befehl') emit('cmd', { cmd: m.c });
  else if (m.t === 'tempo') emit('ctl', { t: 'tempo', v: m.v });
  else return false;
  return true;
}

/** Revanche mit derselben Aufstellung */
export function mpRestart() {
  if (!MP?.host || !MP.started) return;
  MP.sieg = H.sieg?.();
  MP.karte = H.karte?.(MP.wer.teams);
  MP.raten = H.raten?.();
  begin(neuerSeed());
  for (const wen of MP.gaeste.keys()) sendStart(wen);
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
  H.chip();
  H.lobby(true);
}

export { raumLink };

/** Ursache in Worten: kein Raum unter diesem Code, oder Raum da, aber keine direkte Verbindung */
export function warumNicht(r: { srv?: string; err?: string; ice?: string; antwort?: boolean }) {
  if (!r.srv) return 'Der Vermittlungsserver ist nicht erreichbar. Besteht eine Internetverbindung?';
  if (!r.ice && !r.antwort && r.err !== 'peer-unavailable') return 'Der Gastgeber antwortet nicht. Er soll das Spiel im Vordergrund lassen. Versucht es noch einmal. Hilft das nicht, soll der Gastgeber einen neuen Raum erstellen.';
  if (r.ice || r.antwort) return 'Der Raum wurde gefunden, aber die direkte Verbindung zwischen euren Geräten kam nicht zustande. Meist blockiert das ein Netzwerk: probiert ein anderes WLAN oder einen Handy-Hotspot.';
  return 'Unter diesem Code ist kein Raum offen. Stimmt der Code, ist das Fenster beim Gastgeber noch offen, und haben beide die Seite neu geladen?';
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
  H.chip();
  let tries = 0;
  const ask = () => {
    if (!MP || MP.started || MP.platz >= 0) return;
    if (++tries > 45) {
      clearInterval(MP.hello);
      const r = MP.room;
      H.status(raum(code), `<p>${warumNicht(r)}</p><p>Technisch: ${[r.srv || 'Vermittlungsserver nicht erreicht', r.err ? 'Fehler ' + r.err : '', r.ice ? 'ICE ' + r.ice : '', wegeText(r.wege)].filter(Boolean).join(' · ')}</p>`, [{ text: 'Schließen', tu: () => void mpLeave(true) }]);
      return;
    }
    melde();
  };
  MP!.hello = setInterval(ask, 2000);
  ask();
}

/** Laufende Partie nach dem Neuladen fortsetzen */
export async function mpResume() {
  const sv = mpSaved();
  if (!sv) return;
  if (MP) await mpLeave();
  // derselbe Platz wie vorher, auch wenn der Tab neu ist
  try {
    sessionStorage.setItem('neu-kennung', sv.kennung);
  } catch { /* gesperrt */ }
  if (!sv.host) return mpJoin(sv.code);
  H.status(raum(sv.code), '<p>Partie wird fortgesetzt …</p>', [abbrechen]);
  if (!(await open(sv.code, true))) return;
  Object.assign(MP!, { sieg: sv.sieg, karte: pruefeKarte(sv.karte) ?? undefined, raten: sv.raten, wer: sv.wer });
  setzeSitz(fabrikVon(sv.wer, sv.kennung));
  begin(sv.seed, sv.log, sv.upTo, 0); // fortgesetzte Partie startet angehalten
  H.status(raum(sv.code), `<p>Die Partie ist wiederhergestellt und angehalten. Deine Mitspieler verbinden sich von selbst wieder oder geben den Code erneut ein.</p><p class="code">${sv.code.toUpperCase()}</p>`, [{ text: 'Weiter', wichtig: true, tu: () => H.status(null) }]);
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
  H.tempofrage(null);
  H.chip();
  if (toSolo && m?.started) H.solo();
}
