// Auswertung nach der Partie: Kennzahlen je Seite und Verlaufsgrafiken.
// Schwerpunkt: Was haben die Upgrade-Regler gebracht? Druck, der fürs Einlagern geopfert wurde,
// gegen Druck, den die Druckstärke-Stufen dazugewonnen haben.
import { CONFIG, ITEM_NAME } from './config';
import type { SideStats, StatSample } from './sim/sim';

const TPS = CONFIG.ticksPerSecond;
const SIDE = ['#3aa0ff', '#ff5b45'];
const CAT_COL: Record<string, string> = { tier2: '#9aa6b2', tier3: '#c78bff', belt: '#6fd0ff', miner: '#e3a15a', pressure: '#7fd38a', wall: '#b8c4d0', breach: '#ff7ab0', druck: '#ffb020' };
const TECHS = Object.keys(CONFIG.tech);

const clock = (t: number) => {
  const s = Math.floor(t / TPS);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
/** Druck x Ticks (intern x10) -> Druck-Minuten */
const dmin = (v: number) => v / 10 / (60 * TPS);
const fmtN = (n: number) => (n >= 100 ? Math.round(n).toLocaleString('de-DE') : (Math.round(n * 10) / 10).toLocaleString('de-DE'));
const items = (arr: number[]) => {
  const parts = arr.map((n, k) => (n && k ? `${n} ${ITEM_NAME[k]}` : '')).filter(Boolean);
  return parts.length ? parts.join(', ') : '–';
};

export interface StatsData {
  stats: SideStats[];
  samples: StatSample[];
  tick: number;
  winner: number;
  endReason: string;
}

/** Linien über die Zeit, eine je Seite */
function lineChart(title: string, samples: StatSample[], get: (s: StatSample, p: number) => number, unit: string) {
  const W = 300,
    H = 110,
    L = 34,
    B = 16;
  if (samples.length < 2) return `<div class="chart"><b>${title}</b><p class="note">Zu kurz für einen Verlauf.</p></div>`;
  const t1 = samples[samples.length - 1].tick;
  let max = 1;
  for (const s of samples) for (const p of [0, 1]) max = Math.max(max, get(s, p));
  const x = (t: number) => L + ((W - L - 4) * t) / t1;
  const y = (v: number) => H - B - ((H - B - 6) * v) / max;
  const lines = [0, 1]
    .map((p) => `<polyline fill="none" stroke="${SIDE[p]}" stroke-width="2" points="${[{ tick: 0 }, ...samples].map((s: any) => `${x(s.tick).toFixed(1)},${y(s.tick ? get(s, p) : 0).toFixed(1)}`).join(' ')}"/>`)
    .join('');
  const axis = `<line x1="${L}" y1="${H - B}" x2="${W - 4}" y2="${H - B}" stroke="#4a5562"/><text x="${L - 4}" y="${y(max) + 4}" text-anchor="end">${fmtN(max)}</text><text x="${L - 4}" y="${H - B}" text-anchor="end">0</text><text x="${L}" y="${H - 3}">0:00</text><text x="${W - 4}" y="${H - 3}" text-anchor="end">${clock(t1)}</text>`;
  return `<div class="chart"><b>${title}</b> <span class="note">${unit}</span><svg viewBox="0 0 ${W} ${H}">${axis}${lines}</svg></div>`;
}

/** Reglerstellung einer Seite über die Zeit als gestapelte Flächen, Druckstärke-Stufen als Marken */
function allocChart(p: number, name: string, d: StatsData) {
  const W = 300,
    H = 110,
    L = 34,
    B = 16;
  const sm = d.samples;
  if (sm.length < 2) return '';
  const t1 = sm[sm.length - 1].tick;
  const x = (t: number) => L + ((W - L - 4) * t) / t1;
  const y = (v: number) => H - B - ((H - B - 6) * v) / 100;
  const cats = [...TECHS, 'druck'];
  // Stufenfläche: jeder Messpunkt gilt bis zum nächsten
  const val = (s: StatSample, c: string) => (c === 'druck' ? 100 - TECHS.reduce((a, t) => a + (s.alloc[p][t] ?? 0), 0) : s.alloc[p][c] ?? 0);
  let polys = '';
  const base = sm.map(() => 0);
  for (const c of cats) {
    const top = sm.map((s, i) => base[i] + val(s, c));
    if (top.every((v, i) => v === base[i])) continue;
    const pts: string[] = [];
    sm.forEach((s, i) => {
      const t0 = i ? sm[i - 1].tick : 0;
      pts.push(`${x(t0).toFixed(1)},${y(top[i]).toFixed(1)}`, `${x(s.tick).toFixed(1)},${y(top[i]).toFixed(1)}`);
    });
    for (let i = sm.length - 1; i >= 0; i--) {
      const t0 = i ? sm[i - 1].tick : 0;
      pts.push(`${x(sm[i].tick).toFixed(1)},${y(base[i]).toFixed(1)}`, `${x(t0).toFixed(1)},${y(base[i]).toFixed(1)}`);
    }
    polys += `<polygon fill="${CAT_COL[c]}" fill-opacity="0.85" points="${pts.join(' ')}"/>`;
    top.forEach((v, i) => (base[i] = v));
  }
  const marks = d.stats[p].levels
    .filter(([t]) => t === 'pressure')
    .map(([, lvl, tick]) => `<line x1="${x(tick)}" y1="6" x2="${x(tick)}" y2="${H - B}" stroke="#fff" stroke-opacity=".7" stroke-dasharray="2 2"/><text x="${x(tick) + 2}" y="12" fill="#fff">${lvl}</text>`)
    .join('');
  const axis = `<text x="${L - 4}" y="${y(100) + 4}" text-anchor="end">100%</text><text x="${L - 4}" y="${H - B}" text-anchor="end">0%</text><text x="${L}" y="${H - 3}">0:00</text><text x="${W - 4}" y="${H - 3}" text-anchor="end">${clock(t1)}</text>`;
  return `<div class="chart"><b style="color:${SIDE[p]}">Regler ${name}</b> <span class="note">gestrichelt: neue Druckstärke-Stufe</span><svg viewBox="0 0 ${W} ${H}">${polys}${marks}${axis}</svg></div>`;
}

export function renderStats(d: StatsData, names: string[]): string {
  const T = Math.max(1, d.tick);
  const side = (p: number) => {
    const st = d.stats[p];
    const last = d.samples[d.samples.length - 1];
    const forg = dmin(st.forgone),
      gain = dmin(st.techGain);
    const roi = forg > 0 ? `${Math.round((gain / forg) * 100)} %` : gain > 0 ? '∞' : '–';
    const lv = TECHS.map((t) => {
      const l = st.levels.filter(([k]) => k === t);
      if (!l.length) return '';
      const def = CONFIG.tech[t];
      const multi = def.costs.length > 1 || !!def.endless;
      return `<div><i class="dot" style="background:${CAT_COL[t]}"></i>${def.short}${multi ? ` ${l.length}` : ''}: <span class="note">${l.map(([, n, tk]) => (multi ? `${n}@${clock(tk)}` : clock(tk))).join(' · ')}</span></div>`;
    }).join('');
    const divBy = Object.entries(st.divertedBy)
      .map(([t, n]) => `${CONFIG.tech[t]?.short ?? t} ${n}`)
      .join(', ');
    return `<div class="sside" style="border-color:${SIDE[p]}">
      <h3 style="color:${SIDE[p]}">${names[p]}${d.winner === p ? ' · Sieg' : ''}</h3>
      <div class="kv"><span>Gebiet am Ende / Höchststand</span><b>${last ? last.terr[p] : '–'} / ${st.maxTerr} Kacheln</b></div>
      <div class="kv"><span>Ø Druck aller Druckgebäude</span><b>${fmtN(st.pressure / T / 10)}</b></div>
      <div class="kv hl"><span>Druck geopfert fürs Einlagern</span><b>${fmtN(forg)} Druck·min</b></div>
      <div class="kv hl"><span>Druck gewonnen durch Druckstärke</span><b>${fmtN(gain)} Druck·min</b></div>
      <div class="kv hl"><span>Rendite der Regler</span><b>${roi}</b></div>
      ${st.wallBlocked || st.lostToWall ? `<div class="kv hl"><span>Bollwerk hob gegnerischen Druck auf</span><b>${fmtN(dmin(st.wallBlocked))} Druck·min</b></div>
      <div class="kv"><span>Eigener Druck am gegnerischen Bollwerk verloren</span><b>${fmtN(dmin(st.lostToWall))} Druck·min</b></div>
      <div class="kv hl"><span>Durchbruch holte davon zurück</span><b>${fmtN(dmin(st.breachRestored))} Druck·min</b></div>` : '<div class="kv"><span>Konter</span><b>keine gewirkt</b></div>'}
      <div class="kv"><span>Verbrannt</span><b>${items(st.burned)}</b></div>
      <div class="kv"><span>In Upgrades abgezweigt</span><b>${items(st.diverted)}</b></div>
      ${divBy ? `<div class="note" style="text-align:right">${divBy}</div>` : ''}
      <div class="kv"><span>Ins Haupthaus geliefert</span><b>${items(st.toHq)}</b></div>
      <div class="lv">${lv || '<span class="note">keine Upgrades</span>'}</div>
    </div>`;
  };
  const legend = [...TECHS, 'druck'].map((c) => `<span><i class="dot" style="background:${CAT_COL[c]}"></i>${c === 'druck' ? 'Druck (Rest)' : CONFIG.tech[c].short}</span>`).join('');
  return `<h2>Auswertung</h2>
    <p class="note">${d.winner >= 0 ? `${d.endReason}. ` : 'Zwischenstand. '}Dauer ${clock(d.tick)}.
    „Druck geopfert“: was die abgezweigten Stücke verbrannt an Druck gebracht hätten. „Druck gewonnen“: der Anteil des erzeugten Drucks, der von Druckstärke-Stufen stammt.
    Rendite über 100 % heißt: Das Einlagern hat sich bis hierhin ausgezahlt.</p>
    <div class="sgrid">${side(0)}${side(1)}</div>
    <div class="sgrid">${lineChart('Gebiet', d.samples, (s, p) => s.terr[p], 'Kacheln')}${lineChart('Druck', d.samples, (s, p) => s.press[p], 'Summe aller Druckgebäude')}</div>
    <div class="sgrid">${allocChart(0, names[0], d)}${allocChart(1, names[1], d)}</div>
    <div class="slegend">${legend}</div>
    <p style="margin-top:14px;text-align:center"><button id="statsclose" class="on">Schließen</button></p>`;
}

