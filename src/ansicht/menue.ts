// Hauptmenü und Anleitung. Zeichnet nur; was ein Klick bewirkt, bestimmt der Aufrufer.
import { KI_PROFILE, Profil, Sieg, SIEG } from '../config';
import type { Gegner, Spieler } from '../protokoll';
import { aktiv, DESIGNS, DesignId } from './design';
import type { Ton } from './ereignisse';

export interface Wahl { blau: Spieler; rot: Gegner; sieg: Sieg }

export interface Lage {
  wahl: Wahl;
  ton: Ton;
  karten: { wert: string; name: string }[]; // mitgelieferte und eigene Karten für zwei
  karte: string; // gewählte Karte, '' = Standardkarte
  laeuft: boolean; // eine Partie, zu der man zurückkehren kann
  raum: string | null; // Code der laufenden Online-Partie
  sieg: Sieg; // Siegbedingung der laufenden Partie, sonst die gewählte
  rezepte: () => string; // Liste der Zielformen der laufenden Partie
}

export interface Taten {
  lage(): Lage;
  umgeschaltet(): void; // Menü geöffnet oder geschlossen
  starte(wahl: Wahl): void;
  waehleSieg(sieg: Sieg): void;
  waehleDesign(id: DesignId): void;
  waehleKarte(name: string): void;
  waehleTon(neu: Partial<Ton>): void;
  editor(): void;
  online(): void;
  neuImRaum(): void;
}

type Seite = 'haupt' | 'duell' | 'hilfe';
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
  zerstoerung: { name: 'Zerstörung', text: 'Ohne Grenze, bis ein Vortex fällt.', werte: [], wort: () => '' },
};
const vorgabe = (art: Sieg['art']): Sieg => ({ art, wert: art === SIEG.art ? SIEG.wert : (SIEGE[art].werte[2] ?? 0) });

export function siegSatz({ art, wert }: Sieg) {
  const weg = 'Du gewinnst, wenn der gegnerische Vortex fällt';
  if (art === 'zeit') return `${weg}, oder nach ${wert} Minuten mit mehr Gebiet.`;
  if (art === 'gebiet') return `${weg} oder du als Erster ${wert} % der Karte hältst.`;
  return `${weg}. Ein Zeitlimit gibt es nicht.`;
}

/** gemerkte Wahl aus dem Browser; Unbrauchbares wird zum Standard */
export function leseSieg(text: string | null): Sieg {
  try {
    const s = JSON.parse(text ?? '') as Sieg;
    if (s.art === 'zerstoerung' || SIEGE[s.art]?.werte.includes(s.wert)) return { art: s.art, wert: s.wert };
  } catch { /* nichts oder Unlesbares gemerkt */ }
  return { ...SIEG };
}

const TASTEN: [string[], string][] = [
  [['1–0'], 'Gebäude wählen'],
  [['R'], 'drehen'],
  [['M'], 'spiegeln'],
  [['Maus halten'], 'links baut Feld für Feld; rechts wählt Werkzeug oder Auswahl ab, sonst reißt es ab'],
  [['X'], 'Waren vom Band oder aus Maschineneingängen nehmen'],
  [['C'], 'beim Bandziehen: Anker setzen (Rücktaste nimmt ihn zurück)'],
  [['E', 'Q'], 'beim Bandziehen: Band anheben (E) und wieder absenken (Q), eine Brücke'],
  [['Umschalt'], 'links ziehen wählt mehrere oder nimmt dazu (C kopiert, Entf löscht), rechts ziehen nimmt aus der Auswahl; ohne Auswahl reißt es das Rechteck ab'],
  [['Strg', 'Z'], 'Bauen und Abreißen rückgängig'],
  [['V'], 'Auswahl-Werkzeug'],
  [['T'], 'Forschung'],
  [['Leertaste'], 'Pause'],
  [['WASD'], 'Karte schieben, Mausrad zoomt'],
  [['F'], 'ganze Karte'],
  [['N'], 'Ton aus und an'],
  [['Esc'], 'abwählen, dann Menü'],
];

const knopf = (tat: string, text: string, klasse = '') => `<button data-tat="${tat}" class="${klasse}">${text}</button>`;
const auswahl = (name: string, gewaehlt: string, werte: [string, string, string][]) =>
  `<div class="wahl${werte.length === 3 ? ' drei' : ''}" role="radiogroup">${werte.map(([w, n, t]) => `<label><input type="radio" name="${name}" value="${w}"${w === gewaehlt ? ' checked' : ''}><b>${n}</b><small>${t}</small></label>`).join('')}</div>`;

const siegWahl = ({ art, wert }: Sieg) => {
  const arten = Object.entries(SIEGE).map(([w, s]): [string, string, string] => [w, s.name, s.text]);
  const { werte, wort } = SIEGE[art];
  const wertWahl = werte.length
    ? `<div class="werte" role="radiogroup" aria-label="${SIEGE[art].name}">${werte.map((w) => `<label><input type="radio" name="wert" value="${w}"${w === wert ? ' checked' : ''}><span>${wort(w)}</span></label>`).join('')}</div>`
    : '';
  return `<h3>Sieg durch</h3>${auswahl('sieg', art, arten)}${wertWahl}`;
};

/** Namen stammen aus Dateien: nie ungeschützt ins HTML */
const sicher = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const kartenWahl = ({ karten, karte }: Lage) =>
  `<h3>Karte</h3><div class="reihe links"><select name="karte" aria-label="Karte">${[{ wert: '', name: 'Standardkarte' }, ...karten].map(({ wert, name }) => `<option value="${sicher(wert)}"${wert === karte ? ' selected' : ''}>${sicher(name)}</option>`).join('')}</select>${knopf('editor', 'Map-Designer')}</div><p class="unter">Karten für 2 gegen 2 wählst du im Mehrspieler-Raum.</p>`;

const regler = (name: 'effekte' | 'musik', text: string, wert: number) =>
  `<label><span>${text}</span><input type="range" name="${name}" min="0" max="100" step="5" value="${wert}"></label>`;
const tonWahl = ({ ton }: Lage) =>
  `<div class="abschnitt ton"><h3>Ton</h3>${regler('effekte', 'Effekte', ton.effekte)}${regler('musik', 'Musik', ton.musik)}</div>`;

const designWahl = () =>
  `<div class="abschnitt"><h3>Design</h3><div class="reihe links">${DESIGNS.map((d) => `<button data-nimm="${d.id}" class="${d === aktiv() ? 'an' : ''}" aria-pressed="${d === aktiv()}">${d.name}</button>`).join('')}</div></div>`;

export function baueMenue(el: HTMLElement, t: Taten) {
  const blatt = el.querySelector<HTMLElement>('.blatt')!;
  let seite: Seite = 'haupt';
  let reiter: Reiter = 'ziel';

  const gegner = Object.entries(GEGNER).map(([w, [n, text]]): [string, string, string] => [w, n, text]);

  function haupt(lage: Lage) {
    const { wahl, laeuft, raum } = lage;
    const kopf = `<div><h1>Automation-Battler</h1><p class="unter">Baue Fabriken, liefere Formen, verschiebe die Front.</p></div>`;
    const weiter = laeuft ? knopf('weiter', 'Weiterspielen', 'haupt gross') : '';
    if (raum)
      return `${kopf}${weiter}<div class="abschnitt">${kartenWahl(lage)}${siegWahl(wahl.sieg)}<p class="unter">Gilt ab der nächsten Partie im Raum, wenn du der Gastgeber bist.</p></div><div class="reihe links">${knopf('online', `Raum ${raum.toUpperCase()}`)}${knopf('neuImRaum', 'Neue Partie im Raum')}${knopf('hilfe', 'So geht’s')}</div>${designWahl()}${tonWahl(lage)}`;
    const rot = wahl.rot;
    return `${kopf}${weiter}
      <div class="abschnitt"><h3>${laeuft ? 'Neue Partie gegen' : 'Dein Gegner'}</h3>${auswahl('rot', rot, gegner)}
      ${kartenWahl(lage)}
      ${siegWahl(wahl.sieg)}
      ${knopf('start', laeuft ? 'Neue Partie starten' : 'Partie starten', laeuft ? 'gross' : 'haupt gross')}</div>
      <div class="abschnitt"><div class="reihe links">${knopf('online', 'Mehrspieler')}${knopf('duell', 'KI-Duell ansehen')}${knopf('hilfe', 'So geht’s')}</div></div>
      ${designWahl()}
      ${tonWahl(lage)}`;
  }

  function duell(lage: Lage) {
    const { wahl } = lage;
    const profile = gegner.filter(([w]) => w !== 'uebung');
    const ki = (w: string) => (w in KI_PROFILE ? (w as Profil) : 'normal');
    return `<div><h2>KI-Duell</h2><p class="unter">Zwei KIs spielen gegeneinander, du schaust zu.</p></div>
      <h3 style="color:var(--blau)">Blau</h3>${auswahl('blau', ki(wahl.blau), profile)}
      <h3 style="color:var(--rot)">Rot</h3>${auswahl('rot', ki(wahl.rot), profile)}
      ${kartenWahl(lage)}
      ${siegWahl(wahl.sieg)}
      <div class="reihe">${knopf('duellStart', 'Duell starten', 'haupt gross')}${knopf('haupt', 'Zurück', 'gross')}</div>`;
  }

  function hilfe({ rezepte, laeuft, sieg }: Lage) {
    const inhalt: Record<Reiter, string> = {
      ziel: `<p>Fördere Formen, verarbeite sie und liefere die <b>Zielformen</b> oben links.</p>
        <p>Im <b>Vortex</b> (dem Wirbel in deiner Basis) bringen sie Forschungspunkte. Im <b>Frontposten</b> erzeugen sie Druck, der dein Gebiet ausdehnt. Gebaut wird nur auf eigenem Gebiet.</p>
        <p>Die <b>Türme</b> auf der Karte gehören dem, dem ihre Zone gehört. Sie dämpfen gegnerischen Druck in ihrem Umkreis und sind schwer zurückzuerobern.</p>
        <p>${siegSatz(sieg)}</p>
        <p>Mit mehreren Spielern scheidet aus, wessen Vortex fällt. Es gewinnt, wer als Letzter steht, oder das Team mit dem meisten Gebiet. Verbündete drücken gemeinsam und dürfen beieinander bauen.</p>
        <p>Die dunklen Löcher in der Karte lassen sich nicht bebauen. Hinüber kommst du erst mit einer ausgebauten Brücke (beim Bandziehen E und Q).</p>
        <p>An jeder Maschine zeigt <b class="ein">▶ grün</b> einen Eingang und <b class="aus">▶ orange</b> einen Ausgang. Ein Punkt in der Ecke heißt: gelb = es fehlt etwas, rot = Ausgang voll.</p>`,
      formen: laeuft ? `<p class="unter">So entstehen die Zielformen dieser Partie:</p><ol class="rezepte">${rezepte()}</ol>` : '<p>Jede Partie lost neue Zielformen aus. Die Bauschritte findest du im Spiel hier oder mit einem Klick auf eine Zielform oben links.</p>',
      tasten: `<dl class="tasten">${TASTEN.map(([k, text]) => `<dt>${k.map((x) => `<kbd>${x}</kbd>`).join('')}</dt><dd>${text}</dd>`).join('')}</dl>`,
    };
    const r = (id: Reiter, name: string) => `<button data-reiter="${id}" class="${id === reiter ? 'an' : ''}" aria-pressed="${id === reiter}">${name}</button>`;
    return `<h2>So geht’s</h2><div class="reiter">${r('ziel', 'Ziel')}${r('formen', 'Zielformen')}${r('tasten', 'Steuerung')}</div>${inhalt[reiter]}
      <div class="reihe">${knopf('haupt', 'Zurück')}</div>`;
  }

  function male() {
    const lage = t.lage();
    blatt.innerHTML = { haupt, duell, hilfe }[seite](lage);
  }
  /** neu zeichnen, die angeklickten Gegner bleiben angeklickt */
  function maleMitWahl() {
    const gemerkt = [...blatt.querySelectorAll<HTMLInputElement>('input[name="rot"]:checked, input[name="blau"]:checked')].map((i) => [i.name, i.value]);
    male();
    for (const [n, w] of gemerkt) blatt.querySelector<HTMLInputElement>(`input[name="${n}"][value="${w}"]`)!.checked = true;
  }
  /** die Leisten dahinter sind solange nicht bedienbar */
  const schalte = (offen: boolean) => {
    el.hidden = !offen;
    for (const id of ['kopf', 'fuss']) document.getElementById(id)!.inert = offen;
    t.umgeschaltet();
  };
  const zeige = (s: Seite) => { seite = s; schalte(true); male(); blatt.querySelector<HTMLElement>('button')?.focus(); };
  const zu = () => schalte(false);
  const gewaehlt = (name: string) => blatt.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)!.value;

  // die Siegbedingung gilt sofort als gewählt, auch wenn es danach online weitergeht
  blatt.addEventListener('change', (e) => {
    const { name, value } = e.target as HTMLInputElement;
    if (name === 'karte') return t.waehleKarte(value);
    if (name !== 'sieg' && name !== 'wert') return;
    const alt = t.lage().wahl.sieg;
    t.waehleSieg(name === 'sieg' ? vorgabe(value as Sieg['art']) : { art: alt.art, wert: +value });
    // Gegnerwahl behalten: nur den Block der Siegbedingung neu zeichnen
    if (name === 'sieg') {
      maleMitWahl();
      blatt.querySelector<HTMLInputElement>(`input[name="sieg"][value="${value}"]`)!.focus();
    }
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
      maleMitWahl();
      return blatt.querySelector<HTMLElement>(`[data-nimm="${b.dataset.nimm}"]`)!.focus();
    }
    if (b.dataset.reiter) { reiter = b.dataset.reiter as Reiter; return male(); }
    const tat = b.dataset.tat!;
    if (tat === 'editor') return t.editor(); // das Menü bleibt offen, falls man doch nicht geht
    if (tat === 'haupt' || tat === 'duell' || tat === 'hilfe') return zeige(tat);
    // die Wahl lesen, bevor das Menü schließt
    const { sieg } = t.lage().wahl;
    const w: Wahl | null = tat === 'start' ? { blau: 'mensch', rot: gewaehlt('rot') as Gegner, sieg }
      : tat === 'duellStart' ? { blau: gewaehlt('blau') as Profil, rot: gewaehlt('rot') as Profil, sieg } : null;
    zu();
    if (w) t.starte(w);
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
    zu,
  };
}
