// Fertigungskette einer Stufe für die Raten-Übersicht: welche Maschinen wen beliefern, wie viele es braucht und wie
// ausgelastet sie sind. Rechnet nur für die Anzeige, bei Grundtempo; die Schritte folgen den Grundrissen in sim/bauplan.
import { cut, paint, parse, rotate, stack } from '../sim/formen';
import { jeMinute } from '../sim/bauplan';
import type { Art } from '../sim/raster';
import { grundfarben, Satz, stufenFarbe, wende } from '../sim/satz';
import type { Werte } from '../sim/werte';

export interface Glied {
  art: Art;
  ware: number; // was herauskommt
  von: number[]; // Zulieferer in Reihenfolge der Eingänge (Index in der Kette)
  mal: number; // so viele solche Maschinen hintereinander (Rotoren)
}
export interface Stand extends Glied {
  bedarf: number; // Stück je Minute, die hier herauskommen müssen
  rate: number; // Stück je Minute einer Maschine
  anzahl: number;
  auslastung: number; // Prozent
}

/** Zulieferer stehen vor den Abnehmern, die Zielform der Stufe kommt zuletzt */
export function kette(satz: Satz, stufe: number): Glied[] {
  const glieder: Glied[] = [];
  type R = { i: number; ware: number };
  const neu = (art: Art, ware: number, von: R[] = [], mal = 1): R => ({ i: glieder.push({ art, ware, von: von.map((r) => r.i), mal }) - 1, ware });
  const drehe = (r: R, n: number): R => {
    let ware = r.ware;
    for (let i = 0; i < n; i++) ware = rotate(ware);
    return n ? neu('rotor', ware, [r], n) : r;
  };
  const schneide = (r: R, seite: 0 | 1 = 0) => neu('zerschneider', cut(r.ware)[seite], [r]);
  const farbe = (n: number): R => {
    const [a, b] = grundfarben(satz, n).map((f) => neu('extraktor', f));
    return b ? neu('mischer', stufenFarbe(satz, n), [a, b]) : a;
  };
  const faerbe = (r: R, n: number) => neu('faerber', paint(r.ware, stufenFarbe(satz, n)), [r, farbe(n)]);

  let vor: R;
  satz.schritte.slice(0, stufe).forEach((schritt, index) => {
    const n = index + 1, bau = schritt.bau;
    const form = () => neu('extraktor', parse(`${satz.formen[schritt.form!]}u`.repeat(4)));
    const staple = (teil: R) => neu('stapler', wende(schritt, vor.ware, satz.formen, stufenFarbe(satz, n)), [vor, teil]);
    if (bau === 'roh') vor = form();
    else if (bau === 'halb') vor = schneide(vor);
    else if (bau === 'viertel') vor = schneide(drehe(schneide(vor), 1));
    else if (bau === 'faerben') vor = faerbe(vor, n);
    else if (bau.startsWith('eck')) vor = staple(drehe(schneide(drehe(schneide(form()), 1)), (+bau[3] + 3) % 4));
    else if (bau.startsWith('drei')) {
      // ein Schnitt liefert beide Hälften: die linke trägt, aus der rechten wird das Viertel
      const erst = schneide(form());
      const viertel = schneide(drehe({ i: erst.i, ware: cut(glieder[glieder[erst.i].von[0]].ware)[1] }, 1), 1);
      const drei = neu('stapler', stack(erst.ware, viertel.ware), [erst, viertel]);
      vor = staple(drehe(drei, +bau[4]));
    } else {
      const stueck = bau.replace('Farbig', '');
      // wie im Grundriss: erst färben, dann schneiden
      const roh = form(), ganz = bau.endsWith('Farbig') ? faerbe(roh, n) : roh;
      vor = staple(stueck === 'ganz' ? ganz : stueck === 'sued' ? drehe(schneide(ganz), 1) : schneide(ganz, stueck === 'west' ? 1 : 0));
    }
  });
  return glieder;
}

/** Anzahl und Auslastung aller Maschinen für so viele Stück je Minute am Ende */
export function rechne(glieder: Glied[], ausstoss: number, w: Werte): Stand[] {
  const bedarf = glieder.map(() => 0);
  bedarf[glieder.length - 1] = ausstoss;
  for (let i = glieder.length - 1; i >= 0; i--)
    glieder[i].von.forEach((j, eingang) => {
      // max statt Summe: nur der Zerschneider beliefert zwei Abnehmer, mit je einer Hälfte desselben Schnitts
      bedarf[j] = Math.max(bedarf[j], bedarf[i] * (w.menge[glieder[i].art]?.[eingang] ?? 1));
    });
  return glieder.map((g, i) => {
    const rate = jeMinute(g.art, w), je = Math.ceil(bedarf[i] / rate);
    return { ...g, bedarf: bedarf[i], rate, anzahl: je * g.mal, auslastung: Math.round((100 * bedarf[i]) / (je * rate)) };
  });
}

/** der kleinste Ausstoß, bei dem keine Maschine leer läuft; höchstens ein volles Grundband (alle Raten teilen die 60) */
export function kleinsterAusstoss(glieder: Glied[], w: Werte): number {
  for (let t = 5; t < 60; t += 5) if (rechne(glieder, t, w).every((s) => s.auslastung === 100)) return t;
  return 60;
}
