// Was wann klingt. Rechnet nur aus den Abbildern der Anzeige und ändert nichts am Spiel.

export type KlangName =
  | 'klick' | 'bauen' | 'posten' | 'abriss' | 'drehen' | 'nein' | 'lieferung' | 'forschung' | 'stufe'
  | 'gewinn' | 'verlust' | 'alarm' | 'warnung' | 'sieg' | 'niederlage';
export interface Klang { name: KlangName; stufe?: number }

export interface KlangStand {
  geliefert: number[];
  stufe: number;
  forschung: number; // alle erledigten Schritte zusammen
  eigene: number; // Zonen des eigenen Teams
  vortex: { wert: number; meins: boolean } | null; // Zone des eigenen Vortex
  warnungen: number;
  sieger: 'sieg' | 'niederlage' | null;
}

export class Horcher {
  private alt: KlangStand | null = null;

  /** neue Partie: der nächste Stand ist nur der Ausgangspunkt */
  neu() {
    this.alt = null;
  }

  stand(s: KlangStand): Klang[] {
    const a = this.alt;
    this.alt = { ...s, geliefert: [...s.geliefert] };
    if (!a || a.sieger) return [];
    if (s.sieger) return [{ name: s.sieger }];
    const out: Klang[] = [];
    let stufe = 0;
    s.geliefert.forEach((n, i) => { if (n > a.geliefert[i]) stufe = i + 1; });
    if (stufe) out.push({ name: 'lieferung', stufe });
    if (s.stufe > a.stufe) out.push({ name: 'stufe' });
    else if (s.forschung > a.forschung) out.push({ name: 'forschung' });
    if (s.eigene > a.eigene) out.push({ name: 'gewinn' });
    else if (s.eigene < a.eigene) out.push({ name: 'verlust' });
    if (s.vortex && a.vortex && (s.vortex.wert < a.vortex.wert || (a.vortex.meins && !s.vortex.meins))) out.push({ name: 'alarm' });
    if (s.warnungen > a.warnungen) out.push({ name: 'warnung' });
    return out;
  }
}

export interface KlangBau { id: number; art: string; felder: number[]; meins: boolean }

/** Aus zwei Gebäudelisten: was mit den eigenen geschah. gehoert: liegt das Feld noch in eigenem Gebiet? */
export function bauKlang(vorher: KlangBau[], nachher: KlangBau[], gehoert: (feld: number) => boolean): KlangName | null {
  const da = new Set(vorher.map((b) => b.id)), bleibt = new Set(nachher.map((b) => b.id));
  const neu = nachher.filter((b) => b.meins && !da.has(b.id));
  if (neu.length) return neu.some((b) => b.art === 'posten') ? 'posten' : 'bauen';
  const weg = vorher.filter((b) => b.meins && !bleibt.has(b.id));
  if (!weg.length) return null;
  return weg.every((b) => b.felder.every(gehoert)) ? 'abriss' : 'verlust';
}

/** Mindestabstand in Sekunden, damit Häufiges nicht rattert */
const ABSTAND: Record<KlangName, number> = {
  klick: 0.04, bauen: 0.06, posten: 0.2, abriss: 0.06, drehen: 0.05, nein: 0.25, lieferung: 0.7, forschung: 0.3, stufe: 0.3,
  gewinn: 2.5, verlust: 4, alarm: 9, warnung: 6, sieg: 1, niederlage: 1,
};

export class Sperrzeit {
  private zuletzt = new Map<KlangName, number>();
  frei(name: KlangName, jetzt: number) {
    if (jetzt - (this.zuletzt.get(name) ?? -Infinity) < ABSTAND[name]) return false;
    this.zuletzt.set(name, jetzt);
    return true;
  }
}

export interface Ton { an: boolean; effekte: number; musik: number } // Lautstärke 0..100
const STANDARD: Ton = { an: true, effekte: 70, musik: 40 };

export function leseTon(text: string | null): Ton {
  let t: Partial<Ton> = {};
  try { t = JSON.parse(text ?? '') ?? {}; } catch { /* nichts oder Unlesbares gemerkt */ }
  const laut = (w: unknown, sonst: number) => (typeof w === 'number' && Number.isFinite(w) ? Math.max(0, Math.min(100, w)) : sonst);
  return { an: t.an !== false, effekte: laut(t.effekte, STANDARD.effekte), musik: laut(t.musik, STANDARD.musik) };
}
