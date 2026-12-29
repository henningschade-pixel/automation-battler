// Bänder, Verteiler, Untergrund, Filter.
import { BAND_TICKS, UNTERGRUND_LAENGE } from '../config';
import { feld, inKarte, nachbar, richtung, gegen } from './raster';
import type { Bau, Befehl, Sim } from './sim';

const istTransport = (b: Bau) => b.art === 'band' || b.art === 'verteiler' || b.art === 'untergrund' || b.art === 'filter';
const takt = (s: Sim, p: number) => BAND_TICKS[s.seiten[p].forschung.band];

/**
 * Bewegt alle Waren um einen Tick. Wird ein Feld frei, rückt die Ware dahinter im selben Tick nach, egal in
 * welcher Reihenfolge gebaut wurde. Wer am längsten wartet, ist zuerst dran (Einmündungen wechseln sich so ab).
 */
export function transportSchritt(s: Sim) {
  const reif: Bau[] = [];
  for (const b of s.bauten.values()) {
    if (!istTransport(b) || !b.ware) continue;
    b.alter += s.zaehltakte(b.p); // mit Boost im Mittel genau so viel schneller
    if (b.alter >= takt(s, b.p)) reif.push(b);
  }
  reif.sort((a, b) => b.alter - a.alter || a.id - b.id);

  const gezogen = new Set<Bau>();
  const steht = new Set<Bau>(); // kommt in diesem Tick nicht weiter; nie zweimal verfolgen
  // Die gerade verfolgte Kette als eigener Stapel: karten-lange Bänder würden den Aufrufstapel sprengen
  const pfad: { b: Bau; k: number }[] = []; // k: nächste zu prüfende Seite
  const imPfad = new Map<Bau, number>(); // Stelle in der Kette, zum Erkennen voller Ringe

  const offen = (b: Bau) => !gezogen.has(b) && !steht.has(b) && b.ware !== 0 && b.alter >= takt(s, b.p);
  const oeffne = (b: Bau) => {
    imPfad.set(b, pfad.length);
    pfad.push({ b, k: 0 });
  };
  const schliesse = (erfolg: boolean) => {
    const { b } = pfad.pop()!;
    imPfad.delete(b);
    (erfolg ? gezogen : steht).add(b);
  };

  // Mit Boost zählt ein Tick auch doppelt. Was dabei über den Takt hinausgeht, bleibt auf dem Feld und
  // zählt für die nächste Ware mit, sonst käme der Bonus am Band nicht voll an (ohne Boost immer 0)
  const merke = (b: Bau) => { b.rest = Math.min(b.alter - takt(s, b.p), s.zaehltakte(b.p) - 1); };

  const ziehe = (start: Bau) => {
    oeffne(start);
    while (pfad.length) {
      const glied = pfad[pfad.length - 1], b = glied.b;
      if (b.art === 'untergrund' && b.einstieg) {
        const platz = b.schlange.length <= b.weg.length;
        if (platz) {
          b.schlange.push([b.ware, s.tick + Math.floor((b.weg.length * takt(s, b.p) * 100) / (100 + s.plus(b.p)))]);
          b.ware = 0;
          merke(b);
        }
        schliesse(platz);
        continue;
      }
      const verteiler = b.art === 'verteiler';
      if (glied.k >= (verteiler ? 4 : 1)) {
        schliesse(false);
        continue;
      }
      const d = verteiler ? (b.rr + glied.k) % 4 : s.ausgang(b, b.ware);
      const f = nachbar(b.felder[0], d);
      const t = f < 0 ? undefined : s.bauten.get(s.belegt[f]);
      // ein Verteiler gibt an alles, was von dieser Seite annimmt; nicht in den Müll und nicht zum Verteiler zurück
      if (!t || t.p !== b.p || (verteiler && (t.art === 'muell' || (t.art === 'verteiler' && d === gegen(b.her))))) {
        glied.k++;
        continue;
      }
      if (istTransport(t) && t.ware && s.passtTransport(t, d)) {
        const i = imPfad.get(t);
        if (i !== undefined) ring(i); // voller Ring: alle rücken gleichzeitig
        else if (offen(t)) oeffne(t); // erst das Ziel weiterschieben, dann diese Ware noch einmal
        else glied.k++;
        continue;
      }
      if (!s.annehmen(b.p, f, d, b.ware)) {
        glied.k++;
        continue;
      }
      b.ware = 0;
      merke(b);
      if (verteiler) b.rr = (d + 1) % 4;
      schliesse(true);
    }
  };

  const ring = (ab: number) => {
    const glieder = pfad.slice(ab).map((g) => g.b);
    const waren = glieder.map((g) => g.ware);
    glieder.forEach(merke);
    glieder.forEach((g, i) => {
      const t = glieder[(i + 1) % glieder.length];
      if (g.art === 'verteiler') g.rr = (richtungZu(g, t) + 1) % 4;
      t.ware = waren[i];
      t.alter = t.rest;
      t.her = richtungZu(g, t);
    });
    while (pfad.length > ab) schliesse(true);
  };

  for (const b of reif) if (offen(b)) ziehe(b);
}

const richtungZu = (a: Bau, b: Bau) => [0, 1, 2, 3].find((d) => nachbar(a.felder[0], d) === b.felder[0])!;

/**
 * Nur für die Anzeige: auf welcher Seite die Ware den Verteiler voraussichtlich verlässt. Reihum wie oben; steht auf
 * einer Seite noch eine Ware, die dann nicht weg ist, kommt die nächste dran. Ändert nichts.
 */
export function zielSeite(s: Sim, b: Bau): number {
  let sonst = -1;
  for (let k = 0; k < 4; k++) {
    const d = (b.rr + k) % 4, f = nachbar(b.felder[0], d);
    const t = f < 0 ? undefined : s.bauten.get(s.belegt[f]);
    if (!t || t.p !== b.p || t.art === 'muell' || (t.art === 'verteiler' && d === gegen(b.her))) continue;
    if (istTransport(t)) {
      if (!s.passtTransport(t, d)) continue;
      if (!t.ware || t.alter >= b.alter) return d;
    } else if (t.art === 'vortex' || t.art === 'posten') {
      if (s.eingaenge(t).some((e) => e.f === f && e.d === d)) return d;
      continue;
    } else {
      if (t.art === 'extraktor' || t.dir !== d) continue;
      if (!t.ein[t.felder.indexOf(f)]) return d;
    }
    if (sonst < 0) sonst = d;
  }
  return sonst < 0 ? b.her : sonst;
}

/** Ausstiege holen sich die vorderste angekommene Ware */
export function tunnelAusgeben(s: Sim) {
  for (const b of s.bauten.values()) {
    if (b.art !== 'untergrund' || b.einstieg || b.ware) continue;
    const ein = s.bauten.get(b.partner)!;
    if (ein.schlange.length && ein.schlange[0][1] <= s.tick) {
      b.ware = ein.schlange.shift()![0];
      b.alter = b.rest;
    }
  }
}

/**
 * Kürzester freier Weg unter der Erde von a nach e, ohne die beiden Schächte, oder null.
 * Wege kreuzen sich nicht und laufen unter keinem Schacht durch; Gebäude darüber stören nicht.
 */
export function untergrundWeg(gesperrt: (f: number) => boolean, a: number, e: number, max: number): number[] | null {
  const davor = new Map<number, number>([[a, -1]]);
  let rand = [a];
  for (let laenge = 0; laenge <= max && rand.length; laenge++) {
    const weiter: number[] = [];
    for (const i of rand)
      for (let d = 0; d < 4; d++) {
        const j = nachbar(i, d);
        if (j < 0 || davor.has(j)) continue;
        if (j === e) {
          const weg: number[] = [];
          for (let q = i; q !== a; q = davor.get(q)!) weg.push(q);
          return weg.reverse();
        }
        if (gesperrt(j)) continue;
        davor.set(j, i);
        weiter.push(j);
      }
    rand = weiter;
  }
  return null;
}

export function graben(s: Sim, c: Extract<Befehl, { t: 'dig' }>) {
  if (!inKarte(c.x0, c.y0) || !inKarte(c.x1, c.y1)) return;
  const a = feld(c.x0, c.y0), e = feld(c.x1, c.y1);
  // Ein- und Ausstieg dürfen ein eigenes Band ersetzen und übernehmen dann dessen Richtung
  const [va, ve] = [a, e].map((f) => s.bauten.get(s.belegt[f]));
  const fest = (b: typeof va) => !!b && (b.art !== 'band' || b.p !== c.p);
  if (a === e || fest(va) || fest(ve) || s.unter[a] || s.unter[e]) return;
  if (!s.eigen(c.p, a) || !s.eigen(c.p, e) || s.loch[a] || s.loch[e]) return;
  const laenge = UNTERGRUND_LAENGE[s.seiten[c.p].forschung.tunnel];
  if (!laenge) return; // noch nicht erforscht
  const weg = untergrundWeg((f) => !!s.unter[f] || s.bauten.get(s.belegt[f])?.art === 'untergrund', a, e, laenge);
  if (!weg) return;
  if (va) s.entferne(va);
  if (ve) s.entferne(ve);
  const ein = s.setze('untergrund', c.p, c.x0, c.y0, va ? va.dir : richtung(c.einDir ?? c.dir));
  const aus = s.setze('untergrund', c.p, c.x1, c.y1, ve ? ve.dir : richtung(c.dir));
  if (va) { ein.ware = va.ware; ein.alter = va.alter; }
  if (ve) { aus.ware = ve.ware; aus.alter = ve.alter; }
  ein.einstieg = true;
  ein.partner = aus.id;
  aus.partner = ein.id;
  ein.weg = weg;
  for (const f of weg) s.unter[f] = ein.id;
}
