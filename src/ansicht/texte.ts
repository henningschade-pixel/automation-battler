// Namen, Rezepte und die Erklärung der Infokarte
import { AB_STUFE, BAND_TICKS, FOERDER_PLUS, FRONTPOSTEN, Forschung, FORSCHUNG, MASCHINEN_PLUS, TICKS_PRO_SEKUNDE, UNTERGRUND_LAENGE, POSTEN_MAX, TURM, STUFEN, UEBERNAHME } from '../config';
import type { InfoBild } from '../protokoll';
import { code, istFarbe } from '../sim/formen';
import { eingaenge, istMaschine } from '../sim/lage';
import type { Art } from '../sim/raster';
import { grundfarben, Satz, stufenFarbe, Stueck } from '../sim/satz';
import { stufeVon } from '../sim/stufen';
import { STANDARD, Werte } from '../sim/werte';

export const NAMEN: Record<Art, string> = {
  extraktor: 'Extraktor', band: 'Förderband', verteiler: 'Verteiler', untergrund: 'Brücke', muell: 'Müllschlucker',
  zerschneider: 'Zerschneider', rotor: 'Rotor', stapler: 'Stapler', faerber: 'Färber', mischer: 'Mischer', vortex: 'Vortex', posten: 'Frontposten', filter: 'Filter',
};

export const ERKLAERUNG: Record<Art, string> = {
  extraktor: 'Fördert, was unter ihm liegt, und gibt es nach vorne ab. Nur auf Vorkommen.',
  band: 'Trägt Waren. Nimmt von hinten und von den Seiten an. Maustaste halten und ziehen, C setzt einen Anker, E hebt das Band an (Brücke), Q senkt es wieder ab.',
  verteiler: 'Gibt Waren reihum auf alle wegführenden Bänder und direkt an Maschinen und Verteiler daneben. Lässt sich direkt auf ein Band setzen.',
  untergrund: 'Führt über Bänder und Gebäude hinweg: beim Bandziehen hebt E an, Q setzt ab. Der Anfang nimmt nur von hinten an. Beide Enden lassen sich direkt auf ein Band setzen. Die Länge ist begrenzt und im Vortex ausbaubar.',
  muell: 'Vernichtet alles, von jeder Seite.',
  filter: 'Anklicken und wählen, was durchlaufen soll: das geht geradeaus, alles andere zur Seite (rechts, mit M links). Lässt sich direkt auf ein Band setzen.',
  zerschneider: 'Teilt jede Form in linke und rechte Hälfte, egal wie er gedreht ist: die linke geht am linken Ausgang hinaus, die rechte am rechten.',
  rotor: 'Dreht die Form um 90° im Uhrzeigersinn, gespiegelt (M) gegen den Uhrzeigersinn.',
  stapler: 'Legt die Form vom rechten Eingang auf die vom linken.',
  faerber: 'Links die Form (Schild mit Scheibe), rechts die Farbe (Schild mit Tropfen): färbt die oberste Ebene.',
  mischer: 'Mischt die Grundfarben von beiden Eingängen: Rot und Blau geben Lila, Rot und Gelb Orange, Blau und Gelb Grün.',
  vortex: 'Nimmt die erforschten Zielformen an und gibt dafür Forschungspunkte, nur an den vier grün markierten Eingängen, je Seite einer. Anklicken öffnet die Forschung.',
  posten: `Verbraucht Zielformen und drückt die Front nach außen, ${FRONTPOSTEN.radius} Felder weit (Kreis) und darin überall gleich stark. Sein Druck ist Stückzahl × Stufenwert: Wer in einer Zone mehr hat, nimmt sie ein, immer gleich schnell. Mehrere Posten addieren sich nicht: je Zone zählt nur der stärkste. Er nimmt in der Mitte jeder Seite an, hat also vier Eingänge.`,
};

/** Erklärung in der Infokarte; die Farbmenge des Färbers hängt von der Partie ab */
export const erklaerung = (art: Art, w: Werte = STANDARD) =>
  art === 'faerber' ? `${ERKLAERUNG.faerber} Braucht je Form ${w.menge.faerber![1]} Farbe.` : ERKLAERUNG[art];

export const ERKLAERUNG_AUSWAHL = 'Rechteck aufziehen, um mehrere Gebäude zu wählen. Danach an der Auswahl ziehen, um sie zu verschieben, oder kopieren (Strg+C), ausschneiden (Strg+X) und löschen (Entf). Umschalt links nimmt dazu, Umschalt rechts nimmt heraus. Auf einem Band: Doppelklick wählt das ganze Band, Umschalt-Klick bis hier, Alt-Klick ab hier.';

export const felderWort = (n: number) => (n === 1 ? '1 Feld' : `${n} Felder`);
export const FARBNAMEN = ['', 'Rot', 'Blau', 'Gelb', 'Lila', 'Orange', 'Grün'];
/** auch in der Helligkeit verschieden */
export const FARBTOENE = ['', '#f0444f', '#3d7bff', '#ffd93d', '#a63fd9', '#ff8c2b', '#4cd964'];
const GRUNDFORMEN: Record<string, string> = { CuCuCuCu: 'Kreis', RuRuRuRu: 'Quadrat', SuSuSuSu: 'Stern' };
export const vorkommenName = (w: number) => (istFarbe(w) ? `Farbe ${FARBNAMEN[w]}` : (GRUNDFORMEN[code(w)] ?? `Mischform ${code(w)}`));
export const warenName = (w: number) => (!w ? 'nichts' : istFarbe(w) ? `Farbe ${FARBNAMEN[w]}` : code(w));

// die Formen nach Typ, so wie sie im Satz stehen
const GANZ = { C: 'Kreis', R: 'Quadrat', S: 'Stern' } as const;
const HALB = { C: 'den halben Kreis', R: 'das halbe Quadrat', S: 'den halben Stern' } as const;
const FARBWORT = ['', 'rot', 'blau', 'gelb', 'lila', 'orange', 'grün'];

/** Bauschritte je Stufe, für die Zielleiste */
export function rezepte(satz: Satz): string[] {
  const { formen, schritte } = satz;
  return schritte.map((schritt, i) => rezept(schritt, i) + (schritt.form === 1 ? ' Liegt diese Form nirgends rein, schneide das Stück aus den Mischformen.' : '') + (i > 3 ? ` Die Farbe entsteht im Mischer aus ${grundfarben(satz, i + 1).map((f) => FARBNAMEN[f]).join(' und ')}.` : ''));
  function rezept({ bau, form }: Satz['schritte'][number], i: number): string {
    const typ = formen[form ?? 0], farbe = FARBWORT[stufenFarbe(satz, i + 1)], ganz = GANZ[typ], halb = HALB[typ];
    const vor = `Stufe ${i}`;
    if (bau === 'roh') return `${ganz} fördern und so liefern, wie ${typ === 'R' ? 'es' : 'er'} aus dem Vorkommen kommt.`;
    if (bau === 'halb') return `${vor} in den Zerschneider. Die rechte Ausgabe ist Stufe ${i + 1}, die linke in den Müll.`;
    if (bau === 'viertel') return `${vor} zerschneiden, die rechte Ausgabe einmal drehen und noch einmal zerschneiden. Die rechte Ausgabe ist Stufe ${i + 1}.`;
    if (bau === 'faerben') return `${vor} in den Färber (links), Farbe ${farbe} rechts.`;
    const mal = (n: number) => (n ? `, dann ${['', 'einmal', 'zweimal', 'dreimal'][n]} drehen` : '');
    if (bau.startsWith('eck'))
      return `Ein Viertel schneiden (${ganz}: zerschneiden, linke Ausgabe drehen, noch einmal zerschneiden, linke Ausgabe)${mal((+bau[3] + 1) % 4)}. Im Stapler: ${vor} links, das Viertel rechts.`;
    if (bau.startsWith('drei'))
      return `Dreiviertel bauen (${ganz} zerschneiden; rechte Hälfte drehen, zerschneiden, die rechte Ausgabe im Stapler auf die linke Hälfte)${mal((+bau[4] + 2) % 4)}. Im Stapler: ${vor} links, das Dreiviertel rechts.`;
    const faerben = bau.endsWith('Farbig');
    const stueck = bau.replace('Farbig', '') as Stueck;
    if (stueck === 'ganz') return faerben ? `${ganz} ${farbe} färben. Im Stapler: ${vor} links, die gefärbte Form rechts.` : `Im Stapler: ${vor} links, ${ganz} rechts.`;
    const schritte = [`${halb[0].toUpperCase()}${halb.slice(1)} schneiden (${stueck === 'west' ? 'linke' : 'rechte'} Ausgabe)`, faerben && `${farbe} färben`, stueck === 'sued' && 'einmal drehen'].filter(Boolean);
    return `${schritte.join(', ')}. Im Stapler: ${vor} links, die Hälfte rechts.`;
  }
}

const SEITE = ['links', 'rechts'];
/** Seite des Ein- oder Ausgangs k; gespiegelte Maschinen haben ihn auf der anderen */
const seite = (i: InfoBild, k: number) => SEITE[i.spiegel ? 1 - k : k];

const jeMinute = (ticks: number) => (60 * TICKS_PRO_SEKUNDE) / ticks;
/** was die nächste Stufe bringt: welche Geräte mit ihr frei werden, und die Form */
function naechsteStufe(n: number) {
  const stufe = n + 2;
  if (stufe > STUFEN.length) return 'alle Stufen frei';
  const neu = (['zerschneider', 'rotor', 'stapler', 'faerber', 'mischer'] as const).filter((art) => AB_STUFE[art] === stufe).map((art) => NAMEN[art]);
  return [...neu, `Form ${stufe}`].join(', ').replace(/, (?=Form)/, ' und ');
}

export const FORSCHUNGEN: { was: Forschung; name: string; wirkung: (n: number) => string }[] = [
  { was: 'stufe', name: 'Nächste Stufe', wirkung: naechsteStufe },
  { was: 'posten', name: 'Frontposten', wirkung: (n) => `jetzt höchstens ${POSTEN_MAX[n]}` },
  { was: 'band', name: 'Bandtempo', wirkung: (n) => `jetzt ${jeMinute(BAND_TICKS[n])} Stück je Minute` },
  { was: 'foerderung', name: 'Fördertempo', wirkung: (n) => `Extraktoren: jetzt +${n * FOERDER_PLUS} %` },
  { was: 'maschine', name: 'Maschinentempo', wirkung: (n) => `jetzt +${n * MASCHINEN_PLUS} % (ohne Extraktoren)` },
  { was: 'tunnel', name: 'Brückenlänge', wirkung: (n) => (n ? `jetzt über ${felderWort(UNTERGRUND_LAENGE[n])}` : 'noch keine Brücken') },
];

const zahl = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
export type Rate = [name: string, jeMinute: string];
export interface Raten { ein: Rate[]; aus: Rate[]; hinweis: [string, string][] }

/** Eingänge je Maschine, links zuerst */
const EINGANG_NAMEN: Partial<Record<Art, string[]>> = { zerschneider: ['Form'], rotor: ['Form'], stapler: ['Unten', 'Oben'], faerber: ['Form', 'Farbe'], mischer: ['Farbe', 'Farbe'] };

/** Was ein Gebäude mit der eigenen Forschung je Minute aufnimmt und abgibt, jeder Ein- und Ausgang einzeln */
export function raten(art: Art, f: Record<Forschung, number>, spiegel = false, w: Werte = STANDARD): Raten {
  const band = jeMinute(BAND_TICKS[f.band]);
  if (art === 'band' || art === 'verteiler' || art === 'filter' || art === 'untergrund')
    return { ein: [['', zahl(band)]], aus: [['', zahl(band)]], hinweis: art === 'untergrund' ? [['Überspringt höchstens', felderWort(UNTERGRUND_LAENGE[f.tunnel])]] : [] };
  if (art === 'posten') return { ein: [], aus: [], hinweis: [['Zielform', 'jede Menge, Druck folgt dem Nachschub']] };
  if (!istMaschine(art)) return { ein: [], aus: [], hinweis: [] };
  const plus = art === 'extraktor' ? FOERDER_PLUS * f.foerderung : MASCHINEN_PLUS * f.maschine;
  const rate = (jeMinute(w.takt[art]) * (100 + plus)) / 100;
  const links = (k: number) => SEITE[spiegel ? 1 - k : k];
  const namen = EINGANG_NAMEN[art] ?? [];
  return {
    ein: namen.map((name, k) => [namen.length > 1 ? `${name}, ${links(k)}` : name, zahl(rate * (w.menge[art]?.[k] ?? 1))]),
    // der Zerschneider gibt aus beiden Ausgängen ab
    aus: art === 'zerschneider' ? [['links', zahl(rate)], ['rechts', zahl(rate)]] : [['', zahl(rate)]],
    hinweis: [['Für ein volles Band', `${Math.ceil(band / rate)} Stück`]],
  };
}

/** Was tut das Gebäude gerade, und warum steht es? */
export function lageText(i: InfoBild, ziele?: number[], werte: Werte = STANDARD): { text: string; warnung: boolean } {
  const w = (text: string) => ({ text, warnung: true }), ok = (text: string) => ({ text, warnung: false });
  if (i.art === 'vortex') return ok('Liefere Zielformen per Band in einen grünen Eingang.');
  if (i.art === 'posten') return i.kraft ? ok(`drückt ${FRONTPOSTEN.radius} Felder weit: das Gebiet fällt Zone um Zone`) : w('Kein Nachschub: liefere Zielformen per Band in den grünen Eingang.');
  if (i.art === 'band' || i.art === 'verteiler' || i.art === 'untergrund' || i.art === 'filter') {
    if (!i.ware) return ok('leer');
    if (!i.wartet) return ok('befördert');
    return w(`Stau: ${warenName(i.ware)} kommt nicht weiter${stufeVon(i.ware, ziele) || istFarbe(i.ware) ? '' : ' (Vortex und Frontposten nehmen diese Form nicht an)'}.`);
  }
  if (!istMaschine(i.art)) return ok('');
  const voll = i.aus.map((a, k) => (a ? `${warenName(a)}${i.art === 'zerschneider' ? ` (${seite(i, k)})` : ''}` : '')).filter(Boolean);
  if (i.laeuft) return ok('arbeitet');
  if (voll.length) return w(`Ausgang voll: ${voll.join(', ')} wartet. Davor muss ein Band oder eine passende Maschine sein.`);
  const fehlt = Array.from({ length: eingaenge(i.art) }, (_, k) => k).filter((k) => !i.ein[k] || ((werte.menge[i.art]?.[k] ?? 1) > 1 && i.gesammelt < werte.menge[i.art]![k]));
  if (!fehlt.length) return ok('beginnt');
  const was = (k: number) => (i.art === 'mischer' || (i.art === 'faerber' && k === 1) ? 'Farbe' : 'Form') + (eingaenge(i.art) > 1 ? ` am ${seite(i, k) === 'rechts' ? 'rechten' : 'linken'} Eingang` : '');
  return w(`Es fehlt: ${fehlt.map(was).join(' und ')}.`);
}

/** so lange muss man die Zone halten, bis das Gebäude übernommen ist */
const UEBERNAHME_SEKUNDEN = UEBERNAHME.dauer / TICKS_PRO_SEKUNDE;
const UEBERNAHME_SATZ = `Wer seine Zone ${UEBERNAHME_SEKUNDEN} Sekunden lang hält, übernimmt ihn.`;
/** Hinweise, wenn die Maus auf einem Turm oder Siegpunkt liegt */
export const TURM_HINWEIS = `Turm: sein Besitzer dämpft gegnerischen Druck im Kreis um ${100 - TURM.rest} %. ${UEBERNAHME_SATZ} `;
export const PUNKT_HINWEIS = `Siegpunkt: zählt für seinen Besitzer. ${UEBERNAHME_SATZ} `;

/** Frontposten: woraus sein Druck besteht */
export function postenZeilen(stueck: number, wert: number): [string, string][] {
  return [
    ['Stück je Minute', String(stueck)],
    ['Stufenwert', `×${zahl(wert)}`],
    ['Druck (Stück × Wert)', String(Math.round(stueck * wert))],
  ];
}

/** Hinweis über einer Zone, auf die gedrückt wird. wer: im Vorteil, null = Patt */
export function druckHinweis(wer: string | null, stark: number, schwach: number) {
  return wer ? `Druck ${stark} gegen ${schwach}: Vorteil ${wer}. ` : `Druck ${stark} gegen ${schwach}: Patt, die Front steht. `;
}
