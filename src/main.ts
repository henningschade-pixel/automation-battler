import { Application, Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { CAPS, capGroup, capOf, CONFIG, FRONT_TECHS, HQ_TECHS, ITEM, ITEMS, ITEM_NAME, KIND_NAME, Kind, MINING, PRESSURE, RECIPES, costName, size, techCost, techFor } from './config';
import SimWorker from './worker?worker';
import { renderStats } from './stats';
import { CanvasPen, glyph, mix } from './glyphs';
import { cells, dirTo, fromQ, opp, splitDirs, step, toQ } from './hex';
import { BUILD, MP, mpFromWorker, mpHost, mpInit, mpJoin, mpLeave, mpLocal, mpRestart, mpResume, mpSaved } from './net/mp';

// Sechsecke mit spitzer Oberseite: HR = Radius (Mitte bis Ecke), T = Abstand zweier Nachbarn (Kachelbreite), RH = Zeilenhöhe
const HR = 14;
const T = Math.sqrt(3) * HR;
const RH = 1.5 * HR;
const PX = (x: number, y: number) => T * (x + 0.5 * (y & 1) + 0.5); // Mittelpunkt einer Kachel in Pixeln
const PY = (y: number) => HR + RH * y;
const WPX = () => T * (W + 0.5); // Kartengröße in Pixeln
const HPX = () => RH * (H - 1) + 2 * HR;
const OS = 0.5; // Auflösung der Besitz-Ebene relativ zur Karte
const COL = {
  ground: 0x1b2026,
  ground2: 0x1f252b,
  grid: 0x2a3139,
  p0: 0x3aa0ff,
  p1: 0xff5b45,
  items: ITEMS.map((it) => it.color),
};
const pc = (p: number) => (p === 0 ? COL.p0 : COL.p1);
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
// Grundfarbe der Verarbeitungsgebäude
const RECIPE_COL: Record<string, number> = {
  smelter: 0x4a3a33,
  mill: 0x2f4a5a,
  coker: 0x3a302a,
  furnace: 0x4a4038,
  glassworks: 0x264a4a,
  enricher: 0x3a4a2a,
  reactor: 0x4a2a36,
};

interface Tool {
  id: Kind | 'remove';
  key: string;
  desc: string;
  group: string;
}
const recipeDesc = (k: string) => {
  const r = RECIPES[k];
  const ins = Object.entries(r.input).map(([i, q]) => `${q} ${ITEM_NAME[+i]}`).join(' + ');
  return `${r.n} Felder. ${ins} → ${r.output[1]} ${ITEM_NAME[r.output[0]]}.`;
};
const pressDesc = (k: string) => {
  const p = PRESSURE[k];
  return `${p.n} ${p.n === 1 ? 'Feld' : 'Felder'}. Druck ${p.strength}, Reichweite ${p.reach} (fällt exponentiell: nach ${p.reach} Kacheln 37 %, nach ${3 * p.reach} noch 5 %). Verbrennt jede Edelsteinfarbe, Mischsteine zählen doppelt. Endpunkt: wird nur beliefert und gibt nichts weiter.`;
};
const TOOLS: Tool[] = [
  { id: 'belt', key: '1', group: 'Logistik', desc: 'Ziehen, um eine Bandstrecke zu legen. Endet sie an einem Band, legt sie die Waren darauf ab. Beginnt sie mitten auf einem Band, zweigt sie ab: Die Waren teilen sich abwechselnd auf. Am Ende einer Strecke wird das Band weitergeführt, ein Klick dreht es.' },
  { id: 'tunnel', key: '2', group: 'Logistik', desc: 'Erst Einstieg, dann Ausstieg anklicken (R dreht die Ausgangsrichtung). Der Weg unter der Erde wird automatisch gelegt, kreuzt keinen anderen und zählt zum Transport-Limit. U blendet den Untergrund ein.' },
  { id: 'splitter', key: '3', group: 'Logistik', desc: 'Verteilt Waren abwechselnd auf alle wegführenden Bänder. Lässt sich direkt auf ein Band setzen.' },
  { id: 'filter', key: 'G', group: 'Logistik', desc: 'Auf ein Band setzen: Die eingestellte Ware läuft geradeaus weiter, alles andere geht zur Seite, am liebsten in einen Müllschlucker. Erneut anklicken wechselt die Ware.' },
  { id: 'trash', key: 'Y', group: 'Logistik', desc: 'Vernichtet alles, was hineinläuft. Neben einen Filter oder ans Ende eines Bandes setzen.' },
  { id: 'miner', key: '4', group: 'Gewinnung', desc: 'Auf ein Farbvorkommen setzen. Gibt direkt an eine angrenzende Schleiferei oder auf Bänder ab.' },
  { id: 'refR', key: '5', group: 'Schleifen', desc: recipeDesc('refR') },
  { id: 'refG', key: '6', group: 'Schleifen', desc: recipeDesc('refG') },
  { id: 'refB', key: '7', group: 'Schleifen', desc: recipeDesc('refB') },
  { id: 'mixRG', key: '8', group: 'Mischen', desc: recipeDesc('mixRG') },
  { id: 'mixRB', key: '9', group: 'Mischen', desc: recipeDesc('mixRB') },
  { id: 'mixGB', key: '0', group: 'Mischen', desc: recipeDesc('mixGB') },
  { id: 'mixRGB', key: 'M', group: 'Mischen', desc: recipeDesc('mixRGB') },
  { id: 'outpost', key: 'Z', group: 'Druck', desc: 'Wenig Druck auf großer Fläche. ' + pressDesc('outpost') },
  { id: 'tower', key: 'T', group: 'Druck', desc: 'Hoher Druck auf kleiner Fläche. ' + pressDesc('tower') },
  { id: 'remove', key: 'X', group: '', desc: 'Eigene Gebäude entfernen (auch Rechtsklick).' },
];

// ---------- Produktionsraten (aus config.ts, mit aktueller Tech) ----------
const perMin = (ticks: number) => Math.round(((60 * CONFIG.ticksPerSecond) / ticks) * 10) / 10;
function rates(kind: string): string {
  const tech = S ? S.players[ME()].tech : { belt: 0, miner: 0, pressure: 0 };
  const pb = 1;
  const r = RECIPES[kind],
    p = PRESSURE[kind];
  if (r) {
    const c = perMin(r.time);
    const ins = Object.entries(r.input).map(([i, q]) => `${Math.round(q * c * 10) / 10} ${ITEM_NAME[+i]}`).join(' + ');
    return `${ins}/min → ${Math.round(r.output[1] * c * 10) / 10} ${ITEM_NAME[r.output[0]]}/min`;
  }
  if (p) {
    const fuels = p.fuels.map((f) => `${ITEM_NAME[f]} ${Math.round(p.strength * ITEMS[f].fuel * pb)}`).join(', ');
    return `verbraucht ${perMin(p.burnTicks)}/min · Druck je Brennstoff: ${fuels} · Reichweite ${p.reach} (exp. Abfall) · Aufbau ${Math.round(p.buildTicks / CONFIG.ticksPerSecond)} s`;
  }
  switch (kind) {
    case 'miner': {
      const f = (100 + CONFIG.minerTechBonus * tech.miner) / 100;
      return Object.entries(MINING)
        .map(([i, m]) => `${ITEM_NAME[+i]} ${Math.round(perMin(m.time) * f * 10) / 10}/min`)
        .join(', ');
    }
    case 'belt':
    case 'tunnel': {
      const sp = CONFIG.belt.speed + CONFIG.belt.speedPerTech * tech.belt;
      return `${Math.round((sp * CONFIG.ticksPerSecond * 60) / 1000)} Waren/min`;
    }
    case 'splitter':
      return 'verteilt abwechselnd';
    case 'filter':
      return 'sortiert aus';
    case 'trash':
      return 'vernichtet';
    case 'hq':
      return `Druck ${CONFIG.hq.strength} · Reichweite ${CONFIG.hq.reach} · nimmt alle veredelten Stoffe für Forschung`;
  }
  return '';
}
const shortRate = (kind: string) => {
  const r = RECIPES[kind],
    p = PRESSURE[kind];
  if (r) return `${Math.round(r.output[1] * perMin(r.time) * 10) / 10}/min`;
  if (p) return `Druck ${p.strength}`;
  if (kind === 'miner') return `${perMin(MINING[1].time)}/min`;
  if (kind === 'belt') return rates('belt').split(' ')[0] + '/min';
  return '';
};

// ---------- Zustand ----------
let W = CONFIG.map.w,
  H = CONFIG.map.h;
let deposit = new Uint8Array(W * H);
let zoneOf = new Int32Array(W * H); // Gebietszone je Kachel (Blumen aus 7 Sechsecken)
let S: any = null; // letzter Snapshot
let occ = new Int32Array(W * H); // Index in S.blds + 1
let tool: Tool | null = null;
let dir = 0;
let hover: [number, number] | null = null;
let dragStart: [number, number] | null = null;
let anchors: [number, number][] = []; // mit C gesetzte Zwischenpunkte beim Bandziehen
let dragging = false;
let removing = false;
let lastOwnerKey = '';
let lastRates = '';
let lastLive = '';
const beltWare = new Map<number, number>(); // Band-ID -> zuletzt transportierte Ware

let worker: Worker;
const netStats = { insync: 0, desync: 0 };
// Eingaben gehen im Mehrspieler als Gast ans Netz, sonst an den eigenen Worker
const send = (m: any) => {
  if (mpLocal(m)) return;
  worker?.postMessage(m);
};
const watching = () => !!S?.watch;
const pvp = () => !!S && S.mode !== undefined && S.mode !== 'solo';
const ME = () => (S?.me ?? 0) as number; // eigene Seite: 0 Blau, 1 Rot
const NAME = () => (watching() ? ['Blau', 'Rot'] : pvp() ? (ME() === 0 ? ['Du', 'Gegner'] : ['Gegner', 'Du']) : ['Du', 'KI']);

// ---------- Pixi ----------
const host = document.getElementById('game')!;
const app = new Application();
await app.init({ resizeTo: host, background: '#12161a', antialias: true, autoDensity: true, resolution: devicePixelRatio || 1 });
host.appendChild(app.canvas);

const world = new Container();
app.stage.addChild(world);
const terrain = new Graphics();
// Gelände ist statisch: einmal in eine Textur gerendert, statt jedes Bild tausende Sechsecke zu zeichnen
let terrainTex: Texture | null = null;
let terrainSprite: Sprite | null = null;
const ownCanvas = document.createElement('canvas');
let ownCtx = ownCanvas.getContext('2d')!;
let ownTex: Texture;
let ownSprite: Sprite;
const borders = new Graphics();
const buildG = new Graphics();
const labelG = new Container();
const itemG = new Graphics();
const overlay = new Graphics();
const underG = new Graphics(); // Untergrund-Ebene, nur eingeblendet sichtbar
let showUnder = false;
let digStart: [number, number] | null = null; // erster Klick des Untergrund-Werkzeugs (Einstieg)

function setupWorld() {
  world.removeChildren();
  ownCanvas.width = Math.ceil(WPX() * OS);
  ownCanvas.height = Math.ceil(HPX() * OS);
  ownCtx = ownCanvas.getContext('2d')!;
  ownTex = Texture.from(ownCanvas);
  ownSprite = new Sprite(ownTex);
  ownSprite.width = ownCanvas.width / OS;
  ownSprite.height = ownCanvas.height / OS;
  buildZonePaths();
  drawTerrain();
  terrainTex?.destroy(true);
  terrainTex = app.renderer.generateTexture({ target: terrain, resolution: Math.min(2, 4096 / WPX()), frame: new Rectangle(0, 0, WPX(), HPX()) });
  terrain.clear();
  terrainSprite = new Sprite(terrainTex!);
  world.addChild(terrainSprite, ownSprite, borders, underG, buildG, labelG, itemG, overlay);
  fit();
}

// ---------- Sechseck-Geometrie in Pixeln ----------
/** Ecken eines Sechsecks (spitze Oberseite): Ecke i liegt bei 60*i - 30 Grad; Kante zur Richtung d liegt zwischen Ecke d und d+1 */
const CORNER = [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(((60 * i - 30) * Math.PI) / 180), Math.sin(((60 * i - 30) * Math.PI) / 180)]);
/** Einheitsvektor je Richtung */
const DV = [0, 1, 2, 3, 4, 5].map((d) => [Math.cos((d * Math.PI) / 3), Math.sin((d * Math.PI) / 3)]);
function hexPts(cx: number, cy: number, r = HR): number[] {
  const out: number[] = [];
  for (const [a, b] of CORNER) out.push(cx + a * r, cy + b * r);
  return out;
}
/** Kacheln eines Gebäudes aus dem Snapshot (zwischengespeichert) */
function bcells(b: any): [number, number][] {
  if (!b._c) b._c = cells(b.n ?? size(b.kind), b.x, b.y);
  return b._c;
}
/** Mittelpunkt eines Gebäudes in Pixeln */
function bcenter(b: any): [number, number] {
  const cs = bcells(b);
  let sx = 0,
    sy = 0;
  for (const [x, y] of cs) (sx += PX(x, y)), (sy += PY(y));
  return [sx / cs.length, sy / cs.length];
}
/** Fläche eines Gebäudes füllen (alle Kacheln) */
function footFill(g: Graphics, b: any, style: any, r = HR + 0.4) {
  for (const [x, y] of bcells(b)) g.poly(hexPts(PX(x, y), PY(y), r)).fill(style);
}
/** Umriss eines Gebäudes: nur Kanten, die nicht an eine eigene Kachel grenzen */
function footOutline(g: Graphics, b: any, style: any, r = HR) {
  const cs = bcells(b);
  const has = (x: number, y: number) => cs.some(([a, c]) => a === x && c === y);
  for (const [x, y] of cs) {
    const cx = PX(x, y),
      cy = PY(y);
    for (let d = 0; d < 6; d++) {
      if (cs.length > 1 && has(...step(x, y, d))) continue;
      const [a1, b1] = CORNER[d],
        [a2, b2] = CORNER[(d + 1) % 6];
      g.moveTo(cx + a1 * r, cy + b1 * r).lineTo(cx + a2 * r, cy + b2 * r);
    }
  }
  g.stroke(style);
}
/** Oberkante (kleinste Mittelpunkt-Höhe) und Unterkante eines Gebäudes */
function bspan(b: any): [number, number] {
  let lo = Infinity,
    hi = -Infinity;
  for (const [, y] of bcells(b)) (lo = Math.min(lo, PY(y))), (hi = Math.max(hi, PY(y)));
  return [lo - HR, hi + HR];
}
/** Pixel -> Kachel (axial runden) */
function pick(px: number, py: number): [number, number] {
  const r = (py - HR) / RH;
  const q = (px - T / 2) / T - r / 2;
  let rq = Math.round(q),
    rr = Math.round(r);
  const rs = Math.round(-q - r);
  const dq = Math.abs(rq - q),
    dr = Math.abs(rr - r),
    ds = Math.abs(rs - (-q - r));
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return [fromQ(rq, rr), rr];
}

function drawTerrain() {
  terrain.clear();
  terrain.rect(0, 0, WPX(), HPX()).fill(0x15191e);
  // Grund: zwei Töne im Wechsel (je Gebietszone), damit die Zonen ohne Linien lesbar bleiben
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) terrain.poly(hexPts(PX(x, y), PY(y), HR + 0.4)).fill(zoneOf[y * W + x] % 2 ? COL.ground2 : COL.ground);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const d = deposit[y * W + x];
      if (!d) continue;
      const cx = PX(x, y),
        cy = PY(y);
      const px = cx - 12,
        py = cy - 12;
      const T = 24; // Zeichnungen der Vorkommen sind für 24 Pixel entworfen
      const base = hexPts(cx, cy, HR - 1);
      // Farbvorkommen: Grund in der Erzfarbe, darauf zwei Kristalle in der Edelsteinfarbe
      const ore = ITEMS[d].color,
        gem = ITEMS[d + 3]?.color ?? 0xffffff;
      terrain.poly(base).fill({ color: ore, alpha: 0.45 });
      terrain.poly([px + 8, py + 18, px + 10, py + 7, px + 14, py + 10, px + 13, py + 19]).fill(gem);
      terrain.poly([px + 13, py + 19, px + 16, py + 11, px + 19, py + 14, px + 17, py + 20]).fill(mix(gem, 0x000000, 0.25));
      terrain.poly([px + 10, py + 7, px + 14, py + 10, px + 11.5, py + 12]).fill({ color: 0xffffff, alpha: 0.6 });
    }
  // Kachelraster (jede Kante einmal) und Zonengrenzen (Blumen aus 7 Sechsecken) etwas kräftiger
  const zoneEdges: number[] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const cx = PX(x, y),
        cy = PY(y);
      for (let d = 0; d < 3; d++) {
        const [nx, ny] = step(x, y, d);
        const [a1, b1] = CORNER[d],
          [a2, b2] = CORNER[(d + 1) % 6];
        terrain.moveTo(cx + a1 * HR, cy + b1 * HR).lineTo(cx + a2 * HR, cy + b2 * HR);
        if (nx >= 0 && ny >= 0 && nx < W && ny < H && zoneOf[ny * W + nx] !== zoneOf[y * W + x])
          zoneEdges.push(cx + a1 * HR, cy + b1 * HR, cx + a2 * HR, cy + b2 * HR);
      }
    }
  terrain.stroke({ color: COL.grid, width: 1, alpha: 0.45 });
  for (let k = 0; k < zoneEdges.length; k += 4) terrain.moveTo(zoneEdges[k], zoneEdges[k + 1]).lineTo(zoneEdges[k + 2], zoneEdges[k + 3]);
  terrain.stroke({ color: 0x3a444f, width: 1.5, alpha: 0.7 });
}

function fit() {
  const sw = app.screen.width,
    sh = app.screen.height;
  const s = Math.min(sw / WPX(), sh / HPX()) * 0.98;
  world.scale.set(s);
  world.position.set((sw - WPX() * s) / 2, (sh - HPX() * s) / 2);
}

// ---------- Zeichnen ----------
// Besitz wird je Gebietszone gemalt: jede Zone ist ein vorberechneter Pfad aus ihren Sechsecken (verkleinert auf OS)
let zonePaths: Path2D[] = [];
let zoneFirst: number[] = [];
function buildZonePaths() {
  const nz = zoneOf.reduce((m, z) => Math.max(m, z), -1) + 1;
  zonePaths = Array.from({ length: nz }, () => new Path2D());
  zoneFirst = new Array(nz).fill(-1);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const z = zoneOf[y * W + x];
      if (zoneFirst[z] < 0) zoneFirst[z] = y * W + x;
      const pts = hexPts(PX(x, y) * OS, PY(y) * OS, (HR + 0.8) * OS);
      const p = zonePaths[z];
      p.moveTo(pts[0], pts[1]);
      for (let k = 2; k < 12; k += 2) p.lineTo(pts[k], pts[k + 1]);
      p.closePath();
    }
}
function drawOwnership() {
  const ctx = ownCtx;
  ctx.clearRect(0, 0, ownCanvas.width, ownCanvas.height);
  const max = CONFIG.territory.max;
  for (let z = 0; z < zonePaths.length; z++) {
    const i = zoneFirst[z];
    const o = S.owner[i],
      v = S.v[i];
    let c = 0,
      a = 0;
    const side = o === 1 ? 1 : o === 2 ? -1 : 0;
    if (side) {
      const strength = Math.max(0, (v * side) / max);
      c = side === 1 ? COL.p0 : COL.p1;
      a = 0.16 + 0.24 * strength;
      // umkämpft: Druck vom Gegner sichtbar machen
      const enemy = side === 1 ? S.pa[i] : S.pp[i];
      if (enemy > 0 && v * side < max) a *= 0.7;
    } else if (v !== 0) {
      c = v > 0 ? COL.p0 : COL.p1;
      a = 0.18 * (Math.abs(v) / max);
    }
    if (a <= 0.004) continue;
    ctx.fillStyle = `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a.toFixed(3)})`;
    ctx.fill(zonePaths[z]);
  }
  ownTex.source.update();

  // Grenzen nur neu zeichnen, wenn sich Besitz geaendert hat
  let key = 0;
  for (let z = 0; z < zoneFirst.length; z++) key = (key * 31 + S.owner[zoneFirst[z]]) | 0;
  if (String(key) === lastOwnerKey) return;
  lastOwnerKey = String(key);
  borders.clear();
  for (const side of [1, 2]) {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (S.owner[y * W + x] !== side) continue;
        const cx = PX(x, y),
          cy = PY(y);
        for (let d = 0; d < 6; d++) {
          const [nx, ny] = step(x, y, d);
          if (nx >= 0 && ny >= 0 && nx < W && ny < H && S.owner[ny * W + nx] === side) continue;
          const [a1, b1] = CORNER[d],
            [a2, b2] = CORNER[(d + 1) % 6];
          borders.moveTo(cx + a1 * HR, cy + b1 * HR).lineTo(cx + a2 * HR, cy + b2 * HR);
        }
      }
    borders.stroke({ color: side === 1 ? COL.p0 : COL.p1, width: 2, alpha: 0.9 });
  }
}

function arrow(g: Graphics, cx: number, cy: number, d: number, size: number, color: number, alpha = 1) {
  arrowV(g, cx, cy, DV[d][0], DV[d][1], size, color, alpha);
}
function arrowV(g: Graphics, cx: number, cy: number, fx: number, fy: number, size: number, color: number, alpha = 1) {
  const sx = -fy,
    sy = fx;
  g.poly([
    cx + fx * size,
    cy + fy * size,
    cx - fx * size * 0.6 + sx * size * 0.75,
    cy - fy * size * 0.6 + sy * size * 0.75,
    cx - fx * size * 0.2,
    cy - fy * size * 0.2,
    cx - fx * size * 0.6 - sx * size * 0.75,
    cy - fy * size * 0.6 - sy * size * 0.75,
  ]).fill({ color, alpha });
}

/** Größe des Symbols je nach Zahl der Felder */
function glyphSize(b: any) {
  const n = bcells(b).length;
  return HR * (n >= 7 ? 1.5 : n >= 4 ? 1.15 : n >= 3 ? 1.0 : n === 2 ? 0.8 : 0.62);
}
function fuelColor(mult: number) {
  const it = ITEMS.find((x) => x.fuel === mult && mult > 0);
  return it ? it.color : 0xffffff;
}

const BELT_W = 0.5; // Bandbreite relativ zur Kachelbreite
/** Bandverlauf als Kurve: Eintritt an der Kante inSide (sonst Rückseite), Austritt an der Kante dir, Kontrollpunkt in der Mitte.
 *  Eine Einmündung (join) reicht bis an das Band, auf das sie ihre Waren legt. */
function beltGeom(b: any) {
  const cx = PX(b.x, b.y),
    cy = PY(b.y);
  const s = b.inSide ?? opp(b.dir);
  const bw = T * BELT_W;
  const ext = b.join ? T / 2 - bw / 2 : 0;
  // Abzweig: beginnt am Rand des Bandes, von dem er abzweigt
  const ext0 = b.tap >= 0 && s === b.tap ? T / 2 - bw / 2 : 0;
  return {
    x0: cx + DV[s][0] * (T / 2 + ext0),
    y0: cy + DV[s][1] * (T / 2 + ext0),
    cx,
    cy,
    x1: cx + DV[b.dir][0] * (T / 2 + ext),
    y1: cy + DV[b.dir][1] * (T / 2 + ext),
    straight: s === opp(b.dir),
  };
}
/** Punkt und Richtung auf der Bandkurve, t von 0 (Eintritt) bis 1 (Austritt) */
function beltAt(gm: ReturnType<typeof beltGeom>, t: number): [number, number, number, number] {
  const u = 1 - t;
  const x = u * u * gm.x0 + 2 * u * t * gm.cx + t * t * gm.x1,
    y = u * u * gm.y0 + 2 * u * t * gm.cy + t * t * gm.y1;
  let tx = 2 * u * (gm.cx - gm.x0) + 2 * t * (gm.x1 - gm.cx),
    ty = 2 * u * (gm.cy - gm.y0) + 2 * t * (gm.y1 - gm.cy);
  const l = Math.hypot(tx, ty) || 1;
  return [x, y, tx / l, ty / l];
}

function drawBuilding(g: Graphics, b: any, ghost = false, valid = true) {
  const c = ghost ? (valid ? 0x9dff9d : 0xff6b6b) : pc(b.p);
  const al = ghost ? 0.55 : 1;
  const [cx, cy] = bcenter(b);
  const [top, bottom] = bspan(b);
  switch (b.kind as Kind) {
    case 'belt': {
      // schmales Band in Laufrichtung, an Ecken gebogen; Farbe der Ware, die zuletzt darauf lief
      const bw = T * BELT_W;
      const ware = ghost ? 0 : beltWare.get(b.id);
      const gm = beltGeom(b);
      const path = () => (gm.straight ? g.moveTo(gm.x0, gm.y0).lineTo(gm.x1, gm.y1) : g.moveTo(gm.x0, gm.y0).quadraticCurveTo(gm.cx, gm.cy, gm.x1, gm.y1));
      path().stroke({ color: ghost ? c : mix(c, 0x0d1013, 0.6), width: bw + 2, alpha: 0.7 * al });
      path().stroke({ color: 0x2c333b, width: bw, alpha: al });
      if (ware) path().stroke({ color: COL.items[ware], width: bw, alpha: 0.3 });
      const [ax, ay, fx, fy] = beltAt(gm, 0.5);
      arrowV(g, ax, ay, fx, fy, 4, ghost ? c : 0xb8c2cc, 0.45 * al);
      break;
    }
    case 'tunnel':
      // Ein- und Ausstieg: dunkler Schacht; der Ausstieg zeigt seine Ausgangsrichtung
      g.circle(cx, cy, HR * 0.6).fill({ color: 0x0d1013, alpha: 0.85 * al }).stroke({ color: c, width: 1.5, alpha: 0.8 * al });
      glyph(g, 'tunnel', cx, cy, HR * 0.42, 0x9aa6b2, 0.9 * al);
      if (!b.uin) arrowV(g, cx + DV[b.dir][0] * HR * 0.7, cy + DV[b.dir][1] * HR * 0.7, DV[b.dir][0], DV[b.dir][1], 4, 0xb8c2cc, 0.8 * al);
      break;
    case 'miner': {
      // Gewinnung: Farbe des Vorkommens, Bohrer-Symbol
      const dep = ghost ? 0 : deposit[b.y * W + b.x];
      g.poly(hexPts(cx, cy, HR - 1.5)).fill({ color: mix(dep ? COL.items[dep] : 0x8a95a1, 0x1b2026, 0.45), alpha: al }).stroke({ color: c, width: 1.5, alpha: 0.8 * al });
      glyph(g, 'miner', cx, cy, HR * 0.55, 0xffffff, 0.95 * al);
      break;
    }
    case 'splitter':
      g.poly(hexPts(cx, cy, HR - 2)).fill({ color: 0x39424c, alpha: al }).stroke({ color: c, width: 1.5, alpha: al });
      glyph(g, 'splitter', cx, cy, HR * 0.6, 0xffffff, 0.85 * al);
      break;
    case 'filter': {
      // Fläche in der Farbe der durchgelassenen Ware, Pfeil in Laufrichtung
      const fc = !ghost && b.dep ? COL.items[b.dep] : 0x8a95a1;
      g.poly(hexPts(cx, cy, HR - 2)).fill({ color: mix(fc, 0x1b2026, 0.35), alpha: al }).stroke({ color: c, width: 1.5, alpha: al });
      glyph(g, 'filter', cx, cy, HR * 0.6, 0xffffff, 0.9 * al);
      arrowV(g, cx + DV[b.dir][0] * HR * 0.55, cy + DV[b.dir][1] * HR * 0.55, DV[b.dir][0], DV[b.dir][1], 4, 0xffffff, 0.8 * al);
      break;
    }
    case 'trash':
      g.poly(hexPts(cx, cy, HR - 2)).fill({ color: 0x2a2124, alpha: al }).stroke({ color: c, width: 1.5, alpha: al });
      glyph(g, 'trash', cx, cy, HR * 0.6, 0xff8a7a, 0.9 * al);
      break;
    case 'tower':
    case 'outpost': {
      // Druck: kräftig in Spielerfarbe, weißes Symbol. Ohne Brennstoff oder im Aufbau blass.
      const on = b.mult > 0;
      const built = ghost || b.build >= 1;
      const live = ghost || (on && built);
      // Füllung in der Farbe des Steins, der gerade brennt (so sieht man die Farbe der Front), Rand in Spielerfarbe
      const fc = !ghost && on ? COL.items[b.burnA] ?? 0 : 0;
      if (on && !ghost) footFill(g, b, { color: fc, alpha: b.mult > 1 ? 0.45 : 0.28 }, HR + 3);
      footFill(g, b, { color: fc ? mix(fc, 0x10141a, 0.2) : mix(c, 0x1b2026, 0.7), alpha: al });
      footOutline(g, b, { color: c, width: 3, alpha: (live ? 1 : 0.5) * al });
      glyph(g, b.kind, cx, cy, glyphSize(b), fc ? 0x0d1013 : 0xffffff, (live ? 0.9 : 0.55) * al);
      if (!ghost) {
        if (b.kind === 'tower') {
          if (b.build < 1) g.moveTo(cx, cy - HR * 0.95).arc(cx, cy, HR * 0.95, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * b.build).stroke({ color: 0xffffff, width: 2, alpha: 0.9 });
        } else buildBar(g, b, cx, bottom);
        wasteMark(g, b);
      }
      break;
    }
    default: {
      // Verarbeitung: Fläche in der Farbe des Produkts, weißes Symbol der Anlage
      const r = RECIPES[b.kind];
      if (!r) break;
      const working = ghost || b.timer > 0;
      footFill(g, b, { color: mix(COL.items[r.output[0]], 0x1b2026, working ? 0.35 : 0.6), alpha: al });
      footOutline(g, b, { color: c, width: 1.5, alpha: 0.85 * al });
      glyph(g, b.kind, cx, cy, glyphSize(b), 0xffffff, (working ? 1 : 0.7) * al);
      break;
    }
    case 'hq':
      footFill(g, b, { color: mix(c, 0x10141a, 0.35) });
      footOutline(g, b, { color: 0xffffff, width: 3 });
      glyph(g, 'hq', cx, cy, HR * 1.5, 0xffffff);
      break;
  }
  // Auslastungsbalken an der Oberkante: grün = ausgelastet, gelb = teilweise, rot = steht
  if (!ghost && b.busy !== undefined && b.kind !== 'hq') {
    const bw = Math.min(T * 1.4, (bcells(b).length > 1 ? 1.4 : 0.7) * T);
    const y0 = top + HR * 0.5;
    g.rect(cx - bw / 2, y0, bw, 3).fill({ color: 0x000000, alpha: 0.55 });
    if (b.busy > 0) g.rect(cx - bw / 2, y0, (bw * Math.min(100, b.busy)) / 100, 3).fill(busyColor(b.busy));
  }
}
/** Aufbau-Fortschritt eines Druckgebäudes als Balken unten */
function buildBar(g: Graphics, b: any, cx: number, bottom: number) {
  if (b.build >= 1) return;
  const bw = T * 1.2;
  g.rect(cx - bw / 2, bottom - HR * 0.5 - 4, bw, 3).fill({ color: 0x000000, alpha: 0.6 });
  g.rect(cx - bw / 2, bottom - HR * 0.5 - 4, bw * b.build, 3).fill(0xffffff);
}
// Woher bekommt jedes Band seine Ware? Daraus folgen Kurven und Einmündungen.
function linkBelts() {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? null : occ[y * W + x] ? S.blds[occ[y * W + x] - 1] : null);
  const feeds = (n: any, b: any) => {
    if (!n || n.p !== b.p) return false;
    if (n.kind === 'belt' || n.kind === 'tunnel') {
      const [tx, ty] = step(n.x, n.y, n.dir);
      return tx === b.x && ty === b.y;
    }
    return n.kind === 'miner' || n.kind === 'splitter' || n.kind === 'filter' || !!RECIPES[n.kind];
  };
  for (const b of S.blds) {
    if (b.kind !== 'belt') continue;
    const back = opp(b.dir);
    // Abzweig: kommt von der Seite des Bandes, von dem es abzweigt
    if (b.tap >= 0) {
      const src = at(...step(b.x, b.y, b.tap));
      if (src && src.p === b.p && (src.kind === 'belt' || src.kind === 'tunnel')) {
        b.inSide = b.tap;
        continue;
      }
    }
    if (feeds(at(...step(b.x, b.y, back)), b)) {
      b.inSide = back;
      continue;
    }
    const sides = [1, 2, 4, 5].map((k) => (b.dir + k) % 6).filter((sd) => feeds(at(...step(b.x, b.y, sd)), b));
    b.inSide = sides.length === 1 ? sides[0] : back;
  }
  for (const b of S.blds) {
    if (b.kind !== 'belt') continue;
    const t = at(...step(b.x, b.y, b.dir));
    // Einmündung: Ziel ist ein Band, das nicht von hier aus gerade oder als Kurve weiterläuft
    b.join = !!t && t.kind === 'belt' && t.p === b.p && t.inSide !== opp(b.dir);
  }
}
const busyColor = (v: number) => (v >= 80 ? 0x5fd36a : v >= 30 ? 0xffc94d : 0xff6b6b);

// Ist-Werte eines Gebäudes aus der Messung der Simulation
const perMinTxt = (arr: number[] | undefined) =>
  (arr ?? [])
    .map((n, k) => (n ? `${Math.round(n)} ${ITEM_NAME[k]}` : ''))
    .filter(Boolean)
    .join(' + ');
function liveTxt(b: any) {
  if (b.busy === undefined) return '';
  const parts: string[] = [];
  const u = perMinTxt(b.use),
    m = perMinTxt(b.made);
  if (b.kind === 'hq') return u ? `liefert ins Lager ${u}/min` : 'keine Lieferungen';
  if (u) parts.push(`verbraucht ${u}/min`);
  else if (b.kind !== 'miner') parts.push('verbraucht nichts');
  if (m) parts.push(PRESSURE[b.kind] ? `in Upgrades ${m}/min` : `erzeugt ${m}/min`);
  parts.push(`Auslastung ${b.busy}%`);
  return parts.join(' · ');
}
const useSum = (b: any) => (b.use ?? []).reduce((a: number, n: number) => a + n, 0);
let showUse = false;

const labels = new Map<number, Text>();
/** Mittelpunkte eines Untergrundweges vom Einstieg über die Felder unter der Erde zum Ausstieg */
function underPts(e: any): [number, number][] {
  const x = S.blds.find((o: any) => o.id === e.link);
  const pts: [number, number][] = [[PX(e.x, e.y), PY(e.y)]];
  for (const i of e.upath ?? []) pts.push([PX(i % W, Math.floor(i / W)), PY(Math.floor(i / W))]);
  if (x) pts.push([PX(x.x, x.y), PY(x.y)]);
  return pts;
}
function drawUnder() {
  underG.clear();
  underG.visible = showUnder;
  if (!showUnder) return;
  // Boden abdunkeln, Wege unter der Erde als gestrichelte Linien in Spielerfarbe
  underG.rect(0, 0, WPX(), HPX()).fill({ color: 0x05070a, alpha: 0.55 });
  for (const b of S.blds) {
    if (b.kind !== 'tunnel' || !b.uin || !b.link) continue;
    if (!watching() && b.p !== ME() && MP) continue; // online: gegnerischer Untergrund bleibt verborgen
    const pts = underPts(b);
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, ay] = pts[k],
        [bx, by] = pts[k + 1];
      underG.moveTo(ax, ay).lineTo(bx, by).stroke({ color: pc(b.p), width: T * 0.32, alpha: 0.75 });
    }
  }
}
function drawBuildings() {
  buildG.clear();
  drawUnder();
  // Namensschilder nur nah herangezoomt (oder mit Verbrauchsanzeige): aus der Ferne sprechen die Symbole
  labelG.visible = showUse || world.scale.x >= 0.9;
  const seen = new Set<number>();
  for (const b of S.blds) {
    drawBuilding(buildG, b);
    // Namensschild für Verarbeitung und große Druckgebäude
    let name = RECIPES[b.kind]?.short ?? '';
    if (showUse && b.busy !== undefined) {
      const n = b.kind === 'miner' ? (b.made ?? []).reduce((a: number, x: number) => a + x, 0) : useSum(b);
      name = `${Math.round(n)}/min${b.kind === 'hq' ? '' : ` ${b.busy}%`}`;
    }
    if (!name) continue;
    seen.add(b.id);
    let t = labels.get(b.id);
    if (!t) {
      t = new Text({ text: name, style: { fontFamily: 'Inter, sans-serif', fontSize: 9, fill: 0xe8edf2, fontWeight: '600' }, resolution: 3 });
      t.anchor.set(0.5, 1);
      labelG.addChild(t);
      labels.set(b.id, t);
    }
    if (t.text !== name) t.text = name;
    const [cx] = bcenter(b);
    t.position.set(cx, bspan(b)[1] - HR * 0.45);
  }
  for (const [id, t] of labels)
    if (!seen.has(id)) {
      t.destroy();
      labels.delete(id);
    }
}

function drawItems() {
  itemG.clear();
  for (const b of S.blds) {
    if (!b.item || (b.kind !== 'belt' && b.kind !== 'tunnel')) continue;
    const t = b.prog / 1000;
    let x: number, y: number;
    if (b.kind === 'belt') [x, y] = beltAt(beltGeom(b), t);
    else (x = PX(b.x, b.y) + DV[b.dir][0] * (t * 0.5) * T), (y = PY(b.y) + DV[b.dir][1] * (t * 0.5) * T);
    itemG.circle(x, y, ITEMS[b.item].fuel > 2 ? 6 : ITEMS[b.item].mask && ITEMS[b.item].fuel > 1 ? 5 : 4).fill(COL.items[b.item]).stroke({ color: 0x000000, width: 1, alpha: 0.5 });
  }
}

// ---------- Platzierung (Vorschau auf Basis des Snapshots) ----------
function bAtTile(x: number, y: number) {
  if (x < 0 || y < 0 || x >= W || y >= H) return null;
  const i = occ[y * W + x];
  return i ? S.blds[i - 1] : null;
}
/** Zahl eigener Gebäude einer Art (für Gebäude-Limits) */
function countOwn(kind: string) {
  if (!S) return 0;
  let n = 0;
  const g = capGroup(kind);
  for (const b of S.blds) if (b.p === ME() && capGroup(b.kind) === g) n++;
  return n;
}
const atCap = (kind: string) => !!CAPS[capGroup(kind)] && !!S && countOwn(kind) >= capOf(kind, S.players[ME()].tech);
function locked(kind: string) {
  const need = techFor(kind);
  return !!need && !!S && !S.players[ME()].tech[need];
}
function canPlace(kind: Kind, x: number, y: number) {
  if (locked(kind) || atCap(kind)) return false;
  const one = size(kind) === 1;
  for (const [xx, yy] of cells(size(kind), x, y)) {
    if (xx < 0 || yy < 0 || xx >= W || yy >= H) return false;
    const ex = bAtTile(xx, yy);
    if (ex && !((kind === 'belt' || kind === 'tunnel') && ex.kind === kind && ex.p === ME() && one) && !((kind === 'splitter' || kind === 'filter') && ex.kind === 'belt' && ex.p === ME()) && !(kind === 'filter' && ex.kind === 'filter' && ex.p === ME())) return false;
    if (S.owner[yy * W + xx] !== ME() + 1) return false;
  }
  if (kind === 'miner') {
    const d = deposit[y * W + x];
    if (!d) return false;
    const t = MINING[d].tech;
    if (t && !S.players[ME()].tech[t]) return false;
  }
  return true;
}
/** Ankerkachel unter der Maus: die Blume (7 Kacheln) ist um den Anker zentriert, kleinere Formen hängen am Anker */
function anchor(_kind: Kind, tx: number, ty: number): [number, number] {
  return [tx, ty];
}
// Band-Weg über Wegpunkte (Start, Anker, Ziel): je Abschnitt zwei Geraden in benachbarten Richtungen, die längere zuerst
function beltPath(wp: [number, number][]): [number, number, number][] {
  const pts: [number, number][] = [wp[0]];
  for (let i = 1; i < wp.length; i++) {
    let [x, y] = wp[i - 1];
    const [bx, by] = wp[i];
    const [d1, a, d2, b] = splitDirs(toQ(bx, by) - toQ(x, y), by - y);
    const run = (d: number, n: number) => {
      for (let k = 0; k < n; k++) {
        [x, y] = step(x, y, d);
        pts.push([x, y]);
      }
    };
    if (a >= b) (run(d1, a), run(d2, b));
    else (run(d2, b), run(d1, a));
  }
  if (pts.length === 1) return [[pts[0][0], pts[0][1], dir]];
  const out: [number, number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const [px, py] = pts[i];
    const d = i < pts.length - 1 ? dirTo(px, py, pts[i + 1][0], pts[i + 1][1]) : out[i - 1][2];
    out.push([px, py, d]);
  }
  return out;
}
const route = (): [number, number][] => [dragStart!, ...anchors, hover!];
/** Beginnt der Zug auf einem eigenen Band (oder Tunnel), das schon irgendwohin liefert, zweigt die neue Strecke davon ab */
function branchStart(path: [number, number, number][]) {
  if (path.length < 2) return false;
  const ex = bAtTile(path[0][0], path[0][1]);
  if (!ex || ex.p !== ME() || (ex.kind !== 'belt' && ex.kind !== 'tunnel')) return false;
  if (ex.kind === 'tunnel') return true;
  const nx = bAtTile(...step(ex.x, ex.y, ex.dir));
  return !!nx && nx.p === ME();
}

/** Druckgebäude, deren Druck im eigenen Kernland verpufft: abgedunkelt und durchgestrichen */
const isWaste = (b: any) => PRESSURE[b.kind] && b.eff !== undefined && b.eff >= 0 && b.eff < CONFIG.waste.below;
function wasteMark(g: Graphics, b: any) {
  if (!isWaste(b)) return;
  footFill(g, b, { color: 0x000000, alpha: 0.35 }, HR - 1);
  const [cx, cy] = bcenter(b);
  const r = bcells(b).length > 1 ? T * 0.8 : T * 0.4;
  g.moveTo(cx - r, cy + r * 0.8).lineTo(cx + r, cy - r * 0.8).stroke({ color: 0xffb020, width: 2.5, alpha: 0.95 });
  g.circle(cx + r - 2, cy - r * 0.8 - 2, 4).fill(0xffb020);
}

function radiusOf(kind: Kind) {
  if (PRESSURE[kind]) return PRESSURE[kind].reach;
  if (kind === 'hq') return CONFIG.hq.reach;
  return 0;
}

function drawOverlay() {
  overlay.clear();
  if (!S || !hover) return;
  const [tx, ty] = hover;
  // Zeigen auf einen Ein- oder Ausstieg: Verbindung zum Gegenstück als Linie
  const hb = bAtTile(tx, ty);
  if (hb && hb.kind === 'tunnel' && hb.link && (watching() || hb.p === ME() || !MP)) {
    const e = hb.uin ? hb : S.blds.find((o: any) => o.id === hb.link);
    if (e) {
      const pts = underPts(e);
      for (let k = 0; k + 1 < pts.length; k++) overlay.moveTo(pts[k][0], pts[k][1]).lineTo(pts[k + 1][0], pts[k + 1][1]).stroke({ color: 0xffe08a, width: 3, alpha: 0.9 });
    }
  }
  if (tool && tool.id === 'tunnel') {
    // Untergrund-Werkzeug: Einstieg gesetzt? Dann Linie zum möglichen Ausstieg
    const ok = canPlace('belt', tx, ty) || !!(digStart && digStart[0] === tx && digStart[1] === ty);
    if (digStart) {
      const [sx, sy] = digStart;
      overlay.moveTo(PX(sx, sy), PY(sy)).lineTo(PX(tx, ty), PY(ty)).stroke({ color: 0x9dff9d, width: 2, alpha: 0.7 });
      drawBuilding(overlay, { kind: 'tunnel', x: sx, y: sy, n: 1, dir, p: ME(), uin: true }, true, true);
      drawBuilding(overlay, { kind: 'tunnel', x: tx, y: ty, n: 1, dir, p: ME(), uin: false }, true, ok);
    } else drawBuilding(overlay, { kind: 'tunnel', x: tx, y: ty, n: 1, dir, p: ME(), uin: true }, true, ok);
    return;
  }
  if (tool && tool.id === 'remove') {
    overlay.poly(hexPts(PX(tx, ty), PY(ty))).stroke({ color: 0xff6b6b, width: 2 });
  } else if (tool && tool.id === 'belt' && dragging && dragStart) {
    const path = beltPath(route());
    for (let k = 0; k < path.length; k++) {
      const [x, y, d] = path[k];
      const ex = bAtTile(x, y);
      if (k > 0 && ex && ex.kind === 'belt') continue;
      if (k === 0 && branchStart(path)) continue;
      drawBuilding(overlay, { kind: 'belt', x, y, n: 1, dir: d, p: ME(), inSide: k === 1 && branchStart(path) ? dirTo(x, y, path[0][0], path[0][1]) : k ? opp(path[k - 1][2]) : undefined }, true, canPlace('belt', x, y));
    }
    for (const [ax, ay] of anchors) overlay.circle(PX(ax, ay), PY(ay), T * 0.28).fill({ color: 0xffd34d, alpha: 0.9 }).stroke({ color: 0x000000, width: 1.5 });
  } else if (tool) {
    const kind = tool.id as Kind;
    const [ax, ay] = anchor(kind, tx, ty);
    const ok = canPlace(kind, ax, ay);
    const r = radiusOf(kind);
    const gb = { kind, x: ax, y: ay, n: size(kind), dir, p: ME(), mult: 0 };
    if (r) {
      // Druck fällt exponentiell: Ringe bei 37 % (reach), 14 % (2x) und 5 % (3x)
      const [cx, cy] = bcenter(gb);
      for (let k = 3; k >= 1; k--) overlay.circle(cx, cy, k * r * T).fill({ color: COL.p0, alpha: 0.05 }).stroke({ color: COL.p0, width: 1.5, alpha: 0.7 / k });
    }
    drawBuilding(overlay, gb, true, ok);
  } else {
    const b = bAtTile(tx, ty);
    if (b) {
      const r = radiusOf(b.kind);
      drawChain(b);
      footOutline(overlay, b, { color: 0xffffff, width: 2, alpha: 0.8 });
      const [cx, cy] = bcenter(b);
      if (r) for (let k = 1; k <= 3; k++) overlay.circle(cx, cy, k * r * T).stroke({ color: pc(b.p), width: 1.5, alpha: 0.7 / k });
    } else overlay.poly(hexPts(PX(tx, ty), PY(ty))).stroke({ color: 0xffffff, width: 1, alpha: 0.4 });
  }
}

// ---------- Zusammenhang einer Kette ----------
// Flussgraph aus dem Snapshot: Band -> Kachel davor; Gebäude -> angrenzende Bänder, die nicht hineinzeigen;
// Bohrer und Verarbeitung -> angrenzende Verarbeitung, die ihre Ware braucht. Tunnel -> nächster Tunnel in Richtung.
let flowTick = -1;
let flowOut: number[][] = [],
  flowIn: number[][] = [];
function buildFlow() {
  if (flowTick === S.tick) return;
  flowTick = S.tick;
  const n = S.blds.length;
  flowOut = Array.from({ length: n }, () => []);
  flowIn = Array.from({ length: n }, () => []);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : occ[y * W + x] - 1);
  const add = (a: number, b: number) => {
    if (a < 0 || b < 0 || a === b || flowOut[a].includes(b)) return;
    flowOut[a].push(b);
    flowIn[b].push(a);
  };
  const outItem = (b: any) => (b.kind === 'miner' ? deposit[b.y * W + b.x] : RECIPES[b.kind]?.output[0] ?? 0);
  S.blds.forEach((b: any, i: number) => {
    if (b.kind === 'belt' || b.kind === 'tunnel') {
      const j = at(...step(b.x, b.y, b.dir));
      if (j >= 0 && S.blds[j].p === b.p) add(i, j);
      if (b.kind === 'tunnel' && b.uin && b.link) {
        const t = S.blds.findIndex((o: any) => o.id === b.link);
        if (t >= 0) add(i, t);
      }
      return;
    }
    if (b.kind === 'hq') return; // das Haupthaus gibt nichts ab
    const item = outItem(b);
    const own = bcells(b);
    const seenN = new Set<number>();
    for (const [x0, y0] of own)
      for (let d = 0; d < 6; d++) {
        const [x, y] = step(x0, y0, d);
        const j = at(x, y);
        if (j < 0 || j === i || seenN.has(j)) continue;
        seenN.add(j);
        const t = S.blds[j];
        if (t.p !== b.p) continue;
        if (t.kind === 'belt' || t.kind === 'tunnel') {
          if (at(...step(t.x, t.y, t.dir)) !== i) add(i, j);
        } else if (item && RECIPES[t.kind] && RECIPES[t.kind].input[item]) add(i, j);
      }
  });
}
function reach(start: number, edges: number[][]) {
  const seen = new Set<number>([start]);
  const q = [start];
  while (q.length) for (const j of edges[q.pop()!]) if (!seen.has(j)) (seen.add(j), q.push(j));
  return seen;
}
function drawChain(b: any) {
  if (tool) return;
  buildFlow();
  const i = S.blds.indexOf(b);
  if (i < 0) return;
  const down = reach(i, flowOut),
    up = reach(i, flowIn);
  if (down.size + up.size <= 2) return;
  // alles andere abdunkeln, Zulieferer cyan, Abnehmer gelb
  S.blds.forEach((o: any, k: number) => {
    if (!down.has(k) && !up.has(k)) footFill(overlay, o, { color: 0x0b0e11, alpha: 0.6 });
  });
  for (const [set, col] of [
    [up, 0x5fe1ff],
    [down, 0xffd34d],
  ] as const)
    for (const k of set) {
      if (k === i) continue;
      const o = S.blds[k];
      footOutline(overlay, o, { color: col, width: o.kind === 'belt' ? 1.5 : 2.5, alpha: 0.9 }, HR - 1);
    }
}

// ---------- Eingabe ----------
const canvas = app.canvas;
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (dragging && anchors.length) {
    anchors.pop();
    drawOverlay();
  }
});
function tileAt(e: PointerEvent | WheelEvent): [number, number] {
  const r = canvas.getBoundingClientRect();
  const p = world.toLocal({ x: e.clientX - r.left, y: e.clientY - r.top });
  return pick(p.x, p.y);
}
let panning: { x: number; y: number; wx: number; wy: number } | null = null;
let spaceDown = false;

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  const t = tileAt(e);
  if (e.button === 1 || (e.button === 0 && spaceDown) || (e.button === 0 && (watching() || (!tool && !bAtTile(...t))))) {
    panning = { x: e.clientX, y: e.clientY, wx: world.x, wy: world.y };
    return;
  }
  if (!S || S.winner >= 0 || watching()) return;
  if (e.button === 2 || (tool && tool.id === 'remove')) {
    removing = true;
    send({ t: 'cmd', cmd: { t: 'remove', p: ME(), x: t[0], y: t[1] } });
    return;
  }
  if (!tool) return;
  if (tool.id === 'tunnel') {
    if (!digStart) digStart = t;
    else {
      if (digStart[0] !== t[0] || digStart[1] !== t[1]) send({ t: 'cmd', cmd: { t: 'dig', p: ME(), x0: digStart[0], y0: digStart[1], x1: t[0], y1: t[1], dir } });
      digStart = null;
    }
    drawOverlay();
    return;
  }
  if (tool.id === 'belt') {
    dragging = true;
    dragStart = t;
    anchors = [];
    return;
  }
  const kind = tool.id as Kind;
  const [ax, ay] = anchor(kind, t[0], t[1]);
  send({ t: 'cmd', cmd: { t: 'place', p: ME(), kind, x: ax, y: ay, dir } });
});
canvas.addEventListener('pointermove', (e) => {
  if (panning) {
    world.position.set(panning.wx + e.clientX - panning.x, panning.wy + e.clientY - panning.y);
    return;
  }
  const t = tileAt(e);
  const changed = !hover || hover[0] !== t[0] || hover[1] !== t[1];
  hover = t;
  if (removing && changed) send({ t: 'cmd', cmd: { t: 'remove', p: ME(), x: t[0], y: t[1] } });
  if (changed) updateInfo();
});
canvas.addEventListener('pointerleave', () => {
  hover = null;
  updateInfo();
});
const endDrag = () => {
  if (dragging && dragStart && hover) {
    const path = beltPath(route());
    const branch = branchStart(path);
    for (let k = 0; k < path.length; k++) {
      const [x, y, d] = path[k];
      // Vorhandene Bänder bleiben beim Ziehen unverändert (Einmündung, Kreuzung). Am Startpunkt wird ein Band, das ins
      // Leere zeigt, weitergeführt und dabei gedreht; mitten in einer Strecke zweigt das neue Band dort ab.
      const ex = bAtTile(x, y);
      if (k > 0 && ex && ex.kind === 'belt') continue;
      if (k === 0 && branch) continue;
      const tap = k === 1 && branch ? dirTo(x, y, path[0][0], path[0][1]) : undefined;
      send({ t: 'cmd', cmd: { t: 'place', p: ME(), kind: 'belt', x, y, dir: d, tap } });
    }
    if (path.length > 1) dir = path[path.length - 1][2];
  }
  dragging = false;
  dragStart = null;
  anchors = [];
  removing = false;
  panning = null;
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const mx = e.clientX - r.left,
      my = e.clientY - r.top;
    const before = world.toLocal({ x: mx, y: my });
    const s = Math.min(3, Math.max(0.3, world.scale.x * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
    world.scale.set(s);
    world.position.set(mx - before.x * s, my - before.y * s);
  },
  { passive: false },
);

const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === ' ') {
    spaceDown = true;
    e.preventDefault();
  }
  if (dragging && dragStart) {
    // Bandziehen: C setzt einen Anker, Rücktaste nimmt den letzten zurück, Esc bricht ab
    if (k === 'c' && hover) {
      const last = anchors[anchors.length - 1] ?? dragStart;
      if (last[0] !== hover[0] || last[1] !== hover[1]) anchors.push([hover[0], hover[1]]);
      drawOverlay();
      return;
    }
    if (k === 'backspace') {
      anchors.pop();
      drawOverlay();
      e.preventDefault();
      return;
    }
    if (k === 'escape') {
      dragging = false;
      dragStart = null;
      anchors = [];
      drawOverlay();
      return;
    }
  }
  keys.add(k);
  const t = watching() ? undefined : TOOLS.find((t) => t.key.toLowerCase() === k);
  if (t) selectTool(tool === t ? null : t);
  if (k === 'r') {
    dir = (dir + (e.shiftKey ? 5 : 1)) % 6;
    drawOverlay();
  }
  if (k === 'escape' && digStart) {
    digStart = null;
    drawOverlay();
    return;
  }
  if (k === 'escape' || k === 'q') selectTool(null);
  if (k === 'u') toggleUnder();
  if (k === 'p') send({ t: 'pause' });
  if (k === 'f') fit();
  if (k === 'v') {
    showUse = !showUse;
    $('usebtn').classList.toggle('on', showUse);
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  if (k === ' ') spaceDown = false;
});
app.ticker.add((tk) => {
  const v = 0.6 * tk.deltaMS;
  if (keys.has('w') || keys.has('arrowup')) world.y += v;
  if (keys.has('s') || keys.has('arrowdown')) world.y -= v;
  if (keys.has('a') || keys.has('arrowleft')) world.x += v;
  if (keys.has('d') || keys.has('arrowright')) world.x -= v;
});

// ---------- UI ----------
const $ = (id: string) => document.getElementById(id)!;
const toolbar = $('tools');
/** Symbol einer Gebäudeart als Bild (Bauleiste, Infokarte): gleiche Farben und Formen wie auf der Karte */
const iconCache = new Map<string, string>();
function iconURL(id: string, p = 0) {
  const key = id + p;
  const hit = iconCache.get(key);
  if (hit) return hit;
  const S2 = 48;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S2;
  const ctx = cv.getContext('2d')!;
  const pen = new CanvasPen(ctx);
  const h = S2 / 2;
  const hx = (r: number) => {
    const pts: number[] = [];
    for (let i = 0; i < 6; i++) pts.push(h + r * Math.cos(((60 * i - 30) * Math.PI) / 180), h + r * Math.sin(((60 * i - 30) * Math.PI) / 180));
    return pts;
  };
  const r = RECIPES[id];
  const c = pc(p);
  if (r) pen.poly(hx(h - 1)).fill({ color: mix(COL.items[r.output[0]], 0x1b2026, 0.35) }).stroke({ color: c, width: 2 });
  else if (PRESSURE[id]) pen.poly(hx(h - 1)).fill({ color: mix(c, 0x10141a, 0.15) }).stroke({ color: 0xffffff, width: 2 });
  else if (id === 'hq') pen.poly(hx(h - 1)).fill({ color: mix(c, 0x10141a, 0.35) }).stroke({ color: 0xffffff, width: 2 });
  else if (id === 'miner') pen.poly(hx(h - 1)).fill({ color: mix(0x8a95a1, 0x1b2026, 0.45) }).stroke({ color: c, width: 2 });
  else if (id !== 'remove') pen.poly(hx(h - 1)).fill({ color: 0x2c333b }).stroke({ color: 0x4a5562, width: 2 });
  glyph(pen, id, h, h, h * 0.62, 0xffffff);
  const url = cv.toDataURL();
  iconCache.set(key, url);
  return url;
}
function toolIcon(id: string) {
  return `<img class="ic" src="${iconURL(id)}" alt="">`;
}
toolbar.innerHTML = TOOLS.map(
  (t, i) =>
    `${i && t.group !== TOOLS[i - 1].group ? '<span class="sep"></span>' : ''}<button class="tool" data-id="${t.id}" title="${t.desc}"><span class="hk">${t.key}</span>${toolIcon(t.id)}<span class="tn">${
      t.id === 'remove' ? 'Abreißen' : KIND_NAME[t.id as Kind]
    }<small class="rate" data-rate="${t.id}"></small></span></button>`,
).join('');
toolbar.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('button');
  if (!btn) return;
  const t = TOOLS.find((t) => t.id === btn.dataset.id)!;
  selectTool(tool === t ? null : t);
});
function selectTool(t: Tool | null) {
  tool = t;
  digStart = null;
  for (const b of toolbar.querySelectorAll('button')) b.classList.toggle('on', !!t && b.dataset.id === t.id);
  canvas.style.cursor = t ? 'crosshair' : 'grab';
  updateInfo();
  drawOverlay();
}

for (const b of document.querySelectorAll<HTMLButtonElement>('[data-speed]'))
  b.addEventListener('click', () => send({ t: 'speed', v: +b.dataset.speed! }));
$('pause').addEventListener('click', () => send({ t: 'pause' }));
// Spielmodus: Du gegen KI oder KI gegen KI, jeweils mit wählbarem KI-Verhalten
const modeSel = $('mode') as HTMLSelectElement,
  ai0Sel = $('ai0') as HTMLSelectElement,
  ai1Sel = $('ai1') as HTMLSelectElement;
const profOpts = Object.entries(CONFIG.aiProfiles)
  .map(([id, p]) => `<option value="${id}">${p.name}</option>`)
  .join('');
ai0Sel.innerHTML = profOpts;
ai1Sel.innerHTML = profOpts;
const params = new URLSearchParams(location.hash.slice(1));
if (params.get('mode') === 'eve') modeSel.value = 'eve';
for (const [sel, key] of [[ai0Sel, 'blau'], [ai1Sel, 'rot']] as const) if (CONFIG.aiProfiles[params.get(key) ?? '']) sel.value = params.get(key)!;
const limitSel = $('limit') as HTMLSelectElement;
limitSel.innerHTML = CONFIG.timeLimitOptions.map((m) => `<option value="${m}">${m ? `Zeitlimit ${m} min` : 'Ohne Zeitlimit'}</option>`).join('');
limitSel.value = String(CONFIG.matchMinutes);
try {
  const sv = localStorage.getItem('ab-limit');
  if (sv && CONFIG.timeLimitOptions.includes(+sv)) limitSel.value = sv;
} catch {}
limitSel.addEventListener('change', () => {
  try {
    localStorage.setItem('ab-limit', limitSel.value);
  } catch {}
  if (MP) toast(MP.host ? 'Das Zeitlimit gilt ab der nächsten Partie im Raum.' : 'Das Zeitlimit legt der Gastgeber fest.');
  else restart();
});
function restart() {
  $('end').hidden = true;
  if (MP) {
    // Mehrspieler: nur der Gastgeber startet neu (der Gast bittet ihn darum)
    if (MP.host) mpRestart();
    else send({ t: 'restart' });
    return;
  }
  if (modeSel.value === 'pvp') {
    modeSel.value = 'pve';
    openOnline();
    return;
  }
  const eve = modeSel.value === 'eve';
  ai0Sel.hidden = !eve;
  ai0Sel.title = 'Verhalten der blauen KI';
  ai1Sel.title = eve ? 'Verhalten der roten KI' : 'Verhalten der KI';
  document.body.classList.toggle('watch', eve);
  if (eve) {
    selectTool(null);
    $('help').hidden = true;
  }
  history.replaceState(null, '', eve ? `#mode=eve&blau=${ai0Sel.value}&rot=${ai1Sel.value}` : location.pathname + location.search);
  send({ t: 'restart', seed: CONFIG.seed, profiles: [eve ? ai0Sel.value : null, ai1Sel.value], limit: +limitSel.value });
}
for (const el of [modeSel, ai0Sel, ai1Sel]) el.addEventListener('change', () => {
  if (MP && el === modeSel && modeSel.value !== 'pvp') {
    mpLeave(true);
    return;
  }
  restart();
});
$('restart').addEventListener('click', restart);
$('again').addEventListener('click', restart);
$('helpbtn').addEventListener('click', () => ($('help').hidden = false));
$('helpclose').addEventListener('click', () => ($('help').hidden = true));
$('fit').addEventListener('click', fit);
function toggleUnder() {
  showUnder = !showUnder;
  $('underbtn').classList.toggle('on', showUnder);
  if (S) drawBuildings();
}
$('underbtn').addEventListener('click', toggleUnder);
$('usebtn').addEventListener('click', () => {
  showUse = !showUse;
  $('usebtn').classList.toggle('on', showUse);
});

// ---------- Upgrade-Regler: ein senkrechter Schieberegler je Kategorie, der Rest geht in Druck ----------
const techBox = $('tech');
const TECHS = FRONT_TECHS;
let techSel = 'pressure';
/** Reglerspalten: eigene als Schieberegler, fremde (KI, Zuschauen) als reine Anzeige in der Seitenfarbe */
const colsHtml = (readonly: boolean) =>
  TECHS.map(
    (id) => `<div class="col" data-col="${id}" title="${CONFIG.tech[id].name}"><span class="pct">0%</span>
      ${readonly ? '<span class="well v"><i></i></span>' : `<input type="range" min="0" max="100" step="${CONFIG.alloc.step}" value="0" data-tech="${id}" aria-label="Anteil für ${CONFIG.tech[id].name}">`}
      <span class="prog"><i></i></span><span class="name">${CONFIG.tech[id].short}</span><span class="lvl"></span></div>`,
  ).join('') +
  `<div class="col" data-col="druck" title="Rest: wird in den Druckgebäuden verbrannt"><span class="pct">100%</span><span class="well"><i></i></span>
    <span class="prog" style="visibility:hidden"></span><span class="name">Druck</span><span class="lvl">Rest</span></div>`;
techBox.innerHTML = colsHtml(false);
const viewBoxes = [0, 1].map((p) => {
  const el = $(`techv${p}`);
  el.innerHTML = colsHtml(true);
  return el;
});
const sliders = [...techBox.querySelectorAll<HTMLInputElement>('input[type=range]')];
let sliding = false;
for (const sl of sliders) {
  sl.addEventListener('pointerdown', () => (sliding = true));
  sl.addEventListener('focus', () => selectTech(sl.dataset.tech!));
  sl.addEventListener('input', () => {
    if (!S) return;
    const id = sl.dataset.tech!;
    const al = S.players[ME()].alloc;
    let others = 0;
    for (const t of TECHS) if (t !== id) others += al[t];
    if (+sl.value > 100 - others) sl.value = String(100 - others);
    if (+sl.value === al[id]) return;
    al[id] = +sl.value; // sofort anzeigen, die Sim bestätigt mit dem nächsten Stand
    send({ t: 'cmd', cmd: { t: 'alloc', p: ME(), tech: id, v: +sl.value } });
    updateTech();
  });
}
window.addEventListener('pointerup', () => (sliding = false));
techBox.addEventListener('click', (e) => {
  const col = (e.target as HTMLElement).closest<HTMLElement>('[data-col]');
  if (col && col.dataset.col !== 'druck') selectTech(col.dataset.col!);
});
function selectTech(id: string) {
  techSel = id;
  updateTech();
}
function paintCols(box: HTMLElement, me: any, sel: string) {
  let sum = 0;
  for (const id of TECHS) {
    const col = box.querySelector<HTMLElement>(`[data-col="${id}"]`)!;
    const sl = col.querySelector('input');
    const v = me.alloc[id];
    sum += v;
    const lvl = me.tech[id];
    const cost = techCost(id, lvl);
    const gate = !!CONFIG.tech[id].needs && !me.tech[CONFIG.tech[id].needs!];
    if (sl) {
      if (!sliding || document.activeElement !== sl) if (+sl.value !== v) sl.value = String(v);
      sl.disabled = !cost || watching();
    } else (col.querySelector('.well i') as HTMLElement).style.height = `${v}%`;
    col.classList.toggle('done', !cost);
    col.classList.toggle('sel', id === sel);
    let have = 0,
      tot = 0;
    if (cost) for (const k in cost) (have += Math.min(cost[k], me.fill[id][+k])), (tot += cost[k]);
    (col.querySelector('.prog i') as HTMLElement).style.width = `${tot ? (have / tot) * 100 : 100}%`;
    const pct = col.querySelector('.pct')!;
    const pt = gate && v ? `${v}%·` : `${v}%`;
    if (pct.textContent !== pt) pct.textContent = pt;
    const multi = CONFIG.tech[id].costs.length > 1 || !!CONFIG.tech[id].endless;
    const lt = !cost ? '✓' : multi ? `St. ${lvl}` : lvl ? '✓' : '';
    const le = col.querySelector('.lvl')!;
    if (le.textContent !== lt) le.textContent = lt;
  }
  const dr = box.querySelector<HTMLElement>('[data-col="druck"]')!;
  dr.querySelector('.pct')!.textContent = `${100 - sum}%`;
  (dr.querySelector('.well i') as HTMLElement).style.height = `${100 - sum}%`;
}
/** Welche Seiten nur angezeigt werden: beim Zuschauen beide, gegen die KI deren Seite; im Online-Spiel bleiben die Regler geheim */
const viewSides = () => (!S ? [] : watching() ? [0, 1] : S.profiles?.[1 - ME()] ? [1 - ME()] : []);
function updateTech() {
  if (!S) return;
  updateResearch();
  // Front-Regler gibt es nicht mehr (Farbkreislauf ersetzt Druckstärke, Bollwerk und Durchbruch)
  for (const p of [0, 1]) {
    viewBoxes[p].hidden = true;
    $(`techv${p}h`).hidden = true;
  }
}

// ---------- Forschung im Haupthaus: gezielt wählen, bezahlt aus dem Lager ----------
const researchBox = $('research');
researchBox.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-research]');
  if (!btn || !S) return;
  send({ t: 'cmd', cmd: { t: 'research', p: ME(), tech: btn.dataset.research! } });
});
let lastResearch = '';
function updateResearch() {
  if (!S) return;
  let html = '';
  if (!watching()) {
    const me = S.players[ME()];
    for (const t of HQ_TECHS) {
      const def = CONFIG.tech[t];
      const lvl = me.tech[t];
      const cost = techCost(t, lvl);
      const multi = def.costs.length > 1 || !!def.endless;
      const title = `${def.name.split(':')[0]}${multi && cost ? ` ${lvl + 1}` : ''}`;
      if (!cost) {
        html += `<div class="rs done"><b>${title}</b><span>✓</span></div>`;
        continue;
      }
      const gate = !!def.needs && !me.tech[def.needs];
      const act = me.research === t;
      let have = 0,
        tot = 0,
        chips = '';
      for (const k in cost) {
        const f = Math.min(cost[k], me.fill[t][+k]);
        have += f;
        tot += cost[k];
        const ok = f + me.store[+k] >= cost[k];
        chips += `<span class="${ok ? 'ok' : ''}"><i class="dot" style="background:${+k ? hex(ITEMS[+k].color) : "conic-gradient(#ff4a4a 0 33%,#3ee06c 0 66%,#4a8dff 0)"}"></i>${f}/${cost[k]} ${costName(+k)}</span>`;
      }
      const what = def.name.includes(':') ? def.name.split(':')[1].trim() : '';
      const btn = gate ? `<span class="lv">braucht ${CONFIG.tech[def.needs!].short}</span>` : `<button data-research="${t}"${act ? ' class="on"' : ''}>${act ? 'läuft' : 'Erforschen'}</button>`;
      html += `<div class="rs${act ? ' act' : ''}${gate ? ' gate' : ''}" title="${what}"><b>${title}</b>${btn}<div class="rc">${chips}</div>${act || have ? `<div class="bar"><i style="width:${(have / tot) * 100}%"></i></div>` : ''}</div>`;
    }
  }
  if (html !== lastResearch) researchBox.innerHTML = lastResearch = html;
}

function fmt(t: number) {
  const s = Math.max(0, Math.floor(t / CONFIG.ticksPerSecond));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function updateHud() {
  // mit Zeitlimit: Restzeit; ohne: gespielte Zeit
  const total = (S.limit ?? 0) * 60 * CONFIG.ticksPerSecond;
  $('time').textContent = total ? fmt(total - S.tick) : fmt(S.tick);
  const tt = total ? `Restzeit (Zeitlimit ${S.limit} min, danach entscheidet das Gebiet)` : 'Gespielte Zeit. Ohne Zeitlimit gewinnt, wer das gegnerische Haupthaus übernimmt.';
  if ($('time').title !== tt) $('time').title = tt;
  const [a, b] = S.terr;
  const all = W * H;
  ($('terr0') as HTMLElement).style.width = `${(a / all) * 100}%`;
  ($('terr1') as HTMLElement).style.width = `${(b / all) * 100}%`;
  const [n0, n1] = NAME();
  $('terrtxt').textContent = `${n0} ${Math.round((a / all) * 100)}% · ${n1} ${Math.round((b / all) * 100)}%`;
  $('hq0l').textContent = watching() ? 'Haupthaus Blau' : pvp() ? (ME() === 0 ? 'Dein Haupthaus' : 'Gegner (Blau)') : 'Dein Haupthaus';
  $('hq1l').textContent = watching() ? 'Haupthaus Rot' : pvp() ? (ME() === 1 ? 'Dein Haupthaus' : 'Gegner (Rot)') : 'KI-Haupthaus';
  updateNetChip();
  const crit = CONFIG.territory.critical,
    max = CONFIG.territory.max;
  for (const p of [0, 1]) {
    const v = S.hq[p];
    const pct = Math.max(0, Math.min(100, ((v + crit) / (max + crit)) * 100));
    ($(`hq${p}`) as HTMLElement).style.width = `${pct}%`;
  }
  $('pause').textContent = S.paused ? 'Weiter' : 'Pause';
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-speed]'))
    btn.classList.toggle('on', !S.paused && +btn.dataset.speed! === S.speed);

  const me = S.players[ME()];
  const storeOf = (st: number[]) =>
    ITEMS.map((it, k) => (!it.raw && k && st[k] ? `<span><i class="dot" style="background:${hex(it.color)}"></i>${st[k]} ${it.name}</span>` : ''))
      .filter(Boolean)
      .join('') || '<span>leer</span>';
  const storeHtml = watching()
    ? [0, 1].map((p) => `<div class="storerow p${p}"><b>${NAME()[p]}</b>${storeOf(S.players[p].store)}</div>`).join('')
    : `<span style="color:var(--dim);font-weight:400">Lager</span>${storeOf(me.store)}`;
  if ($('store').innerHTML !== storeHtml) $('store').innerHTML = storeHtml;
  updateTech();
  techBox.style.display = 'none';
  if (!$('cyclebox').innerHTML) $('cyclebox').innerHTML = cycleHtml();
  $('storehint').hidden = watching();
  ($('store') as HTMLElement).style.flexDirection = watching() ? 'column' : '';
  for (const b of toolbar.querySelectorAll<HTMLButtonElement>('button')) {
    const lk = locked(b.dataset.id!);
    b.classList.toggle('locked', lk);
    if (lk) b.dataset.lock = techFor(b.dataset.id!) === 'tier3' ? 'Stufe 3' : 'Stufe 2';
    const r = b.querySelector<HTMLElement>('.rate')!;
    const cid = b.dataset.id!;
    const txt = CAPS[capGroup(cid)] ? [`${countOwn(cid)}/${capOf(cid, S.players[ME()].tech)}`, shortRate(cid)].filter(Boolean).join(' · ') : shortRate(cid);
    if (r.textContent !== txt) r.textContent = txt;
    const full = `${KIND_NAME[b.dataset.id as Kind] ?? 'Abreißen'} (Taste ${TOOLS.find((t) => t.id === b.dataset.id)!.key})`;
    if (b.title !== full) b.title = full;
  }
  const rt = ['miner', ...Object.keys(RECIPES), ...Object.keys(PRESSURE), 'belt']
    .map((k) => `<b>${KIND_NAME[k as Kind]}</b><span>${rates(k)}</span>`)
    .join('');
  if (rt !== lastRates) $('rates').innerHTML = lastRates = rt;
  // Ist-Werte je Gebäudeart (eigene Seite; beim Zuschauen beide Seiten)
  const sides = watching() ? [0, 1] : [ME()];
  let lv = '';
  for (const p of sides) {
    const agg = new Map<string, { n: number; use: number[]; made: number[]; busy: number }>();
    for (const b of S.blds) {
      if (b.p !== p || b.busy === undefined) continue;
      let a = agg.get(b.kind);
      if (!a) agg.set(b.kind, (a = { n: 0, use: new Array(ITEMS.length).fill(0), made: new Array(ITEMS.length).fill(0), busy: 0 }));
      a.n++;
      a.busy += b.busy;
      b.use.forEach((v: number, k: number) => (a!.use[k] += v));
      b.made.forEach((v: number, k: number) => (a!.made[k] += v));
    }
    if (watching()) lv += `<b class="p${p}" style="grid-column:1/-1">${NAME()[p]}</b>`;
    for (const k of ['hq', 'miner', ...Object.keys(RECIPES), ...Object.keys(PRESSURE)]) {
      const a = agg.get(k);
      if (!a) continue;
      const u = perMinTxt(a.use),
        m = perMinTxt(a.made);
      const txt =
        k === 'hq'
          ? u ? `Lager +${u}/min` : 'keine Lieferungen'
          : [u ? `− ${u}/min` : k === 'miner' ? '' : 'kein Verbrauch', m ? `+ ${m}/min` : '', `Ø ${Math.round(a.busy / a.n)}% ausgelastet`].filter(Boolean).join(' · ');
      lv += `<b>${a.n}× ${KIND_NAME[k as Kind]}</b><span>${txt}</span>`;
    }
    const waste = S.blds.filter((b: any) => b.p === p && isWaste(b)).length;
    if (waste) lv += `<b style="color:#ffb020">${waste}× verpufft</b><span>Druckgebäude im Kernland (Wirkung unter ${CONFIG.waste.below} %): abbauen, Zuleitung an die Front oder ins Haupthaus</span>`;
  }
  if (!lv) lv = '<span style="grid-column:1/-1">noch keine Gebäude</span>';
  if (lv !== lastLive) $('live').innerHTML = lastLive = lv;
  const techLine = (p: number) => {
    const t = S.players[p].tech;
    const prof = S.profiles[p] ? ` (${CONFIG.aiProfiles[S.profiles[p]]?.name ?? S.profiles[p]})` : '';
    const rs = S.players[p].research;
    const lvls = HQ_TECHS.filter((id) => id !== 'tier2' && id !== 'tier3')
      .map((id) => `${CONFIG.tech[id].short} ${t[id] ?? 0}`)
      .join(' · ');
    return `<span class="p${p}"><b>${NAME()[p]}${prof}</b>: Stufe ${t.tier3 ? 3 : t.tier2 ? 2 : 1}<br>${lvls}<br>${rs ? `forscht: <b>${CONFIG.tech[rs].name}</b>` : 'forscht: nichts (spart)'}</span>`;
  };
  const aiHtml = (watching() ? [0, 1] : [1 - ME()]).map(techLine).join('');
  if ($('aitech').innerHTML !== aiHtml) $('aitech').innerHTML = aiHtml;

  for (const ev of S.events) toast(ev);
  if (S.winner >= 0 && $('end').hidden) {
    $('end').hidden = false;
    $('endtitle').textContent = watching()
      ? S.winner === 2 ? 'Unentschieden' : `${NAME()[S.winner]} gewinnt`
      : S.winner === 2 ? 'Unentschieden' : S.winner === ME() ? 'Gewonnen' : 'Verloren';
    $('endtxt').textContent = `${S.endReason}. Gebiet: ${n0} ${a}, ${n1} ${b} Kacheln.`;
  }
}

function toast(txt: string) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = txt;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

/** Farbkreislauf als kleine Grafik: Blau schlägt Rot, Rot schlägt Grün, Grün schlägt Blau */
function cycleHtml() {
  const d = (k: number) => `<i class="dot" style="background:${hex(ITEMS[k].color)}"></i>`;
  return `<div class="cycle">${d(ITEM.sapphire)}Blau <em>schlägt</em> ${d(ITEM.ruby)}Rot <em>schlägt</em> ${d(ITEM.emerald)}Grün <em>schlägt</em> ${d(ITEM.sapphire)}Blau <small>Trifft in einer Zone Druck auf Druck, zählt die unterlegene Farbe gar nicht, gleiche Farben stehen 50:50. Mischsteine wirken mit beiden Farben. ${d(ITEM.prism)}Prisma (Stufe 3) wird nie ausgekontert.</small></div>`;
}
// ---------- Infokarte: zeigt beim Bauen und beim Zeigen auf ein Gebäude nur, was für dieses Gebäude zählt ----------
const CAT_NAME = (k: string) =>
  k === 'hq' ? 'Haupthaus' : RECIPES[k] ? 'Verarbeitung' : PRESSURE[k] ? 'Druck' : k === 'miner' ? 'Gewinnung' : k === 'remove' ? 'Werkzeug' : 'Logistik';
const PURPOSE: Record<string, string> = {
  hq: 'Dein Herz. Fällt es, ist die Partie verloren. Lieferungen hierher gehen ins Lager für Upgrades.',
  belt: 'Transportiert Waren. Ziehen legt eine Strecke. Auf ein Band ziehen führt zusammen, von einem Band wegziehen zweigt ab (abwechselnd).',
  tunnel: 'Führt ein Band bis zu 5 Felder unter anderen hindurch.',
  splitter: 'Verteilt Waren abwechselnd auf alle wegführenden Bänder.',
  miner: 'Fördert das Vorkommen, auf dem er steht.',
  outpost: 'Schiebt die Grenze weit, aber sanft.',
  tower: 'Hält eine kleine Fläche sehr fest.',
  remove: 'Eigene Gebäude entfernen (auch Rechtsklick).',
};
const chip = (k: number, n?: number | string) => `<span class="chip"><i class="dot" style="background:${hex(ITEMS[k].color)}"></i>${n !== undefined ? `${n} ` : ''}${ITEM_NAME[k]}</span>`;
const kv = (k: string, v: string) => `<div class="kv2"><span>${k}</span><b>${v}</b></div>`;
function cardHtml(kind: string, b?: any): string {
  const owner = b ? (watching() || pvp() ? NAME()[b.p] : b.p === ME() ? 'deins' : 'Gegner') : '';
  let h = `<div class="ch"><img src="${iconURL(kind, b ? b.p : ME())}" alt=""><div><b>${kind === 'remove' ? 'Abreißen' : KIND_NAME[kind as Kind]}</b><small>${CAT_NAME(kind)}${owner ? ` · ${owner}` : ''}</small></div></div>`;
  h += `<p>${PURPOSE[kind] ?? (RECIPES[kind] ? (kind === 'mixRGB' ? `Verbindet alle drei Farben zu ${ITEM_NAME[RECIPES[kind].output[0]]}: dreifacher Druck, wird nie ausgekontert.` : kind.startsWith('mix') ? `Verbindet zwei Farben zu ${ITEM_NAME[RECIPES[kind].output[0]]}: wirkt mit beiden Farben und doppeltem Druck.` : `Schleift ${ITEM_NAME[+Object.keys(RECIPES[kind].input)[0]]} zu ${ITEM_NAME[RECIPES[kind].output[0]]}.`) : '')}</p>`;
  const r = RECIPES[kind],
    pr = PRESSURE[kind];
  const tech = S ? S.players[b ? b.p : ME()].tech : { pressure: 0, miner: 0 };
  if (r) {
    const c = perMin(r.time);
    const ins = Object.entries(r.input).map(([i, q]) => chip(+i, Math.round(q * c * 10) / 10)).join('<em>+</em>');
    h += `<div class="flowrow">${ins}<em>→</em>${chip(r.output[0], Math.round(r.output[1] * c * 10) / 10)}<small>pro Minute</small></div>`;
    h += kv('Größe', `${r.n} Felder`);
  } else if (pr) {
    h += `<div class="flowrow">${[ITEM.ruby, ITEM.emerald, ITEM.sapphire].map((f) => chip(f)).join('<em>/</em>')}<small>${perMin(pr.burnTicks)} Stück pro Minute · Druck ${pr.strength}</small></div>`;
    h += `<div class="flowrow">${[ITEM.amber, ITEM.amethyst, ITEM.turquoise].map((f) => chip(f)).join('<em>/</em>')}<small>Mischsteine: Druck ${pr.strength * 2}, wirken mit beiden Farben</small></div>`;
    h += cycleHtml();
    h += kv('Reichweite', `${pr.reach} Felder`);
    h += kv('Aufbau', `${Math.round(pr.buildTicks / CONFIG.ticksPerSecond)} s`);
  } else if (kind === 'miner') {
    const f = (100 + CONFIG.minerTechBonus * tech.miner) / 100;
    const dep = b ? deposit[b.y * W + b.x] : 0;
    const list = dep ? [[String(dep), MINING[dep]] as const] : Object.entries(MINING);
    h += `<div class="flowrow">${list.map(([i, m]) => chip(+i, Math.round(perMin(m.time) * f * 10) / 10)).join('<em>/</em>')}<small>pro Minute</small></div>`;
  } else if (kind === 'belt' || kind === 'tunnel') h += kv('Durchsatz', rates('belt'));
  if (!b && CAPS[capGroup(kind)] && S) h += `<div class="${atCap(kind) ? 'warn' : 'muted'}">${capGroup(kind) === 'transport' ? 'Transportteile' : 'Gebaut'} ${countOwn(kind)} von ${capOf(kind, S.players[ME()].tech)}${atCap(kind) ? ': Limit erreicht, mehr per Forschung im Haupthaus' : ''}</div>`;
  if (!b && locked(kind)) h += `<div class="warn">Gesperrt: erst ${techFor(kind) === 'tier3' ? 'Stufe 3' : 'Stufe 2'} im Haupthaus erforschen</div>`;
  if (b && b.busy !== undefined && kind !== 'hq') {
    if (kind === 'filter' && b.dep) h += `<div class="chips"><span><i class="dot" style="background:${hex(ITEMS[b.dep].color)}"></i>${ITEM_NAME[b.dep]} läuft geradeaus</span></div>`;
    const st = RECIPES[kind] ? (b.timer > 0 ? 'arbeitet' : 'wartet auf Waren') : pr ? (b.mult > 0 ? `brennt ${ITEMS.find((x) => x.fuel === b.mult)?.name ?? ''}` : 'ohne Brennstoff') : '';
    h += `<div class="busy"><span>Auslastung${st ? ` · ${st}` : ''}</span><b>${b.busy}%</b><div class="bar"><i style="width:${Math.min(100, b.busy)}%;background:${hex(busyColor(b.busy))}"></i></div></div>`;
  }
  if (b && pr) {
    if (b.build < 1) h += kv('Aufbau', `${Math.floor(b.build * 100)}%`);
    if (b.eff >= 0) h += isWaste(b) ? `<div class="warn">Verpufft (Wirkung ${b.eff}%): steht im eigenen Kernland. Abreißen und die Zuleitung an die Front legen.</div>` : kv('Wirkung', `${b.eff}%`);
  }
  if (b && b.inv) {
    const inv = b.inv
      .map((n: number, k: number) => (n ? chip(k, n) : ''))
      .filter(Boolean)
      .join('');
    if (inv) h += `<div class="flowrow"><small>Lager</small>${inv}</div>`;
  }
  return h;
}
let lastCard = '';
function updateInfo() {
  const info = $('info');
  const card = $('card');
  let html = '';
  if (!S || !hover) {
    info.textContent = watching() ? 'Zuschauen: Ziehen verschiebt, Mausrad zoomt, über ein Gebäude fahren zeigt seine Karte.' : 'Gebäude unten wählen (Tasten 1–0) oder über die Karte fahren. Ziehen verschiebt, Mausrad zoomt.';
    if (tool) html = cardHtml(tool.id);
  } else {
    const [x, y] = hover;
    if (x < 0 || y < 0 || x >= W || y >= H) info.textContent = '';
    else {
      const i = y * W + x;
      const v = S.v[i];
      const own = watching() ? ['neutral', 'Blau', 'Rot'][S.owner[i]] : pvp() ? ['neutral', ...NAME()][S.owner[i]] : ['neutral', 'dein Gebiet', 'KI-Gebiet'][S.owner[i]];
      const dep = deposit[i] ? ` · ${ITEM_NAME[deposit[i]]}-Vorkommen` : '';
      info.textContent = `${own} · Besitz ${v > 0 ? '+' : ''}${Math.round(v / 10)}% · Druck ${NAME()[0]} ${Math.round(S.pp[i] / 10)} / ${NAME()[1]} ${Math.round(S.pa[i] / 10)}${S.ep && (S.ep[i] || S.ea[i]) ? ` · Belagerung ${NAME()[0]} ${Math.round(S.ep[i] / 10)} / ${NAME()[1]} ${Math.round(S.ea[i] / 10)}` : ''}${dep}`;
      const b = bAtTile(x, y);
      if (tool) html = cardHtml(tool.id);
      else if (b) html = cardHtml(b.kind, b);
    }
  }
  if (html !== lastCard) card.innerHTML = lastCard = html;
  card.hidden = !html;
}

// ---------- Worker-Nachrichten ----------
worker = new SimWorker();
worker.onmessage = (e: MessageEvent) => {
  const m = e.data;
  if (m.t === 'insync' || m.t === 'desync') netStats[m.t as 'insync' | 'desync']++;
  if (mpFromWorker(m)) return;
  if (m.t === 'stats') {
    $('statscard').innerHTML = renderStats(m, NAME());
    $('statsclose').onclick = () => ($('statsm').hidden = true);
    $('statsm').hidden = false;
    return;
  }
  if (m.t === 'init') {
    $('end').hidden = true;
    W = m.w;
    H = m.h;
    deposit = m.deposit;
    zoneOf = m.zoneOf;
    occ = new Int32Array(W * H);
    lastOwnerKey = '';
    for (const t of labels.values()) t.destroy();
    labels.clear();
    setupWorld();
  } else if (m.t === 'state') {
    S = m;
    occ.fill(0);
    S.blds.forEach((b: any, k: number) => {
      for (const [xx, yy] of bcells(b)) if (xx >= 0 && yy >= 0 && xx < W && yy < H) occ[yy * W + xx] = k + 1;
    });
    drawOwnership();
    const alive = new Set<number>();
    for (const b of S.blds)
      if (b.kind === 'belt' || b.kind === 'tunnel') {
        alive.add(b.id);
        if (b.item) beltWare.set(b.id, b.item);
      }
    if (beltWare.size > alive.size) for (const id of beltWare.keys()) if (!alive.has(id)) beltWare.delete(id);
    linkBelts();
    drawBuildings();
    drawItems();
    drawOverlay();
    updateHud();
    updateInfo();
  }
};

// Auswertung: jederzeit gegen die KI und beim Zuschauen, online erst nach Spielende (sonst sähe man die Regler des Gegners)
const openStats = () => {
  if (pvp() && (!S || S.winner < 0)) return toast('Die Auswertung gibt es im Online-Spiel nach Spielende.');
  send({ t: 'stats' });
};
$('statsbtn').addEventListener('click', openStats);
$('endstats').addEventListener('click', openStats);
window.addEventListener('resize', () => setTimeout(fit, 50));
selectTool(null);
setupOnline();
(window as any).__dbg = { world, T, deposit: () => deposit, canvas, send, S: () => S, net: () => netStats };

if (!MP && (modeSel.value === 'eve' || +limitSel.value !== CONFIG.matchMinutes)) restart();

// ---------- Mehrspieler-Oberfläche ----------
function openOnline() {
  const sv = mpSaved();
  const card = $('mpcard');
  card.innerHTML = `<h2>Online gegen einen Menschen</h2>
    <p>Zwei Browser verbinden sich direkt miteinander. Wer den Raum erstellt, spielt <b class="p0">Blau</b> (links) und gibt Pause und Tempo vor; wer beitritt, spielt <b class="p1">Rot</b> (rechts).</p>
    <h3>Raum erstellen</h3><p><button id="mphost" class="on">Raum erstellen</button></p>
    <h3>Mitspielen</h3><p class="mprow"><input id="mpcode" maxlength="5" placeholder="Code" autocomplete="off" spellcheck="false"><button id="mpjoin" class="on">Beitreten</button></p>
    ${sv ? `<h3>Laufende Partie</h3><p>Raum ${sv.code.toUpperCase()} (${sv.host ? 'Gastgeber' : 'Gast'}) <button id="mpresume">Partie fortsetzen</button></p>` : ''}
    <p style="margin-top:14px"><button id="mpclose">Schließen</button></p>`;
  $('mpwait').hidden = false;
  $('mphost').onclick = () => mpHost();
  $('mpjoin').onclick = () => mpJoin(($('mpcode') as HTMLInputElement).value);
  ($('mpcode') as HTMLInputElement).onkeydown = (e) => e.key === 'Enter' && mpJoin(($('mpcode') as HTMLInputElement).value);
  if (sv) $('mpresume').onclick = () => mpResume();
  $('mpclose').onclick = () => ($('mpwait').hidden = true);
}
function mpStatus(title: string | null, html = '', buttons: { label: string; act: () => void; primary?: boolean }[] = []) {
  if (title === null) {
    $('mpwait').hidden = true;
    return;
  }
  const card = $('mpcard');
  card.innerHTML = `<h2>${title}</h2>${html}<p class="mpbtns"></p>`;
  const row = card.querySelector('.mpbtns')!;
  for (const b of buttons) {
    const el = document.createElement('button');
    el.textContent = b.label;
    if (b.primary) el.className = 'on';
    el.onclick = b.act;
    row.appendChild(el);
  }
  $('help').hidden = true;
  $('mpwait').hidden = false;
}
let lastChip = '';
function updateNetChip() {
  const chip = $('netchip');
  let txt = '',
    cls = '';
  if (MP) {
    txt = `Raum ${MP.code.toUpperCase()} · ${MP.online ? 'online' : 'offline'}`;
    cls = MP.online ? 'ok' : 'bad';
    if (S?.netWait) {
      txt += ' · wartet auf Mitspieler';
      cls = 'bad';
    } else if (S && S.behind > 40) txt += ' · holt auf';
  }
  if (txt + cls !== lastChip) {
    lastChip = txt + cls;
    chip.textContent = txt;
    chip.className = cls;
    chip.hidden = !txt;
    modeSel.value = MP ? 'pvp' : modeSel.value === 'pvp' ? 'pve' : modeSel.value;
    document.body.classList.toggle('pvp', !!MP);
    if (MP) ai0Sel.hidden = true;
  }
}
function setupOnline() {
  mpInit({
    toWorker: (m) => worker.postMessage(m),
    status: mpStatus,
    toast,
    chip: updateNetChip,
    limit: () => +limitSel.value,
  });
  $('netchip').onclick = () => {
    if (!MP) return;
    mpStatus(`Raum ${MP.code.toUpperCase()}`, `<p>Du spielst ${MP.me === 0 ? '<b class="p0">Blau</b> und bist Gastgeber' : '<b class="p1">Rot</b>'}. Verbindung: ${MP.online ? 'online' : 'offline'}.</p>`, [
      { label: 'Weiterspielen', primary: true, act: () => mpStatus(null) },
      { label: 'Raum verlassen', act: () => mpLeave(true) },
    ]);
  };
  const code = new URLSearchParams(location.search).get('raum');
  if (code) {
    history.replaceState(null, '', location.pathname + location.hash);
    $('help').hidden = true;
    mpJoin(code);
  } else if (mpSaved()) openOnline();
}

// Version sichtbar machen und prüfen, ob schon eine neuere veröffentlicht ist (Browser-Cache)
const VERSION = '0.33';
$('ver').textContent = `Prototyp ${VERSION} · ${BUILD.slice(0, 7)}`;
async function checkVersion() {
  try {
    const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return;
    const v = await r.json();
    if (v.build && BUILD !== 'dev' && v.build !== BUILD) $('newver').hidden = false;
  } catch {}
}
$('reload').addEventListener('click', () => location.reload());
checkVersion();
setInterval(checkVersion, 60000);
