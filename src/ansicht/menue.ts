// Hauptmenü und Anleitung. Zeichnet nur; was ein Klick bewirkt, bestimmt der Aufrufer.
import { KARTEN_GRENZEN, KI_PROFILE, MISSION, Profil, Sieg, SIEG, ZUFALLSRATEN, UEBERNAHME, TICKS_PRO_SEKUNDE, FRONTPOSTEN } from '../config';
import type { EigeneRaten } from '../sim/werte';
import type { Gegner, Spieler } from '../protokoll';
import type { StandInfo } from '../spielstand';
import { aktiv, DESIGNS, DesignId } from './design';
import type { Ton } from './ereignisse';

export interface Wahl { blau: Spieler; rot: Gegner; sieg: Sieg; ratenModus: RatenModus; eigeneRaten: EigeneRaten }

export type RatenModus = 'standard' | 'zufall' | 'manuell';

export interface Lage {
  wahl: Wahl;
  ton: Ton;
  karten: { wert: string; name: string }[]; // mitgelieferte und eigene Karten für zwei
  karte: string; // gewählte Karte, '' = Standardkarte
  laeuft: boolean; // eine Partie, zu der man zurückkehren kann
  gespeichert: StandInfo | null; // Solopartie im Browserspeicher, die nicht gerade läuft
  raum: string | null; // Code der laufenden Online-Partie
  sieg: Sieg; // Siegbedingung der laufenden Partie, sonst die gewählte
  punkte: number; // Capture: Siegpunkte auf der gewählten Karte
  rezepte: () => string; // Liste der Zielformen der laufenden Partie
}

export interface Taten {
  lage(): Lage;
  umgeschaltet(): void; // Menü geöffnet oder geschlossen
  starte(wahl: Wahl): void;
  waehleSieg(sieg: Sieg): void;
  waehleRaten(neu: Partial<Pick<Wahl, 'ratenModus' | 'eigeneRaten'>>): void;
  waehleDesign(id: DesignId): void;
  waehleKarte(name: string): void;
  waehleTon(neu: Partial<Ton>): void;
  editor(): void;
  online(): void;
  fortsetzen(): void;
  neuImRaum(): void;
}

type Seite = 'haupt' | 'partie' | 'duell' | 'einstellungen' | 'hilfe';
type Reiter = 'ziel' | 'formen' | 'tasten';

const GEGNER: Record<Gegner, [name: string, text: string]> = {
  uebung: ['Übung', 'Stellt nur Frontposten nach Zeitplan. Gut zum Lernen.'],
  normal: [KI_PROFILE.normal.name, 'Baut eigene Fabriken und forscht.'],
  aggressiv: [KI_PROFILE.aggressiv.name, 'Drängt früher auf deine Seite.'],
  oekonom: [KI_PROFILE.oekonom.name, 'Baut mehr und schnellere Fabriken.'],
};

/** je Art: Name, Erklärung und die Werte zur Auswahl (bei Zeit Minuten, bei Gebiet Prozent) */
const SIEGE: Record<Sieg['art'], { name: string; text: string; werte: number[]; wort: (w: number) => string }> = {
  zeit: { name: 'Zeit', text: 'Am Ende zählt, wer mehr Gebiet hält.', werte: [20, 30, SIEG.wert, 60], wort: (w) => `${w} Minuten` },
  gebiet: { name: 'Gebiet', text: 'Wer zuerst den Anteil der Karte hält.', werte: [40, 50, 60, 70], wort: (w) => `${w} %` },
  capture: { name: 'Capture', text: 'Siegpunkte auf der Karte einnehmen und halten. Ohne Zeitlimit.', werte: [], wort: (w) => (w === 1 ? '1 Punkt' : `${w} Punkte`) },
  zerstoerung: { name: 'Zerstörung', text: 'Ohne Grenze, bis ein Vortex fällt.', werte: [], wort: () => '' },
};
const vorgabe = (art: Sieg['art']): Sieg => ({ art, wert: art === SIEG.art ? SIEG.wert : (SIEGE[art].werte[2] ?? 0) });
/** Capture: wie viele Punkte gelten; 0 oder zu viel heißt Mehrheit bzw. alle (wie in der Simulation) */
const noetig = (wert: number, punkte: number) => (wert ? Math.min(wert, punkte) : Math.floor(punkte / 2) + 1);

export function siegSatz({ art, wert }: Sieg, punkte = 0) {
  const weg = 'Du gewinnst, wenn der gegnerische Vortex fällt';
  if (art === 'capture') return `${weg} oder du ${punkte ? `${noetig(wert, punkte)} der ${punkte} Siegpunkte` : 'genug Siegpunkte'} hältst.`;
  if (art === 'zeit') return `${weg}, oder nach ${wert} Minuten mit mehr Gebiet.`;
  if (art === 'gebiet') return `${weg} oder du als Erster ${wert} % der Karte hältst.`;
  return `${weg}. Ein Zeitlimit gibt es nicht.`;
}

/** gemerkte Wahl aus dem Browser; Unbrauchbares wird zum Standard */
export function leseSieg(text: string | null): Sieg {
  try {
    const s = JSON.parse(text ?? '') as Sieg;
    if (s.art === 'capture' && Number.isInteger(s.wert) && s.wert >= 0 && s.wert <= KARTEN_GRENZEN.punkte) return { art: s.art, wert: s.wert };
    if (s.art === 'zerstoerung' || SIEGE[s.art]?.werte.includes(s.wert)) return { art: s.art, wert: s.wert };
  } catch { /* nichts oder Unlesbares gemerkt */ }
  return { ...SIEG };
}

const TASTEN: [string[], string][] = [
  [['1–0'], 'Gebäude wählen'],
  [['Klick'], 'ohne Werkzeug auf ein eigenes Gebäude: markiert es; daran ziehen verschiebt es'],
  [['R'], 'drehen'],
  [['M'], 'spiegeln; der Rotor dreht dann andersherum'],
  [['B'], 'Blaupausen: Markierung speichern, ohne Markierung die Liste öffnen'],
  [['Maus halten'], 'links baut Feld für Feld; rechts wählt Werkzeug oder Auswahl ab, sonst reißt es ab'],
  [['X'], 'Waren vom Band oder aus Maschineneingängen nehmen, auch bei allem Ausgewählten'],
  [['Doppelklick'], 'auf ein Band: wählt das ganze Band (mit X: leert es gleich)'],
  [['Umschalt', 'Klick'], 'auf ein Band: wählt alles bis hier'],
  [['Alt', 'Klick'], 'auf ein Band: wählt alles ab hier'],
  [['C'], 'beim Bandziehen: Anker setzen (Rücktaste nimmt ihn zurück)'],
  [['E', 'Q'], 'beim Bandziehen: Band anheben (E) und wieder absenken (Q), eine Brücke'],
  [['Umschalt'], 'links ziehen wählt mehrere oder nimmt dazu (Strg+C kopiert, Entf löscht), rechts ziehen nimmt aus der Auswahl; ohne Auswahl reißt es das Rechteck ab'],
  [['Strg', 'C'], 'Ausgewähltes kopieren; Klicken setzt die Kopie ab'],
  [['Strg', 'X'], 'Ausgewähltes ausschneiden; Klicken setzt es wieder ab'],
  [['Strg', 'Z'], 'Bauen und Abreißen rückgängig'],
  [['V'], 'Auswahl-Werkzeug; Ausgewähltes mit gehaltener Maustaste verschieben'],
  [['T'], 'Forschung'],
  [['Leertaste'], 'Pause'],
  [['WASD'], 'Karte schieben, Mausrad zoomt'],
  [['F'], 'ganze Karte'],
  [['N'], 'Ton aus und an'],
  [['Esc'], 'abwählen, dann Menü'],
];

const uhr = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const knopf = (tat: string, text: string, klasse = '') => `<button data-tat="${tat}" class="${klasse}">${text}</button>`;
/** eine Reihe zum Umschalten, darunter nur die Erklärung des Gewählten */
const auswahl = (name: string, titel: string, gewaehlt: string, werte: [string, string, string][]) =>
  `<div class="wahl" role="radiogroup" aria-label="${titel}">${werte.map(([w, n]) => `<label><input type="radio" name="${name}" value="${w}"${w === gewaehlt ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div><p class="unter">${werte.find(([w]) => w === gewaehlt)?.[2] ?? ''}</p>`;

/** was ein Klick in der Siegwahl ergibt: `sieg` wechselt die Art, `wert` bleibt bei ihr */
export const siegAus = (alt: Sieg, name: 'sieg' | 'wert', value: string): Sieg =>
  name === 'sieg' ? vorgabe(value as Sieg['art']) : { art: alt.art, wert: +value };

export const siegWahl = ({ art, wert }: Sieg, punkte: number) => {
  const arten = Object.entries(SIEGE).map(([w, s]): [string, string, string] => [w, s.name, s.text]);
  const { name, werte, wort } = SIEGE[art];
  const reihe = (liste: number[], gewaehlt: number, text: (w: number) => string) =>
    `<div class="werte" role="radiogroup" aria-label="${name}">${liste.map((w) => `<label><input type="radio" name="wert" value="${w}"${w === gewaehlt ? ' checked' : ''}><span>${text(w)}</span></label>`).join('')}</div>`;
  const wertWahl = art === 'capture'
    ? `<p class="unter">So viele der ${punkte} Siegpunkte braucht der Sieg:</p>${reihe(Array.from({ length: punkte }, (_, i) => i + 1), noetig(wert, punkte), String)}`
    : werte.length ? reihe(werte, wert, wort) : '';
  return `<h3>Sieg durch</h3>${auswahl('sieg', 'Sieg durch', art, arten)}${wertWahl}`;
};

const MODI: [RatenModus, string, string][] = [
  ['standard', 'Standard', 'Die gewohnten Raten.'],
  ['zufall', 'Zufällig', 'Jede Partie lost aus, wie schnell die Gebäude fördern und verarbeiten. Gewohnte Aufbauten passen dann nicht mehr.'],
  ['manuell', 'Manuell', 'Stück je Minute bei Grundtempo, für alle Seiten gleich.'],
];
export const leseModus = (text: string | null): RatenModus => MODI.find(([w]) => w === text)?.[0] ?? 'standard';

const RATEN_NAMEN: Record<keyof EigeneRaten, string> = {
  extraktor: 'Extraktor', zerschneider: 'Zerschneider', rotor: 'Rotor', stapler: 'Stapler', faerber: 'Färber', mischer: 'Mischer', farbe: 'Farbe je Form',
};

/** Spieloption Raten; die einzelnen Werte sieht man nur bei „Manuell“ */
const ratenWahl = ({ ratenModus, eigeneRaten }: Wahl) => {
  const zeilen = Object.entries(RATEN_NAMEN).map(([k, name]) => {
    const art = k as keyof EigeneRaten;
    return `<div class="rate"><span>${name}</span><div class="werte" role="radiogroup" aria-label="${name}">${ZUFALLSRATEN[art].map((w) => `<label><input type="radio" name="rate-${art}" value="${w}"${w === eigeneRaten[art] ? ' checked' : ''}><span>${w}</span></label>`).join('')}</div></div>`;
  });
  return `<h3>Raten</h3>${auswahl('raten', 'Raten', ratenModus, MODI)}${ratenModus === 'manuell' ? `<div class="raten-eigene">${zeilen.join('')}</div>` : ''}`;
};

/** Namen stammen aus Dateien: nie ungeschützt ins HTML */
const sicher = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const kartenWahl = ({ karten, karte }: Lage) =>
  `<h3>Karte</h3><select name="karte" aria-label="Karte">${[{ wert: '', name: 'Standardkarte' }, ...karten].map(({ wert, name }) => `<option value="${sicher(wert)}"${wert === karte ? ' selected' : ''}>${sicher(name)}</option>`).join('')}</select>`;

const regler = (name: 'effekte' | 'musik', text: string, wert: number) =>
  `<label><span>${text}</span><input type="range" name="${name}" min="0" max="100" step="5" value="${wert}"></label>`;
const tonWahl = ({ ton }: Lage) =>
  `<div class="ton"><h3>Ton</h3>${regler('effekte', 'Effekte', ton.effekte)}${regler('musik', 'Musik', ton.musik)}</div>`;

const designWahl = () =>
  `<div><h3>Design</h3><div class="reihe links">${DESIGNS.map((d) => `<button data-nimm="${d.id}" class="${d === aktiv() ? 'an' : ''}" aria-pressed="${d === aktiv()}">${d.name}</button>`).join('')}</div></div>`;

export function baueMenue(el: HTMLElement, t: Taten) {
  const blatt = el.querySelector<HTMLElement>('.blatt')!;
  let seite: Seite = 'haupt';
  let reiter: Reiter = 'ziel';

  const gegner = Object.entries(GEGNER).map(([w, [n, text]]): [string, string, string] => [w, n, text]);
  const profile = gegner.filter(([w]) => w !== 'uebung');
  // angeklickte Gegner bleiben angeklickt, auch über Seitenwechsel hinweg
  const angeklickt: Partial<Record<'gegner' | 'blau' | 'rot', string>> = {};
  const gegnerWahl = ({ wahl }: Lage) => (angeklickt.gegner ?? wahl.rot) as Gegner;
  const duellWahl = (farbe: 'blau' | 'rot', { wahl }: Lage): Profil => {
    const w = angeklickt[farbe] ?? wahl[farbe];
    return w in KI_PROFILE ? (w as Profil) : 'normal';
  };

  /** Fuß der Unterseiten: zurück zur Startseite, rechts daneben die Hauptsache */
  const fuss = (tun = '') => `<div class="fussreihe">${knopf('haupt', 'Zurück', 'gross')}${tun}</div>`;
  const zeileMit = (tat: string, name: string, dazu: string, klasse = '') => knopf(tat, `<b>${name}</b><small>${dazu}</small>`, klasse);

  /** Startseite: nur die Wege, alles Einstellbare liegt eine Seite tiefer */
  function haupt(lage: Lage) {
    const { wahl, laeuft, raum, gespeichert } = lage;
    const { art, wert } = wahl.sieg;
    const sieg = art === 'capture' ? `Capture: ${SIEGE[art].wort(noetig(wert, lage.punkte))}` : SIEGE[art].werte.length ? SIEGE[art].wort(wert) : SIEGE[art].name;
    const wege = raum
      ? zeileMit('online', `Raum ${raum.toUpperCase()}`, 'Mitspieler und Verbindung') +
        zeileMit('partie', 'Spieleinstellungen', 'gelten ab der nächsten Partie im Raum') +
        zeileMit('neuImRaum', 'Neue Partie im Raum', sieg)
      : (gespeichert ? zeileMit('fortsetzen', laeuft ? 'Gespeicherte Partie' : 'Weiterspielen', `gegen ${GEGNER[gespeichert.rot][0]}, Stand ${uhr(gespeichert.tick / TICKS_PRO_SEKUNDE)}`, laeuft ? '' : 'haupt') : '') +
        zeileMit('partie', 'Neue Partie', `gegen ${GEGNER[gegnerWahl(lage)][0]}, ${sieg}`, laeuft || gespeichert ? '' : 'haupt') +
        zeileMit('online', 'Mehrspieler', 'bis zu vier, per Raumcode') +
        zeileMit('duell', 'KI-Duell', 'zwei KIs, du schaust zu');
    return `<div><h1>Automation-Battler</h1><p class="unter">Baue Fabriken, liefere Formen, verschiebe die Front.</p></div>
      <nav class="wege">${laeuft ? knopf('weiter', '<b>Weiterspielen</b>', 'haupt') : ''}${wege}</nav>
      <div class="reihe abschnitt">${knopf('einstellungen', 'Einstellungen')}${knopf('hilfe', 'So geht’s')}${knopf('editor', 'Map-Designer')}</div>`;
  }

  function partie(lage: Lage) {
    const { wahl, laeuft, raum } = lage;
    // erst der Modus: er bestimmt, welche Karten es gibt
    const teile = `${siegWahl(wahl.sieg, lage.punkte)}${kartenWahl(lage)}${ratenWahl(wahl)}`;
    if (raum) return `<div><h2>Spieleinstellungen</h2><p class="unter">Gilt ab der nächsten Partie im Raum, wenn du der Gastgeber bist. Karten für 2 gegen 2 wählst du im Raum.</p></div>${teile}${fuss()}`;
    return `<h2>Neue Partie</h2>
      <h3>Gegner</h3>${auswahl('gegner', 'Gegner', gegnerWahl(lage), gegner)}
      ${teile}
      ${fuss(knopf('start', laeuft ? 'Neue Partie starten' : 'Partie starten', 'haupt gross'))}`;
  }

  function duell(lage: Lage) {
    const farbe = (id: 'blau' | 'rot', name: string) => `<h3 style="color:var(--${id})">${name}</h3>${auswahl(id, name, duellWahl(id, lage), profile)}`;
    return `<div><h2>KI-Duell</h2><p class="unter">Zwei KIs spielen gegeneinander, du schaust zu.</p></div>
      ${farbe('blau', 'Blau')}
      ${farbe('rot', 'Rot')}
      ${siegWahl(lage.wahl.sieg, lage.punkte)}
      ${kartenWahl(lage)}
      ${ratenWahl(lage.wahl)}
      ${fuss(knopf('duellStart', 'Duell starten', 'haupt gross'))}`;
  }

  const einstellungen = (lage: Lage) => `<h2>Einstellungen</h2>${designWahl()}${tonWahl(lage)}${fuss()}`;

  function hilfe({ rezepte, laeuft, sieg, punkte }: Lage) {
    const inhalt: Record<Reiter, string> = {
      ziel: `<p>Fördere Formen, verarbeite sie und liefere die <b>Zielformen</b> oben links.</p>
        <p>Die Lage zählt: eine gedrehte Form ist eine andere, außer sie sieht genauso aus.</p>
        <p><b>Blaupausen:</b> Gebäude markieren und B drücken speichert sie. B ohne Markierung zeigt die Liste: dort einsetzen, umbenennen oder löschen.</p>
        <p>Im <b>Vortex</b> (dem Wirbel in deiner Basis) bringen sie Forschungspunkte. Im <b>Frontposten</b> erzeugen sie Druck, der dein Gebiet ausdehnt. Gebaut wird nur auf eigenem Gebiet.</p>
        <p><b>Die Front:</b> Der Druck eines Frontpostens ist Stückzahl × Stufenwert (1, 2, 4, 8, 16) und wirkt ${FRONTPOSTEN.radius} Felder weit, darin überall gleich stark (der Kreis um den Posten). Mehrere Posten addieren sich nicht: je Zone zählt nur der stärkste, auch im Team. Wer in einer Zone mehr Druck hat, nimmt sie ein, immer gleich schnell und Zone um Zone vom eigenen Gebiet aus. Rauten an der Grenze zeigen, wer im Vorteil ist, weiß heißt Patt.</p>
        <p><b>Forschung:</b> Höhere Schritte verlangen neben Punkten gelieferte Formen höherer Stufen.</p>
        <p>Die <b>Türme</b> auf der Karte gehören dem, dem ihre Zone gehört. Sie dämpfen gegnerischen Druck in ihrem Umkreis. Ein Turm wechselt erst, wenn man seine Zone eine Weile hält.</p>
        <p><b>Capture:</b> Auf der Karte stehen Siegpunkte (Fahnen). Sie haben keine Wirkung, zählen aber für den Sieg. Halte ihre Zone ${UEBERNAHME.dauer / TICKS_PRO_SEKUNDE} Sekunden, dann gehören sie dir, bis der Gegner dasselbe tut.</p>
        <p><b>Missionen:</b> Sobald alle den Stapler haben, frühestens nach ${MISSION.erste / 1200} Minuten, ist eine Sonderform gefragt, die in genau 4 Schritten entsteht. Sie braucht nur Geräte, die alle schon erforscht haben, und ist ${MISSION.laufzeit / 1200} Minuten offen. Die nächste kommt ${MISSION.pause === 1200 ? 'eine Minute' : `${MISSION.pause / 1200} Minuten`} nach Ablauf der vorigen oder ihres Tempo-Bonus. Wer zuerst ${MISSION.stueck} davon in den Vortex liefert (im Team zusammen), bekommt ${MISSION.dauer / 20} Sekunden lang +${MISSION.boost} % auf die ganze Fabrik: Extraktoren, Bänder, Maschinen und Frontposten, die dann auch stärker drücken.</p>
        <p>${siegSatz(sieg, sieg.art === 'capture' ? punkte : 0)}</p>
        <p>Mit mehreren Spielern scheidet aus, wessen Vortex fällt. Es gewinnt, wer als Letzter steht, oder das Team mit dem meisten Gebiet. Verbündete drücken gemeinsam und dürfen beieinander bauen.</p>
        <p>Die dunklen Löcher in der Karte lassen sich nicht bebauen. Hinüber kommst du erst mit einer ausgebauten Brücke (beim Bandziehen E und Q).</p>
        <p>An jeder Maschine zeigt <b class="ein">▶ grün</b> einen Eingang und <b class="aus">▶ orange</b> einen Ausgang. Ein Punkt in der Ecke heißt: gelb = es fehlt etwas, rot = Ausgang voll.</p>`,
      formen: laeuft ? `<p class="unter">So entstehen die Zielformen dieser Partie:</p><ol class="rezepte">${rezepte()}</ol>` : '<p>Jede Partie lost neue Zielformen aus. Die Bauschritte findest du im Spiel hier oder mit einem Klick auf eine Zielform oben links.</p>',
      tasten: `<dl class="tasten">${TASTEN.map(([k, text]) => `<dt>${k.map((x) => `<kbd>${x}</kbd>`).join('')}</dt><dd>${text}</dd>`).join('')}</dl>`,
    };
    const r = (id: Reiter, name: string) => `<button data-reiter="${id}" class="${id === reiter ? 'an' : ''}" aria-pressed="${id === reiter}">${name}</button>`;
    return `<h2>So geht’s</h2><div class="reiter">${r('ziel', 'Ziel')}${r('formen', 'Zielformen')}${r('tasten', 'Steuerung')}</div>${inhalt[reiter]}
      ${fuss()}`;
  }

  function male() {
    blatt.innerHTML = { haupt, partie, duell, einstellungen, hilfe }[seite](t.lage());
  }
  /** die Leisten dahinter sind solange nicht bedienbar */
  const schalte = (offen: boolean) => {
    el.hidden = !offen;
    for (const id of ['kopf', 'fuss']) document.getElementById(id)!.inert = offen;
    t.umgeschaltet();
  };
  const zeige = (s: Seite) => {
    seite = s;
    schalte(true);
    male();
    blatt.scrollTop = 0;
    blatt.querySelector<HTMLElement>(blatt.querySelector('button.haupt') ? 'button.haupt' : 'button')?.focus({ preventScroll: true });
  };
  const zu = () => schalte(false);

  /** neu zeichnen und die gerade bediente Auswahl wieder greifen */
  const maleMitFokus = (name: string, value: string) => {
    male();
    blatt.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)!.focus();
  };

  // die Siegbedingung gilt sofort als gewählt, auch wenn es danach online weitergeht
  blatt.addEventListener('change', (e) => {
    const { name, value } = e.target as HTMLInputElement;
    if (name === 'karte') { t.waehleKarte(value); return male(); } // Capture: die Punktzahl hängt an der Karte
    if (name === 'raten' || name.startsWith('rate-')) {
      t.waehleRaten(name === 'raten' ? { ratenModus: value as RatenModus } : { eigeneRaten: { ...t.lage().wahl.eigeneRaten, [name.slice(5)]: +value } });
      return maleMitFokus(name, value);
    }
    if (name === 'gegner' || name === 'blau' || name === 'rot') angeklickt[name] = value;
    else if (name === 'sieg' || name === 'wert') {
      t.waehleSieg(siegAus(t.lage().wahl.sieg, name, value));
      // ein anderer Modus hat andere Karten und Werte: alles neu
    } else return;
    maleMitFokus(name, value);
  });

  blatt.addEventListener('input', (e) => {
    const { name, value } = e.target as HTMLInputElement;
    // wer am Regler zieht, will etwas hören
    if (name === 'effekte' || name === 'musik') t.waehleTon({ [name]: +value, an: true });
  });

  blatt.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.nimm) {
      t.waehleDesign(b.dataset.nimm as DesignId);
      male();
      return blatt.querySelector<HTMLElement>(`[data-nimm="${b.dataset.nimm}"]`)!.focus();
    }
    if (b.dataset.reiter) { reiter = b.dataset.reiter as Reiter; return male(); }
    const tat = b.dataset.tat!;
    if (tat === 'editor') return t.editor(); // das Menü bleibt offen, falls man doch nicht geht
    if (tat === 'haupt' || tat === 'partie' || tat === 'duell' || tat === 'einstellungen' || tat === 'hilfe') return zeige(tat);
    // die Wahl lesen, bevor das Menü schließt
    const lage = t.lage();
    const { sieg, ratenModus, eigeneRaten } = lage.wahl;
    const w: Wahl | null = tat === 'start' ? { blau: 'mensch', rot: gegnerWahl(lage), sieg, ratenModus, eigeneRaten }
      : tat === 'duellStart' ? { blau: duellWahl('blau', lage), rot: duellWahl('rot', lage), sieg, ratenModus, eigeneRaten } : null;
    zu();
    if (w) t.starte(w);
    else if (tat === 'fortsetzen') t.fortsetzen();
    else if (tat === 'online') t.online();
    else if (tat === 'neuImRaum') t.neuImRaum();
  });

  return {
    zeige,
    /** Esc: eine Seite zurück, vom Hauptmenü ins Spiel */
    zurueck() {
      if (seite !== 'haupt') return zeige('haupt');
      if (t.lage().laeuft) zu();
    },
    offen: () => !el.hidden,
    /** die Startseite neu zeichnen, wenn sich an der Lage etwas geändert hat */
    auffrischen() {
      if (el.hidden || seite !== 'haupt') return;
      male();
      blatt.querySelector<HTMLElement>('button.haupt')?.focus({ preventScroll: true });
    },
    zu,
  };
}
