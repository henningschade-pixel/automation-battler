// Extraktor, Zerschneider, Rotor, Stapler, Färber.
import { FARBE, FOERDER_PLUS, MASCHINEN_PLUS } from '../config';
import { istFarbe, istForm, paint, rotate, schneide, stack } from './formen';
import { mische } from './satz';
import { nachbar } from './raster';
import type { Bau, Sim } from './sim';
import type { Werte } from './werte';

const istGrundfarbe = (w: number) => w === FARBE.rot || w === FARBE.blau || w === FARBE.gelb;

type Maschine = {
  eingaenge: ((ware: number) => boolean)[]; // je Eingang (links, rechts): passt die Ware?
  ergebnis: (arbeit: number[], spiegel: boolean, dir: number) => number[]; // je Ausgang (links, rechts), 0 = nichts
};
const MASCHINEN: Partial<Record<Bau['art'], Maschine>> = {
  extraktor: { eingaenge: [], ergebnis: (a) => a },
  zerschneider: { eingaenge: [istForm], ergebnis: ([w], spiegel, dir) => schneide(w, dir, spiegel) },
  // gespiegelt dreht er gegen den Uhrzeigersinn (= dreimal im Uhrzeigersinn)
  rotor: { eingaenge: [istForm], ergebnis: ([w], spiegel) => [spiegel ? rotate(rotate(rotate(w))) : rotate(w)] },
  stapler: { eingaenge: [istForm, istForm], ergebnis: ([unten, oben]) => [stack(unten, oben)] },
  faerber: { eingaenge: [istForm, istFarbe], ergebnis: ([form, farbe]) => [paint(form, farbe)] },
  mischer: { eingaenge: [istGrundfarbe, istGrundfarbe], ergebnis: ([a, b]) => [mische(a, b)] },
};

/** Eingang: nur von hinten, je Feld ein Platz */
export function maschinenEingang(w: Werte, b: Bau, f: number, d: number, ware: number): boolean {
  const i = b.felder.indexOf(f);
  const passt = MASCHINEN[b.art]?.eingaenge[i];
  if (d !== b.dir || !passt?.(ware)) return false;
  const menge = w.menge[b.art]?.[i] ?? 1;
  if (menge === 1) {
    if (b.ein[i]) return false;
  } else { // mehrere Stücke derselben Ware sammeln
    if (b.gesammelt >= menge || (b.gesammelt && b.ein[i] !== ware)) return false;
    b.gesammelt++;
  }
  b.ein[i] = ware;
  return true;
}

/** Fortschritt je Tick, in Hundertstel-Ticks */
export function maschinenSchub(s: Sim, b: Bau): number {
  const f = s.seiten[b.p].forschung;
  // der Rotor läuft schon am Anschlag; der Missions-Boost gilt aber auch für ihn, weil er das Band mit beschleunigt
  const tempo = 100 + (b.art === 'extraktor' ? FOERDER_PLUS * f.foerderung : b.art === 'rotor' ? 0 : MASCHINEN_PLUS * f.maschine);
  return Math.floor((tempo * (100 + s.plus(b.p))) / 100);
}

/** was am Ende des laufenden Takts je Ausgang herauskommt */
export const ergebnisVon = (b: Bau): number[] => MASCHINEN[b.art]!.ergebnis(b.arbeit, b.spiegel, b.dir);

/** für die Animationen: je Maschine mit Inhalt neun Zahlen, Reihenfolge siehe protokoll.ts (`werke`). Liest nur */
export function werkeBild(s: Sim): number[] {
  const out: number[] = [];
  for (const b of s.bauten.values()) {
    if (!MASCHINEN[b.art] || b.art === 'extraktor') continue;
    const raus = b.laeuft ? ergebnisVon(b) : b.aus;
    const inhalt = [b.ein[0], b.ein[1], b.arbeit[0], b.arbeit[1], raus[0], raus[1]].map((w) => w || 0);
    if (inhalt.every((w) => !w)) continue;
    const brauch = s.werte.takt[b.art] * 100;
    out.push(b.id, b.fortschritt / brauch, b.laeuft ? maschinenSchub(s, b) / brauch : 0, ...inhalt);
  }
  return out;
}

export function maschinenFertig(s: Sim) {
  for (const b of s.bauten.values()) {
    if (!b.laeuft) continue;
    const brauch = s.werte.takt[b.art] * 100;
    b.fortschritt += maschinenSchub(s, b);
    if (b.fortschritt < brauch) continue;
    b.fortschritt -= brauch; // Rest zählt für den nächsten Takt, damit die Rate genau stimmt
    const aus = ergebnisVon(b);
    b.aus = [aus[0] ?? 0, aus[1] ?? 0];
    b.arbeit = [];
    b.laeuft = false;
  }
}

/** Fertige Ware nach vorne abgeben; wer am längsten wartet, zuerst */
export function ausgeben(s: Sim) {
  const voll = [...s.bauten.values()].filter((b) => b.aus[0] || b.aus[1]);
  voll.sort((a, b) => b.warte - a.warte || a.id - b.id);
  for (const b of voll) {
    b.aus.forEach((ware, i) => {
      if (ware && s.annehmen(b.p, nachbar(b.felder[i], b.dir), b.dir, ware)) b.aus[i] = 0;
    });
    b.warte = b.aus[0] || b.aus[1] ? b.warte + 1 : 0;
  }
}

/** Neuer Takt, wenn alle Eingänge belegt und alle Ausgänge leer sind */
export function maschinenStart(s: Sim) {
  for (const b of s.bauten.values()) {
    const m = MASCHINEN[b.art];
    if (!m || b.laeuft || b.aus[0] || b.aus[1] || m.eingaenge.some((_, i) => !b.ein[i]) || s.werte.menge[b.art]?.some((n) => n > 1 && b.gesammelt < n)) continue;
    b.arbeit = b.art === 'extraktor' ? [s.vorkommen[b.felder[0]]] : m.eingaenge.map((_, i) => b.ein[i]);
    b.ein = [0, 0];
    b.gesammelt = 0;
    b.laeuft = true;
  }
}
