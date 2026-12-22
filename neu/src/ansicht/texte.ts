// Namen, Rezepte und die Erklärung der Infokarte
import { BAND_TICKS, DRUCK_PLUS, Forschung, MASCHINEN_PLUS, TICKS_PRO_SEKUNDE } from '../config';
import type { InfoBild } from '../protokoll';
import { code } from '../sim/formen';
import { eingaenge, istMaschine } from '../sim/lage';
import type { Art } from '../sim/raster';
import { stufeVon } from '../sim/stufen';

export const NAMEN: Record<Art, string> = {
  extraktor: 'Extraktor', band: 'Förderband', verteiler: 'Verteiler', untergrund: 'Untergrund', muell: 'Müllschlucker',
  zerschneider: 'Zerschneider', rotor: 'Rotor', stapler: 'Stapler', faerber: 'Färber', vortex: 'Vortex', posten: 'Frontposten',
};

export const ERKLAERUNG: Record<Art, string> = {
  extraktor: 'Fördert, was unter ihm liegt, und gibt es nach vorne ab. Nur auf Vorkommen.',
  band: 'Trägt Waren. Nimmt von hinten und von den Seiten an. Maustaste halten und ziehen, C setzt einen Anker.',
  verteiler: 'Gibt Waren reihum auf alle wegführenden Bänder. Lässt sich direkt auf ein Band setzen.',
  untergrund: 'Führt unter Bändern und Gebäuden hindurch: erst den Einstieg, dann den Ausstieg anklicken. Der Einstieg nimmt nur von hinten an. Beide lassen sich direkt auf ein Band setzen.',
  muell: 'Vernichtet alles, von jeder Seite.',
  zerschneider: 'Trennt in Ost- und Westhälfte, egal wie er steht: links kommt die Ost-, rechts die Westhälfte heraus.',
  rotor: 'Dreht die Form um 90° im Uhrzeigersinn.',
  stapler: 'Legt die Form vom rechten Eingang auf die vom linken.',
  faerber: 'Links die Form, rechts die Farbe: färbt die oberste Ebene.',
  vortex: 'Nimmt die erforschten Zielformen an und gibt dafür Forschungspunkte. Anklicken öffnet die Forschung.',
  posten: 'Verbraucht alle 3 Sekunden eine Zielform und drückt die Front nach außen. Höhere Stufen drücken stärker.',
};

export const ERKLAERUNG_AUSWAHL = 'Rechteck aufziehen, um mehrere Gebäude zu wählen. Danach kopieren (C) oder löschen (Entf).';

export const FARBNAMEN = ['', 'Rot', 'Grün', 'Blau'];
export const FARBTOENE = ['', '#f0444f', '#6ee75a', '#3d7bff'];
const GRUNDFORMEN: Record<string, string> = { CuCuCuCu: 'Kreis', RuRuRuRu: 'Quadrat', SuSuSuSu: 'Stern' };
export const vorkommenName = (w: number) => (w < 4 ? `Farbe ${FARBNAMEN[w]}` : (GRUNDFORMEN[code(w)] ?? code(w)));
export const warenName = (w: number) => (!w ? 'nichts' : w < 4 ? `Farbe ${FARBNAMEN[w]}` : code(w));

/** Bauschritte je Stufe, für die Zielleiste */
export const REZEPTE = [
  'Kreis fördern und zerschneiden. Die linke Ausgabe (Osthälfte) ist Stufe 1, die rechte in den Müll.',
  'Quadrat fördern und zerschneiden, die rechte Ausgabe (Westhälfte) nehmen. Im Stapler: Stufe 1 in den linken, das halbe Quadrat in den rechten Eingang.',
  'Stufe 2 in den Färber (links), rote Farbe rechts.',
  'Halben Kreis (Osthälfte) blau färben und im Rotor einmal drehen. Im Stapler: Stufe 3 links, der blaue Halbkreis rechts.',
  'Stern fördern und grün färben. Im Stapler: Stufe 4 links, der grüne Stern rechts.',
];

const SEITE = ['links', 'rechts'];
/** Seite des Ein- oder Ausgangs k; gespiegelte Maschinen haben ihn auf der anderen */
const seite = (i: InfoBild, k: number) => SEITE[i.spiegel ? 1 - k : k];

const jeMinute = (ticks: number) => (60 * TICKS_PRO_SEKUNDE) / ticks;
export const FORSCHUNGEN: { was: Forschung; name: string; wirkung: (n: number) => string }[] = [
  { was: 'stufe', name: 'Nächste Stufe', wirkung: (n) => ['Stapler und Form 2', 'Färber und Form 3', 'Form 4', 'Form 5', 'alle Stufen frei'][n] },
  { was: 'posten', name: 'Frontposten', wirkung: (n) => `jetzt höchstens ${n + 1}` },
  { was: 'band', name: 'Bandtempo', wirkung: (n) => `jetzt ${jeMinute(BAND_TICKS[n])} Stück je Minute` },
  { was: 'maschine', name: 'Maschinentempo', wirkung: (n) => `jetzt +${n * MASCHINEN_PLUS} % (auch Extraktoren)` },
  { was: 'druck', name: 'Druckstärke', wirkung: (n) => `jetzt +${n * DRUCK_PLUS} %` },
];

/** Was tut das Gebäude gerade, und warum steht es? */
export function lageText(i: InfoBild): { text: string; warnung: boolean } {
  const w = (text: string) => ({ text, warnung: true }), ok = (text: string) => ({ text, warnung: false });
  if (i.art === 'vortex') return ok('Liefere Zielformen an eine beliebige Seite.');
  if (i.art === 'posten') return i.kraft ? ok('drückt') : w('Kein Nachschub: liefere Zielformen per Band an eine beliebige Seite.');
  if (i.art === 'band' || i.art === 'verteiler' || i.art === 'untergrund') {
    if (!i.ware) return ok('leer');
    if (!i.wartet) return ok('befördert');
    return w(`Stau: ${warenName(i.ware)} kommt nicht weiter${stufeVon(i.ware) || i.ware < 4 ? '' : ' (Vortex und Frontposten nehmen diese Form nicht an)'}.`);
  }
  if (!istMaschine(i.art)) return ok('');
  const voll = i.aus.map((a, k) => (a ? `${warenName(a)}${i.art === 'zerschneider' ? ` (${seite(i, k)})` : ''}` : '')).filter(Boolean);
  if (i.laeuft) return ok('arbeitet');
  if (voll.length) return w(`Ausgang voll: ${voll.join(', ')} wartet. Davor muss ein Band oder eine passende Maschine sein.`);
  const fehlt = Array.from({ length: eingaenge(i.art) }, (_, k) => k).filter((k) => !i.ein[k]);
  if (!fehlt.length) return ok('beginnt');
  const was = (k: number) => (i.art === 'faerber' && k === 1 ? 'Farbe' : 'Form') + (eingaenge(i.art) > 1 ? ` am ${seite(i, k) === 'rechts' ? 'rechten' : 'linken'} Eingang` : '');
  return w(`Es fehlt: ${fehlt.map(was).join(' und ')}.`);
}
