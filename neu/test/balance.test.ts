// Testreihen zum Balancing der Upgrades, KI gegen KI. Läuft nur auf Wunsch und dauert lange:
//   BALANCE_AUS=serie.jsonl BALANCE_PARTIEN=16 BALANCE_TEIL=0/4 npx vitest run --dir neu/test balance
// Je Variante spielt Seite A mit geänderter Forschung gegen die unveränderte KI, je Startwert auf beiden Seiten.
// ohne-X: A erforscht X nie. frueh-X: A kauft zwei Schritte X gleich nach den ersten beiden Forschungen.
// BALANCE_VARIANTEN wählt aus (mit Komma getrennt). Auswertung: BALANCE_LESEN=a.jsonl,b.jsonl
// @ts-ignore: ohne Node-Typen im Projekt, die Datei läuft nur unter Vitest
import { appendFileSync, readFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { Forschung, FORSCHUNG, KI_PROFILE, Profil, TICKS_PRO_SEKUNDE } from '../src/config';
import { ZH, ZW } from '../src/sim/gebiet';
import { KI } from '../src/sim/ki';
import { Sim } from '../src/sim/sim';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const PROFILE: Profil[] = ['normal', 'aggressiv', 'oekonom'];
const UPGRADES = (Object.keys(FORSCHUNG) as Forschung[]).filter((w) => w !== 'stufe');
const VARIANTEN = env.BALANCE_VARIANTEN?.split(',') ?? ['gleich', ...UPGRADES.flatMap((u) => [`ohne-${u}`, `frueh-${u}`])];
const MINUTE = 60 * TICKS_PRO_SEKUNDE;

function kiA(p: number, profil: Profil, variante: string): KI {
  const [art, was] = variante.split('-') as [string, Forschung];
  if (art === 'ohne') return new KI(p, profil, [was]);
  if (art !== 'frueh') return new KI(p, profil);
  const basis = KI_PROFILE[profil], liste: Forschung[] = [...basis.reihenfolge];
  liste.splice(2, 0, was, was);
  const name = `${profil}+${was}`;
  (KI_PROFILE as unknown as Record<string, object>)[name] = { ...basis, reihenfolge: liste };
  return new KI(p, name as Profil);
}

async function partie(seed: number, variante: string, seiteA: number, profil: Profil) {
  const s = new Sim(seed, { wechselnd: true });
  const ki = [0, 1].map((p) => (p === seiteA ? kiA(p, profil, variante) : new KI(p, profil)));
  const anteil = () => { const a = s.gebiet.anteile(); return Math.round(((a[seiteA] - a[1 - seiteA]) * 1000) / (ZW * ZH)) / 10; };
  const vorsprung: number[] = []; // Gebiet A minus Gebiet B in % der Karte, alle 10 Minuten
  while (s.sieger < 0) {
    for (const k of ki) k.schritt(s);
    s.schritt();
    if (s.tick % (10 * MINUTE) === 0) vorsprung.push(anteil());
    if (s.tick % 2000 === 0) await new Promise((r) => setTimeout(r));
  }
  const seite = (p: number) => ({ f: s.seiten[p].forschung, geliefert: s.seiten[p].geliefert, posten: s.posten(p) });
  return {
    variante, seed, seiteA, profil,
    sieger: s.sieger === 2 ? 'unentschieden' : s.sieger === seiteA ? 'A' : 'B',
    grund: s.grund, minute: Math.round(s.tick / MINUTE), gebiet: anteil(), vorsprung,
    a: seite(seiteA), b: seite(1 - seiteA),
  };
}

const anzahl = Number(env.BALANCE_PARTIEN ?? 0);
describe.runIf(anzahl > 0)('Testreihe', () => {
  const [teil, teile] = (env.BALANCE_TEIL ?? '0/1').split('/').map(Number);
  const alle = VARIANTEN.flatMap((v) => Array.from({ length: anzahl }, (_, i) => ({ v, i }))).filter((_, n) => n % teile === teil);
  it.each(alle)('$v $i', { timeout: 600000 }, async ({ v, i }) => {
    // gerade und ungerade Partie: derselbe Startwert und dasselbe Profil, A auf der anderen Seite
    const paar = i >> 1;
    const r = await partie(paar + 1, v, i % 2, PROFILE[paar % 3]);
    appendFileSync(env.BALANCE_AUS ?? 'balance.jsonl', JSON.stringify(r) + '\n');
  });
});

describe.runIf(!!env.BALANCE_LESEN)('Auswertung', () => {
  it('Tabelle je Variante', () => {
    type R = Awaited<ReturnType<typeof partie>>;
    const zeilen: R[] = env.BALANCE_LESEN!.split(',').flatMap((f) => (readFileSync(f, 'utf8') as string).trim().split('\n').map((z: string) => JSON.parse(z) as R));
    const schnitt = (l: number[]) => l.reduce((a, b) => a + b, 0) / (l.length || 1);
    const out = ['Variante | Partien | Siege A % | Gebiet A-B (Prozentpunkte) ± | Stufe A | Punkte-Lieferungen A/B | Schritte A im Upgrade'];
    for (const v of [...new Set(zeilen.map((z) => z.variante))]) {
      const l = zeilen.filter((z) => z.variante === v), g = l.map((z) => z.gebiet), m = schnitt(g);
      const fehler = Math.sqrt(schnitt(g.map((x) => (x - m) ** 2)) / l.length);
      const punkte = (x: R['a']) => x.geliefert.reduce((n, k, i) => n + k * [1, 3, 6, 12, 24][i], 0);
      const was = v.split('-')[1] as Forschung | undefined;
      out.push([
        v, l.length, ((100 * schnitt(l.map((z) => (z.sieger === 'A' ? 1 : z.sieger === 'B' ? 0 : 0.5))))).toFixed(0),
        `${m.toFixed(1)} ± ${fehler.toFixed(1)}`, schnitt(l.map((z) => 1 + z.a.f.stufe)).toFixed(1),
        `${schnitt(l.map((z) => punkte(z.a))).toFixed(0)}/${schnitt(l.map((z) => punkte(z.b))).toFixed(0)}`,
        was ? schnitt(l.map((z) => z.a.f[was])).toFixed(1) : '',
      ].join(' | '));
    }
    console.log(out.join('\n'));
  });
});
