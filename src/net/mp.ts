/* ---------- Mehrspieler: Mensch gegen Mensch über das Internet (Lockstep nach dem Vorbild von Magus) ----------
   Beide Browser rechnen dieselbe Partie (gleicher Startwert) und tauschen nur Befehle aus.
   Der Gastgeber gibt den Takt vor: Seine Simulation läuft, jeder Befehl (eigene sofort, die des Gasts bei Eingang)
   bekommt den Tick, in dem er ausgeführt wird. Der Gastgeber schickt laufend "frames": bis zu welchem Tick gerechnet
   werden darf und welche Befehle in welchem Tick kommen. Der Gast rechnet genau bis dorthin nach.
   Protokoll: hello (Gast tritt bei, Version) → start (Startwert, alle bisherigen Befehle) → frames … ;
   cmd/ctl (Gast → Gastgeber: Befehl bzw. Pause/Tempo), need (ab Tick n bitte erneut), desync (Prüfsumme weicht ab → Neuaufbau).
   Prüfsumme: alle 5 s rechnen beide eine Prüfsumme des Spielstands; weicht sie ab, baut der Gast die Partie aus den
   Befehlen des Gastgebers neu auf. Bricht die Verbindung ab, hält der Gastgeber die Partie an, bis der Gast wieder da ist.
   Die Partie liegt im Speicher des Browsers (Gastgeber: alle Befehle), damit sie nach Neuladen fortgesetzt werden kann. */
import { joinRoom, newCode, type Room } from './peer';

declare const __BUILD__: string;
export const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';

export type Frame = [number, any]; // [Tick, Befehl]

export interface MPState {
  code: string;
  host: boolean;
  me: number; // eigene Seite: Gastgeber 0 (Blau), Gast 1 (Rot)
  room: Room;
  started: boolean;
  seed: number;
  limit: number; // Zeitlimit in Minuten, 0 = aus (legt der Gastgeber fest)
  log: Frame[]; // nur beim Gastgeber vollständig
  upTo: number;
  online: boolean;
  subs: (() => void)[];
  hello?: any;
  saveT?: any;
  bad: number;
}

export interface MPHooks {
  toWorker(m: any): void; // Nachricht an den Simulations-Worker
  status(title: string | null, html?: string, buttons?: { label: string; act: () => void; primary?: boolean }[]): void; // Wartebildschirm (null = schließen)
  toast(t: string): void;
  limit?(): number; // gewähltes Zeitlimit des Gastgebers
  chip(): void; // Anzeige "online/offline" aktualisieren
}

const KEY = 'abattler-mp';
export let MP: MPState | null = null;
let H: MPHooks;
let gen = 0; // zählt mit dem Worker mit: jede 'mode'-Nachricht beginnt dort eine neue Partie
function toWorkerMode(m: any) {
  gen++;
  H.toWorker(Object.assign({ t: 'mode' }, m));
}

export function mpInit(hooks: MPHooks) {
  H = hooks;
}

function save() {
  if (!MP || !MP.started) return;
  const t = JSON.stringify({ code: MP.code, host: MP.host, seed: MP.seed, limit: MP.limit, log: MP.host ? MP.log : [], upTo: MP.host ? MP.upTo : 0, ts: Date.now(), v: BUILD });
  try { localStorage.setItem(KEY, t); } catch {}
}
export function mpForget() {
  try { localStorage.removeItem(KEY); } catch {}
}
export function mpSaved(): { code: string; host: boolean; seed: number; limit?: number; log: Frame[]; upTo: number; v: string } | null {
  try {
    const sv = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (sv && sv.code && Array.isArray(sv.log) && sv.v === BUILD && Date.now() - sv.ts < 6 * 3600e3) return sv;
  } catch {}
  return null;
}

const emit = (t: string, d?: unknown) => MP?.room.emit(t, d);

function oldVersion(who: string) {
  H.status(
    'Andere Spielversion',
    `<p>${who} hat eine andere Version des Spiels geladen.</p><p class="note">Bitte auf beiden Geräten die Seite neu laden (Strg+F5, am Tablet notfalls Cache leeren) und dann einen neuen Raum erstellen.</p>`,
    [{ label: 'Schließen', act: () => mpLeave() }],
  );
}

async function open(code: string, host: boolean): Promise<boolean> {
  let room: Room;
  try {
    room = await joinRoom(code, host);
  } catch (e: any) {
    H.status(
      'Keine Verbindung',
      `<p>${e && e.type === 'unavailable-id' ? 'Dieser Raumcode ist gerade belegt. Bitte erneut versuchen.' : 'Der Vermittlungsserver ist nicht erreichbar. Besteht eine Internetverbindung?'}</p>`,
      [{ label: 'Schließen', act: () => H.status(null) }],
    );
    return false;
  }
  MP = { code, host, me: host ? 0 : 1, room, started: false, seed: 0, limit: 0, log: [], upTo: 0, online: false, subs: [], bad: 0 };
  const on = (t: string, f: (d: any) => void) => MP!.subs.push(room.on(t, (d) => f(d || {})));
  if (host) {
    on('hello', (d) => {
      if (d.v !== BUILD) {
        emit('start', { v: BUILD });
        if (!MP!.started) oldVersion('Der Mitspieler');
        return;
      }
      if (!MP!.started) begin((Math.random() * 2 ** 31) | 0);
      sendStart();
    });
    on('cmd', (d) => d.cmd && H.toWorker({ t: 'remote', cmd: d.cmd }));
    on('ctl', (d) => {
      if (d.t === 'pause') H.toWorker({ t: 'pause' });
      else if (d.t === 'speed') H.toWorker({ t: 'speed', v: +d.v || 1 });
      else if (d.t === 'restart') mpRestart();
    });
    on('need', (d) => sendFrom(+d.from || 0));
    on('desync', () => {
      if (MP!.started) sendStart();
    });
  } else {
    on('start', (d) => {
      if (d.v !== BUILD) {
        clearInterval(MP!.hello);
        oldVersion('Der Gastgeber');
        return;
      }
      clearInterval(MP!.hello);
      MP!.started = true;
      MP!.seed = d.seed;
      MP!.limit = d.limit ?? 0;
      MP!.upTo = d.upTo;
      H.status(null);
      toWorkerMode({ mode: 'guest', me: 1, seed: d.seed, limit: d.limit ?? 0, log: d.log, upTo: d.upTo, speed: d.speed, paused: d.paused });
      save();
      H.chip();
    });
    on('frames', (d) => {
      if (!MP!.started) return;
      if (d.from > MP!.upTo) {
        emit('need', { from: MP!.upTo }); // Lücke (Verbindung war weg): ab dem eigenen Stand nachfordern
        return;
      }
      // bereits bekannte Ticks herausfiltern (überlappende Nachlieferung)
      const cmds = d.cmds.filter((f: Frame) => f[0] >= MP!.upTo);
      MP!.upTo = Math.max(MP!.upTo, d.upTo);
      H.toWorker({ t: 'frames', upTo: MP!.upTo, cmds, hashes: d.hashes, speed: d.speed, paused: d.paused });
    });
    on('bye', () => {
      H.status('Mitspieler hat den Raum verlassen', '<p>Der Gastgeber hat die Partie beendet.</p>', [{ label: 'Zurück zum Spiel gegen die KI', primary: true, act: () => mpLeave(true) }]);
    });
  }
  MP.subs.push(
    room.onPeers((o) => {
      if (!MP) return;
      const was = MP.online;
      MP.online = o;
      if (MP.started && was !== o) H.toast(o ? 'Mitspieler wieder verbunden.' : 'Verbindung zum Mitspieler unterbrochen. Sie wird neu aufgebaut …');
      if (MP.host) H.toWorker({ t: 'peer', on: o });
      else if (o && MP.started) emit('need', { from: MP.upTo });
      else if (o && !MP.started) emit('hello', { v: BUILD });
      H.chip();
    }),
  );
  MP.saveT = setInterval(save, 3000);
  return true;
}

function begin(seed: number, log: Frame[] = [], upTo = 0, limit = H.limit?.() ?? 0) {
  const m = MP!;
  m.started = true;
  m.seed = seed;
  m.limit = limit;
  m.log = log;
  m.upTo = upTo;
  H.status(null);
  toWorkerMode({ mode: 'host', me: 0, seed, limit, log, upTo, online: m.room.online() });
  save();
  H.chip();
}

let lastSpeed = 1,
  lastPaused = false;
function sendStart() {
  const m = MP!;
  emit('start', { v: BUILD, seed: m.seed, limit: m.limit, log: m.log, upTo: m.upTo, speed: lastSpeed, paused: lastPaused });
}
function sendFrom(from: number) {
  const m = MP!;
  if (!m.started) return;
  emit('frames', { from, upTo: m.upTo, cmds: m.log.filter((f) => f[0] >= from), hashes: [], speed: lastSpeed, paused: lastPaused });
}

/** Nachrichten des Workers, die das Netz betreffen. Gibt true zurück, wenn verarbeitet. */
export function mpFromWorker(m: any): boolean {
  if (m.t === 'frames' || m.t === 'desync' || m.t === 'insync') {
    if (!MP || m.gen !== gen) return true; // Nachricht einer alten Partie
  }
  if (!MP) return false;
  if (m.t === 'frames' && MP.host) {
    for (const f of m.cmds) MP.log.push(f);
    const from = MP.upTo;
    MP.upTo = m.upTo;
    lastSpeed = m.speed;
    lastPaused = m.paused;
    emit('frames', { from, upTo: m.upTo, cmds: m.cmds, hashes: m.hashes, speed: m.speed, paused: m.paused });
    return true;
  }
  if (m.t === 'desync' && !MP.host) {
    if (++MP.bad > 3) {
      H.status('Spielstände weichen ab', '<p>Die beiden Geräte rechnen trotz Abgleich unterschiedlich.</p><p class="note">Bitte auf beiden Geräten die Seite neu laden und „Partie fortsetzen“ wählen.</p>', [
        { label: 'Raum verlassen', act: () => mpLeave(true) },
      ]);
      return true;
    }
    H.toast('Spielstand wird mit dem Gastgeber abgeglichen …');
    emit('desync', { tick: m.tick });
    return true;
  }
  if (m.t === 'insync' && !MP.host) {
    MP.bad = 0;
    return true;
  }
  return false;
}

/** Eingaben des lokalen Spielers. Gibt true zurück, wenn sie ans Netz gehen statt direkt an den Worker. */
export function mpLocal(m: any): boolean {
  if (!MP || MP.host || !MP.started || m.t === 'stats') return false; // Auswertung rechnet jeder Rechner selbst
  if (m.t === 'cmd') emit('cmd', { cmd: m.cmd });
  else if (m.t === 'pause') emit('ctl', { t: 'pause' });
  else if (m.t === 'speed') emit('ctl', { t: 'speed', v: m.v });
  else if (m.t === 'restart') emit('ctl', { t: 'restart' });
  return true;
}

export function mpRestart() {
  if (!MP?.host) return;
  begin((Math.random() * 2 ** 31) | 0);
  sendStart();
}

function lobbyLink(code: string) {
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('raum', code);
  return u.toString();
}

export async function mpHost() {
  if (MP) await mpLeave();
  const code = newCode();
  H.status('Raum wird geöffnet …', '<p class="note">Verbinde mit dem Vermittlungsserver …</p>', [{ label: 'Abbrechen', act: () => mpLeave(true) }]);
  if (!(await open(code, true))) return;
  const link = lobbyLink(code);
  H.status(
    'Raum ' + code.toUpperCase(),
    `<p>Gib diesen Code auf dem zweiten Gerät unter „Mitspielen“ ein oder schicke den Link:</p><div class="mpcode">${code.toUpperCase()}</div><p><input class="mplink" readonly value="${link}"></p><p class="note">Warte auf Mitspieler … Du spielst <b class="p0">Blau</b> (links), dein Gegner <b class="p1">Rot</b> (rechts).</p>`,
    [
      { label: 'Link kopieren', act: () => navigator.clipboard?.writeText(link).then(() => H.toast('Link kopiert')) },
      { label: 'Abbrechen', act: () => mpLeave(true) },
    ],
  );
}

export async function mpJoin(raw: string) {
  const code = (raw || '').trim().toLowerCase();
  if (!/^[a-z0-9]{5}$/.test(code)) {
    H.toast('Bitte den 5-stelligen Raumcode eingeben.');
    return;
  }
  if (MP) await mpLeave();
  H.status('Raum ' + code.toUpperCase(), '<p class="note">Verbinde mit dem Gastgeber …</p>', [{ label: 'Abbrechen', act: () => mpLeave(true) }]);
  if (!(await open(code, false))) return;
  let tries = 0;
  const ask = () => {
    if (!MP || MP.started) return;
    if (++tries > 15) {
      clearInterval(MP.hello);
      const r = MP.room;
      H.status(
        'Raum ' + code.toUpperCase(),
        `<p>Kein Gastgeber gefunden. Stimmt der Code, und ist der Raum auf dem anderen Gerät noch offen?</p><p class="note">Technisch: ${[r.srv || 'Vermittlungsserver nicht erreicht', r.err ? 'Fehler ' + r.err : '', r.ice ? 'ICE ' + r.ice : ''].filter(Boolean).join(' · ')}</p>`,
        [{ label: 'Schließen', act: () => mpLeave(true) }],
      );
      return;
    }
    emit('hello', { v: BUILD });
  };
  MP!.hello = setInterval(ask, 2000);
  ask();
}

/** Laufende Partie nach Neuladen fortsetzen. */
export async function mpResume() {
  const sv = mpSaved();
  if (!sv) return;
  if (MP) await mpLeave();
  if (!sv.host) return mpJoin(sv.code);
  H.status('Raum ' + sv.code.toUpperCase(), '<p class="note">Partie wird fortgesetzt …</p>', [{ label: 'Abbrechen', act: () => mpLeave(true) }]);
  if (!(await open(sv.code, true))) return;
  begin(sv.seed, sv.log, sv.upTo, sv.limit ?? 0);
  H.status(
    'Raum ' + sv.code.toUpperCase(),
    `<p>Die Partie ist wiederhergestellt und wartet auf den Mitspieler.</p><div class="mpcode">${sv.code.toUpperCase()}</div><p class="note">Er verbindet sich von selbst wieder bzw. wählt „Partie fortsetzen“ oder gibt den Code erneut ein.</p>`,
    [{ label: 'Weiter', primary: true, act: () => H.status(null) }],
  );
}

export async function mpLeave(toSolo = false) {
  const m = MP;
  MP = null;
  if (m) {
    try { m.room.emit('bye'); } catch {}
    clearInterval(m.hello);
    clearInterval(m.saveT);
    m.subs.forEach((u) => u());
    setTimeout(() => m.room.leave(), 200);
    mpForget();
  }
  H.status(null);
  H.chip();
  if (toSolo && m?.started) toWorkerMode({ mode: 'solo' });
}
