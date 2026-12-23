/* ---------- Direkte Verbindung zweier Browser (nach dem Vorbild von Magus) ----------
   PeerJS (WebRTC). Der kostenlose Vermittlungsserver von PeerJS dient nur zum Verbindungsaufbau.
   Der Gastgeber meldet sich als 'abattler-neu-<code>' an, der Gast verbindet sich dorthin.
   Ein Wächter (alle 2 s) überwacht die Verbindung: Beide Seiten senden ein Lebenszeichen; bleibt es 8 s aus,
   gilt die Verbindung als tot (Tablets melden einen Abbruch oft nicht) und wird neu aufgebaut. Der Wächter meldet sich
   auch beim Vermittlungsserver neu an, wenn diese Anmeldung verloren ging (Bildschirmsperre, WLAN-Wechsel). */
import Peer, { type DataConnection } from 'peerjs';

export interface Room {
  emit(t: string, d?: unknown): void;
  on(t: string, f: (d: any) => void): () => void;
  online(): boolean;
  onPeers(f: (on: boolean) => void): () => void;
  leave(): void;
  srv?: string;
  err?: string;
  ice?: string;
  /** beim Vermittlungsserver angemeldet? */
  angemeldet(): boolean;
  /** Gastgeber: wie oft ein Mitspieler angeklopft hat */
  klopfen: number;
  /** eigene Verbindungswege dieses Versuchs: host (lokal), srflx (über STUN), relay (über TURN) */
  wege: Set<string>;
  /** Gast: der Gastgeber hat auf eine Anfrage geantwortet */
  antwort?: boolean;
}

const PREFIX = 'abattler-neu-'; // eigener Namensraum, damit sich altes und neues Spiel nie treffen
// nur für Tests: eigener Vermittlungsserver statt des öffentlichen von PeerJS
const OPTS = () => ({ debug: 0, ...((globalThis as any).__PEER_OPTS || {}) });

export function joinRoom(code: string, host: boolean): Promise<Room> {
  return new Promise((resolve, reject) => {
    const id = PREFIX + code;
    const subs: Record<string, ((d: any) => void)[]> = {};
    const pl = new Set<(on: boolean) => void>();
    let conn: DataConnection | null = null;
    let peer: Peer | null = null;
    let left = false,
      opened = false,
      retry: any = null,
      timer: any = null;
    let last = 0,
      dialAt = 0,
      dials = 0,
      had = false,
      wasOn = false,
      lostAt = 0,
      cycleAt = 0,
      sigAt = 0,
      seit = 0, // Beginn des laufenden Verbindungsversuchs
      tickAt = Date.now(),
      tries = 0;
    const fire = (t: string, d: any) =>
      (subs[t] || []).slice().forEach((f) => {
        try {
          f(d);
        } catch (e) {
          console.error(e);
        }
      });
    const isOn = () => !!(conn && conn.open);
    const ping = () => {
      const on = isOn();
      if (on) {
        had = true;
        dials = 0;
      } else if (wasOn) lostAt = Date.now();
      if (on !== wasOn) pl.forEach((f) => f(on));
      wasOn = on;
    };
    const drop = () => {
      const c = conn;
      conn = null;
      if (c) try { c.close(); } catch {}
      ping();
    };
    const attach = (c: DataConnection | undefined) => {
      if (!c) return; // peer.connect liefert nichts, solange die Anmeldung beim Vermittlungsserver fehlt
      if (conn && conn !== c) {
        const o = conn;
        conn = null;
        try { o.close(); } catch {}
      }
      conn = c;
      seit = Date.now();
      room.wege = new Set();
      c.peerConnection?.addEventListener('icecandidate', (e) => {
        if (e.candidate?.type) room.wege.add(e.candidate.type);
      });
      c.peerConnection?.addEventListener('signalingstatechange', () => {
        if (!host && c.peerConnection?.signalingState === 'stable') room.antwort = true;
      });
      c.on('open', () => {
        if (conn === c) {
          last = Date.now();
          ping();
        }
      });
      c.on('data', (m: any) => {
        if (conn !== c) return;
        last = Date.now();
        if (m && m.t && m.t !== '_p') fire(m.t, m.d);
      });
      c.on('close', () => {
        if (conn === c) {
          conn = null;
          ping();
          if (!host) later();
        }
      });
      c.on('error', (e: any) => {
        room.err = (e && e.type) || 'Verbindungsfehler';
      });
      c.on('iceStateChanged', (st: any) => {
        room.ice = st;
      });
      if (c.open) {
        last = Date.now();
        ping();
      }
    };
    const dial = () => {
      if (left || host || isOn() || !peer || peer.destroyed || peer.disconnected || !peer.open) return;
      dialAt = Date.now();
      dials++;
      try {
        // 'binary' zerlegt große Nachrichten; 'json' verwirft alles ab 16 KB, und damit den Start einer längeren Partie
        attach(peer.connect(id, { reliable: true, serialization: 'binary' }));
      } catch {}
    };
    const later = () => {
      clearTimeout(retry);
      retry = setTimeout(dial, 2000);
    };
    // Ein Verbindungsaufbau braucht über einen Vermittler (TURN) oft länger als ein paar Sekunden: nicht abwürgen
    const laeuft = (now: number) =>
      !!conn && !conn.open && now - seit < 25000 && !['failed', 'closed'].includes(conn.peerConnection?.iceConnectionState ?? 'closed');
    const tick = () => {
      if (left) return;
      const now = Date.now();
      if (now - tickAt > 6000) last = Math.max(last, now - 5000); // Gerät war eingefroren: der Verbindung 3 s geben
      tickAt = now;
      if (isOn()) {
        try { conn!.send({ t: '_p' }); } catch {}
        if (now - last > 8000) {
          room.err = 'keine Antwort';
          drop();
        }
      }
      if (isOn()) return;
      if (!peer || peer.destroyed) {
        if (now - sigAt > 4000) create();
      } else if (peer.disconnected) {
        if (now - sigAt > 1500) {
          sigAt = now;
          try { peer.reconnect(); } catch {}
        }
      } else if (!peer.open) {
        if (now - sigAt > 15000) try { peer.destroy(); } catch {}
      } else if (!host) {
        if (now - dialAt > 6000 && !laeuft(now)) {
          if (dials >= 3) {
            dials = 0;
            try { peer.destroy(); } catch {}
          } else dial();
        }
      } else if (!laeuft(now) && (had ? now - Math.max(lostAt, cycleAt) > 20000 : now - Math.max(sigAt, cycleAt) > 30000)) {
        // Anmeldung auffrischen, auch beim Warten auf den ersten Mitspieler: nach einem Netz- oder VPN-Wechsel
        // bleibt sie sonst unbemerkt tot, und Anfragen laufen ins Leere
        cycleAt = now;
        try { peer.disconnect(); } catch {}
      }
    };
    const wake = () => {
      if (!left && timer && document.visibilityState !== 'hidden') tick();
    };
    const stop = () => {
      left = true;
      clearTimeout(retry);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('pageshow', wake);
      window.removeEventListener('online', wake);
    };
    const room: Room = {
      emit(t, d) {
        try {
          if (isOn()) conn!.send({ t, d });
        } catch {}
      },
      on(t, f) {
        (subs[t] = subs[t] || []).push(f);
        return () => {
          subs[t] = (subs[t] || []).filter((x) => x !== f);
        };
      },
      online: isOn,
      angemeldet: () => !!peer && peer.open && !peer.disconnected,
      klopfen: 0,
      wege: new Set<string>(),
      onPeers(f) {
        pl.add(f);
        return () => pl.delete(f);
      },
      leave() {
        stop();
        try { conn?.close(); } catch {}
        try { peer?.destroy(); } catch {}
      },
    };
    const create = () => {
      if (left) return;
      sigAt = Date.now();
      const p = (peer = host ? new Peer(id, OPTS()) : new Peer(OPTS()));
      p.on('open', () => {
        if (peer !== p || left) return;
        room.srv = 'Vermittlungsserver erreicht';
        if (!opened) {
          opened = true;
          timer = setInterval(tick, 2000);
          document.addEventListener('visibilitychange', wake);
          window.addEventListener('pageshow', wake);
          window.addEventListener('online', wake);
          resolve(room);
        }
        dial();
      });
      p.on('connection', (c) => {
        if (!host || peer !== p) return;
        room.klopfen++;
        attach(c);
      });
      p.on('error', (e: any) => {
        if (peer !== p) return;
        room.err = (e && e.type) || String(e);
        if (!opened) {
          if (host && e.type === 'unavailable-id' && ++tries < 20) {
            // alte Anmeldung nach Neuladen läuft noch aus (bis zu einer Minute)
            try { p.destroy(); } catch {}
            setTimeout(create, 3000);
            return;
          }
          if (e.type !== 'peer-unavailable') {
            stop();
            reject(e);
            return;
          }
        }
        if (!host && e.type === 'peer-unavailable') {
          dials = 0;
          later();
        }
      });
    };
    create();
  });
}

export function newCode() {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += a[(Math.random() * a.length) | 0];
  return s;
}
