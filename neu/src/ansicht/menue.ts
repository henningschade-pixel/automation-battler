// Hauptmenü und Anleitung. Zeichnet nur; was ein Klick bewirkt, bestimmt der Aufrufer.
import { GEBIET, KI_PROFILE, Profil, TICKS_PRO_SEKUNDE } from '../config';
import type { Gegner, Spieler } from '../protokoll';

export interface Wahl { blau: Spieler; rot: Gegner }

export interface Lage {
  wahl: Wahl;
  laeuft: boolean; // eine Partie, zu der man zurückkehren kann
  raum: string | null; // Code der laufenden Online-Partie
  rezepte: () => string; // Liste der Zielformen der laufenden Partie
}

export interface Taten {
  lage(): Lage;
  umgeschaltet(): void; // Menü geöffnet oder geschlossen
  starte(wahl: Wahl): void;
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

const MINUTEN = GEBIET.zeitlimit / TICKS_PRO_SEKUNDE / 60;

const TASTEN: [string[], string][] = [
  [['1–0', 'Q'], 'Gebäude wählen'],
  [['R'], 'drehen'],
  [['M'], 'spiegeln'],
  [['X'], 'abreißen (oder rechte Maustaste)'],
  [['C'], 'beim Bandziehen: Anker setzen (Rücktaste nimmt ihn zurück)'],
  [['V'], 'mehrere Gebäude wählen (oder Umschalt + Ziehen), dann C kopieren, Entf löschen'],
  [['T'], 'Forschung'],
  [['Leertaste'], 'Pause'],
  [['WASD'], 'Karte schieben, Mausrad zoomt'],
  [['F'], 'ganze Karte'],
  [['Esc'], 'abwählen, dann Menü'],
];

const knopf = (tat: string, text: string, klasse = '') => `<button data-tat="${tat}" class="${klasse}">${text}</button>`;
const auswahl = (name: string, gewaehlt: string, werte: [string, string, string][]) =>
  `<div class="wahl" role="radiogroup">${werte.map(([w, n, t]) => `<label><input type="radio" name="${name}" value="${w}"${w === gewaehlt ? ' checked' : ''}><b>${n}</b><small>${t}</small></label>`).join('')}</div>`;

export function baueMenue(el: HTMLElement, t: Taten) {
  const blatt = el.querySelector<HTMLElement>('.blatt')!;
  let seite: Seite = 'haupt';
  let reiter: Reiter = 'ziel';

  const gegner = Object.entries(GEGNER).map(([w, [n, text]]): [string, string, string] => [w, n, text]);

  function haupt({ wahl, laeuft, raum }: Lage) {
    const kopf = `<div><h1>Automation-Battler</h1><p class="unter">Baue Fabriken, liefere Formen, verschiebe die Front.</p></div>`;
    const weiter = laeuft ? knopf('weiter', 'Weiterspielen', 'haupt gross') : '';
    if (raum)
      return `${kopf}${weiter}<div class="reihe links">${knopf('online', `Raum ${raum.toUpperCase()}`)}${knopf('neuImRaum', 'Neue Partie im Raum')}${knopf('hilfe', 'So geht’s')}</div>`;
    const rot = wahl.rot;
    return `${kopf}${weiter}
      <div class="abschnitt"><h3>${laeuft ? 'Neue Partie gegen' : 'Dein Gegner'}</h3>${auswahl('rot', rot, gegner)}
      ${knopf('start', laeuft ? 'Neue Partie starten' : 'Partie starten', laeuft ? 'gross' : 'haupt gross')}</div>
      <div class="abschnitt"><div class="reihe links">${knopf('online', 'Zu zweit online')}${knopf('duell', 'KI-Duell ansehen')}${knopf('hilfe', 'So geht’s')}</div>
      <p class="unter"><a href="../">Zum bisherigen Spiel</a></p></div>`;
  }

  function duell({ wahl }: Lage) {
    const profile = gegner.filter(([w]) => w !== 'uebung');
    const ki = (w: string) => (w in KI_PROFILE ? (w as Profil) : 'normal');
    return `<div><h2>KI-Duell</h2><p class="unter">Zwei KIs spielen gegeneinander, du schaust zu.</p></div>
      <h3 style="color:var(--blau)">Blau</h3>${auswahl('blau', ki(wahl.blau), profile)}
      <h3 style="color:var(--rot)">Rot</h3>${auswahl('rot', ki(wahl.rot), profile)}
      <div class="reihe">${knopf('duellStart', 'Duell starten', 'haupt gross')}${knopf('haupt', 'Zurück', 'gross')}</div>`;
  }

  function hilfe({ rezepte, laeuft }: Lage) {
    const inhalt: Record<Reiter, string> = {
      ziel: `<p>Fördere Formen, verarbeite sie und liefere die <b>Zielformen</b> oben links.</p>
        <p>Im <b>Vortex</b> (dem Wirbel in deiner Basis) bringen sie Forschungspunkte. Im <b>Frontposten</b> erzeugen sie Druck, der dein Gebiet ausdehnt. Gebaut wird nur auf eigenem Gebiet.</p>
        <p>Du gewinnst, wenn der gegnerische Vortex fällt, oder nach ${MINUTEN} Minuten mit mehr Gebiet.</p>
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
  /** die Leisten dahinter sind solange nicht bedienbar */
  const schalte = (offen: boolean) => {
    el.hidden = !offen;
    for (const id of ['kopf', 'fuss']) document.getElementById(id)!.inert = offen;
    t.umgeschaltet();
  };
  const zeige = (s: Seite) => { seite = s; schalte(true); male(); blatt.querySelector<HTMLElement>('button')?.focus(); };
  const zu = () => schalte(false);
  const gewaehlt = (name: string) => blatt.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)!.value;

  blatt.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.reiter) { reiter = b.dataset.reiter as Reiter; return male(); }
    const tat = b.dataset.tat!;
    if (tat === 'haupt' || tat === 'duell' || tat === 'hilfe') return zeige(tat);
    // die Wahl lesen, bevor das Menü schließt
    const w: Wahl | null = tat === 'start' ? { blau: 'mensch', rot: gewaehlt('rot') as Gegner }
      : tat === 'duellStart' ? { blau: gewaehlt('blau') as Profil, rot: gewaehlt('rot') as Profil } : null;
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
