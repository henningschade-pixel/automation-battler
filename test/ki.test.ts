// Etappe 5. Die schnellen Prüfungen laufen immer; die Abnahme mit 20 Partien dauert viele Minuten und läuft
// nur auf Wunsch: KI_PARTIEN=20 npx vitest run --dir test ki (KI_AB wählt die erste Partie).
import { describe, expect, it } from 'vitest';
import { TICKS_PRO_SEKUNDE, Profil } from '../src/config';
import { KI } from '../src/sim/ki';
import { parse } from '../src/sim/formen';
import { feld, gegen, H, nachbar, W } from '../src/sim/raster';
import { Sim } from '../src/sim/sim';

const MINUTE = 60 * TICKS_PRO_SEKUNDE;
const PROFILE: Profil[] = ['normal', 'aggressiv', 'oekonom'];
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

/** Partie spielen; ab und zu Luft holen, damit der Testläufer erreichbar bleibt */
async function spiele(s: Sim, ki: KI[], ticks: number, nach?: () => void) {
  while (s.tick < ticks && s.sieger < 0) {
    for (const k of ki) k.schritt(s);
    s.schritt();
    nach?.();
    if (s.tick % 2000 === 0) await new Promise((r) => setTimeout(r));
  }
}

describe('KI-Gegner', () => {
  it('erreicht allein Stufe 3, liefert an die Front und dehnt ihr Gebiet aus', { timeout: 120000 }, async () => {
    const s = new Sim(1), ki = new KI(1, 'normal');
    const start = () => s.gebiet.anteile()[1];
    const anfang = start();
    // die meisten Posten zugleich: beim Ausbau auf die nächste Stufe reißt die KI ihre Abnehmer kurz ab
    let posten = 0;
    await spiele(s, [ki], 20 * MINUTE, () => (posten = Math.max(posten, s.posten(1))));
    expect(s.stufe(1)).toBeGreaterThanOrEqual(3);
    expect(posten).toBeGreaterThan(1);
    expect(start()).toBeGreaterThan(anfang);
    expect(s.seiten[1].geliefert[1]).toBeGreaterThan(0);
  });

  it('baut auf Stufe 1 nur ein Band je Linie, ohne sich zu teilen und wieder zu treffen', { timeout: 60000 }, async () => {
    const s = new Sim(1), ki = new KI(0, 'normal') as any;
    await spiele(s, [ki], MINUTE);
    const erste = ki.linien.map((l: any) => l.module[0]);
    expect(erste.length).toBeGreaterThan(0);
    for (const m of erste) {
      // der Ausgang des Moduls ist nur dann ein Verteiler, wenn dort wirklich mehrere Wege beginnen
      const aus = m.befehle.find((c: { x: number; y: number }) => c.x === m.x + m.plan.ausgang.x && c.y === m.y + m.plan.ausgang.y);
      expect(m.befehle.filter((c: { art?: string }) => c.art === 'verteiler').length).toBe(aus.art === 'verteiler' ? 1 : 0);
      expect(m.breite).toBeGreaterThan(1); // die Breite bleibt: mehrere Extraktoren auf dem einen Band
      expect(m.zuleitungen.length).toBe(m.breite);
    }
  });

  it('setzt Verteiler nur dorthin, wo sich ein Band wirklich teilt', { timeout: 60000 }, async () => {
    for (const seed of [1, 2]) {
      const s = new Sim(seed, { wechselnd: true }), ki = [new KI(0, 'normal'), new KI(1, 'aggressiv')];
      await spiele(s, ki, 2 * MINUTE);
      const transport = ['band', 'verteiler', 'filter', 'untergrund'];
      for (const v of [...s.bauten.values()].filter((b) => b.art === 'verteiler')) {
        const ab = [0, 1, 2, 3].filter((d) => {
          const t = s.bauten.get(s.belegt[nachbar(v.felder[0], d)]);
          return t && transport.includes(t.art) && s.passtTransport(t, d) && (t.art !== 'band' || t.dir === d || v.her !== gegen(d));
        });
        expect(ab.length, `Verteiler bei ${v.x},${v.y}`).toBeGreaterThan(1);
      }
    }
  });

  it('gräbt nur unter echten Hindernissen und ebnet verwaiste Brücken ein', () => {
    const s = new Sim(1), ki = new KI(0, 'normal') as any;
    s.seiten[0].forschung.tunnel = 1; // ohne Ausbau gäbe es keine Brücken
    // ein eigenes rechteckiges Vorkommen, damit die Strecke unten nicht vom Kartenbild abhängt
    s.vorkommen.fill(0);
    for (let y = 45; y < 48; y++) for (let x = 12; x < 20; x++) s.vorkommen[feld(x, y)] = parse('CuCuCuCu');
    const frei = (f: number) => !s.belegt[f] && !s.vorkommen[f] && !s.loch[f] && s.eigen(0, f);
    const nah = (f: number) => [-2, -1, 0, 1, 2].some((j) => [-2, -1, 0, 1, 2].some((i) => s.vorkommen[f + i + j * W]));
    // eine freie Strecke von 10 Feldern direkt am Vorkommen, mit Platz zum Ausweichen
    let a = -1;
    for (let f = 0; f < W * H && a < 0; f++) {
      const reihe = Array.from({ length: 10 }, (_, i) => f + i);
      if (reihe.every((g) => frei(g)) && reihe.slice(2, 8).every(nah) && reihe.every((g) => !nah(g + 4 * W) && frei(g + 4 * W))) a = f;
    }
    expect(a).toBeGreaterThanOrEqual(0);
    // ein Gang ohne Ausweg zur Seite
    for (const zeile of [a - W, a + W]) for (let f = zeile; f < zeile + 10; f++) if (!s.belegt[f] && !s.loch[f]) s.setze('band', 0, f % W, Math.floor(f / W), 0);
    const suche = () => ki.weg(s, [{ f: a, d: 0 }], new Set([a + 9]));
    expect(suche().befehle.filter((c: { t: string }) => c.t === 'dig')).toEqual([]);
    // eine Mauer quer zur Strecke: jetzt lohnt die Brücke
    const mauer = [];
    for (let j = -12; j <= 12; j++) {
      const f = a + 4 + j * W;
      if (f >= 0 && f < W * H && !s.belegt[f] && !s.loch[f]) mauer.push(s.setze('band', 0, f % W, Math.floor(f / W), 1));
    }
    const weg = suche();
    expect(weg.befehle.some((c: { t: string }) => c.t === 'dig')).toBe(true);
    const zug = { befehle: weg.befehle, fehltSeit: 0 };
    expect(ki.baue(s, zug.befehle)).toBe(true);
    ki.linien = [{ module: [], abnehmer: [zug] }];
    ki.ebne(s);
    expect(s.bei((a + 4) % W, Math.floor(a / W))!.art).toBe('band');
    expect([...s.bauten.values()].some((b) => b.art === 'untergrund')).toBe(true);
    for (const b of mauer) s.entferne(b);
    ki.ebne(s);
    expect([...s.bauten.values()].some((b) => b.art === 'untergrund')).toBe(false);
    expect(zug.befehle.every((c: { t: string }) => c.t === 'place' && ki.steht(s, c))).toBe(true);
  });

  it('legt Extraktoren nach, wenn ihre Maschinen schneller werden', { timeout: 120000 }, async () => {
    const lauf = async (maschine: number) => {
      const s = new Sim(1), ki = new KI(0, 'normal') as any;
      await spiele(s, [ki], 6 * MINUTE);
      s.seiten[0].forschung.maschine = maschine;
      s.seiten[0].forschung.band = 3; // sonst trägt das Zuband nur vier Extraktoren
      await spiele(s, [ki], 10 * MINUTE);
      // Extraktorwege je Eingang im Verhältnis zur Breite des Blocks
      return Math.max(...ki.linien.flatMap((l: any) => l.module.map((m: any) => {
        const je = new Map<number, number>();
        for (const z of m.zuleitungen) if (z.eingang !== undefined) je.set(z.eingang, (je.get(z.eingang) ?? 0) + 1);
        return Math.max(0, ...je.values()) / m.breite;
      })));
    };
    expect(await lauf(3)).toBeGreaterThan(await lauf(0));
  });

  it('zwei KI spielen auf zwei Rechnern gleich', { timeout: 120000 }, async () => {
    const lauf = async () => {
      const s = new Sim(7);
      await spiele(s, [new KI(0, 'aggressiv'), new KI(1, 'oekonom')], 8 * MINUTE);
      return s.pruefsumme();
    };
    expect(await lauf()).toBe(await lauf());
  });

  it('baut ihre zerstörten Bänder wieder auf', { timeout: 60000 }, async () => {
    const s = new Sim(1), ki = new KI(0, 'normal');
    await spiele(s, [ki], 2 * MINUTE);
    const baender = () => [...s.bauten.values()].filter((b) => b.art === 'band' && b.p === 0);
    const vorher = baender().length;
    for (const b of baender().slice(0, 5)) s.entferne(b);
    await spiele(s, [ki], s.tick + 5 * TICKS_PRO_SEKUNDE);
    expect(baender().length).toBeGreaterThanOrEqual(vorher);
  });
});

// Gemessen ohne Gegendruck: fällt der leere gegnerische Vortex, läuft die Partie für die Messung weiter.
const anzahl = Number(env.KI_PARTIEN ?? 0), ab = Number(env.KI_AB ?? 0);
describe.runIf(anzahl > 0)('Abnahme über viele Partien', () => {
  const stufen: number[] = [];
  it.each(Array.from({ length: anzahl }, (_, i) => ab + i))('Partie %i', { timeout: 300000 }, async (i) => {
    const s = new Sim(i + 1, { wechselnd: true }), ki = new KI(0, PROFILE[i % 3]);
    let pause = 0;
    while (s.tick < 40 * MINUTE) {
      await spiele(s, [ki], 40 * MINUTE, () => (pause = Math.max(pause, s.tick - ki.zuletzt)));
      s.sieger = -1;
    }
    stufen.push(s.stufe(0));
    console.log(`Partie ${i} ${ki.profil}: Stufe ${s.stufe(0)}, längste Pause ${(pause / MINUTE).toFixed(1)} min`);
    expect(s.stufe(0)).toBeGreaterThanOrEqual(3);
    expect(pause).toBeLessThanOrEqual(3 * MINUTE);
  });
  it('erreicht in mindestens drei Vierteln davon Stufe 5', () => {
    expect(stufen.filter((n) => n === 5).length, stufen.join()).toBeGreaterThanOrEqual(Math.ceil(anzahl * 0.75));
  });
});
