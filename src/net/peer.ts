/* ---------- Direkte Verbindung zweier Browser (nach dem Vorbild von Magus) ----------
   PeerJS (WebRTC). Der kostenlose Vermittlungsserver von PeerJS dient nur zum Verbindungsaufbau.
   Der Gastgeber meldet sich als 'abattler-neu-<code>' an, der Gast verbindet sich dorthin.
   Ein Wächter (alle 2 s) überwacht die Verbindung: Beide Seiten senden ein Lebenszeichen; bleibt es 8 s aus,
   gilt die Verbindung als tot (Tablets melden einen Abbruch oft nicht) und wird neu aufgebaut. Der Wächter meldet sich
   auch beim Vermittlungsserver neu an, wenn diese Anmeldung verloren ging (Bildschirmsperre, WLAN-Wechsel). */
import Peer, { type DataConnection } from 'peerjs';
import { auspacken, einpacken } from './draht';

export interface Room {
  /** beim Gastgeber an alle Mitspieler oder nur an `an`, beim Gast an den Gastgeber */
  emit(t: string, d?: unknown, an?: string): void;
  /** `von`: welche Verbindung die Nachricht geschickt hat */
  on(t: string, f: (d: any, von: string) => void): () => void;
  online(): boolean;
  onPeers(f: (on: boolean, wer: string) => void): () => void;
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
    const subs: Record<string, ((d: any, von: string) => void)[]> = {};
    const pl = new Set<(on: boolean, wer: string) => void>();
    // der Gast hat eine Verbindung (zum Gastgeber), der Gastgeber je Mitspieler eine
    interface Link { conn: DataConnection; last: number; war: boolean; seit: number }
    const links = new Map<string, Link>();
    let peer: Peer | null = null;
    let left = false,
      opened = false,
      retry: any = null,
      timer: any = null;
    let dialAt = 0,
      dials = 0,
      had = false,
      lostAt = 0,
      cycleAt = 0,
      sigAt = 0,
      tickAt = Date.now(),
      tries = 0;
    const fire = (t: string, d: any, von: string) =>
      (subs[t] || []).slice().forEach((f) => {
        try {
          f(d, von);
        } catch (e) {
          console.error(e);
        }
      });
    const isOn = () => [...links.values()].some((l) => l.conn.open);
    /** meldet, wenn eine Verbindung aufgegangen oder weggefallen ist */
    const ping = (wer: string) => {
      const l = links.get(wer);
      const on = !!l?.conn.open;
      if (on) {
        had = true;
        dials = 0;
        if (!l!.war) {
          l!.war = true;
          pl.forEach((f) => f(true, wer));
        }
      }
    };
    const drop = (wer: string) => {
      const l = links.get(wer);
      if (!l) return;
      links.delete(wer);
      try { l.conn.close(); } catch {}
      if (l.war) {
        lostAt = Date.now();
        room.klopfen = 0; // die Anfrage ist erledigt, die Anzeige wartet wieder
        pl.forEach((f) => f(false, wer));
      }
    };
    const attach = (c: DataConnection | undefined) => {
      if (!c) return; // peer.connect liefert nichts, solange die Anmeldung beim Vermittlungsserver fehlt
      const wer = c.peer;
      drop(wer);
      const link: Link = { conn: c, last: Date.now(), war: false, seit: Date.now() };
      links.set(wer, link);
      const gilt = () => links.get(wer) === link;
      room.wege = new Set();
      c.peerConnection?.addEventListener('icecandidate', (e) => {
        if (e.candidate?.type) room.wege.add(e.candidate.type);
      });
      c.peerConnection?.addEventListener('signalingstatechange', () => {
        if (!host && c.peerConnection?.signalingState === 'stable') room.antwort = true;
      });
      c.on('open', () => {
        if (gilt()) {
          link.last = Date.now();
          ping(wer);
        }
      });
      c.on('data', (m: any) => {
        if (!gilt()) return;
        link.last = Date.now();
        if (m && m.t && m.t !== '_p') fire(m.t, auspacken(m.d), wer);
      });
      c.on('close', () => {
        if (gilt()) {
          drop(wer);
          if (!host) later();
        }
      });
      c.on('error', (e: any) => {
        room.err = (e && e.type) || 'Verbindungsfehler';
      });
      c.on('iceStateChanged', (st: any) => {
        room.ice = st;
      });
      if (c.open) ping(wer);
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
      [...links.values()].some((l) => !l.conn.open && now - l.seit < 25000 && !['failed', 'closed'].includes(l.conn.peerConnection?.iceConnectionState ?? 'closed'));
    const tick = () => {
      if (left) return;
      const now = Date.now();
      const eingefroren = now - tickAt > 6000; // Gerät war eingefroren: den Verbindungen 3 s geben
      tickAt = now;
      for (const [wer, l] of [...links]) {
        if (!l.conn.open) continue;
        if (eingefroren) l.last = Math.max(l.last, now - 5000);
        try { l.conn.send({ t: '_p' }); } catch {}
        if (now - l.last > 8000) {
          room.err = 'keine Antwort';
          drop(wer);
        }
      }
      if (!host && isOn()) return;
      if (!peer || peer.destroyed) {
        if (now - sigAt > 4000) create();
      } else if (peer.disconnected) {
        if (now - sigAt > 1500) {
          sigAt = now;
          try { peer.reconnect(); } catch {}
        }
      } else if (!peer.open) {
        if (now - sigAt > 15000 && !isOn()) try { peer.destroy(); } catch {}
      } else if (!host) {
        if (now - dialAt > 6000 && !laeuft(now)) {
          if (dials >= 3) {
            dials = 0;
            try { peer.destroy(); } catch {}
          } else dial();
        }
      } else if (!laeuft(now) && (had && !isOn() ? now - Math.max(lostAt, cycleAt) > 20000 : now - Math.max(sigAt, cycleAt) > 30000)) {
        // Anmeldung auffrischen, auch beim Warten auf weitere Mitspieler: nach einem Netz- oder VPN-Wechsel
        // bleibt sie sonst unbemerkt tot, und Anfragen laufen ins Leere. Offene Verbindungen bleiben dabei bestehen.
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
      emit(t, d, an) {
        const paket = einpacken(d);
        for (const [wer, l] of links) {
          if (an !== undefined && wer !== an) continue;
          try {
            if (l.conn.open) l.conn.send({ t, d: paket });
          } catch {}
        }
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
        for (const l of links.values()) try { l.conn.close(); } catch {}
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
