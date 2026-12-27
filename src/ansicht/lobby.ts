// Das Lobby-Fenster: wer mitspielt, in welchem Team, welche Plätze eine KI bekommt.
import { KARTE4, KI_PROFILE, Profil, Sieg } from '../config';
import { siegAus, siegSatz, siegWahl } from './menue';
import { besetze, Modus, Platz, PlatzArt, reihenfolge } from '../net/lobby';
import { gastgeberStand, mpGastgeber, mpLeave, mpLobby, mpName, mpRegel, mpStart, mpTeam, Partie, raumLink } from '../net/mp';
import { farben } from './farben';
import { gewaehlteKarte, punktZahl, Vortexe, waehlbar, waehleKarte } from '../karten';
import { vortexeFuer } from '../sim/landkarte';

type Status = (titel: string | null, html?: string, knoepfe?: { text: string; tu: () => void; wichtig?: boolean }[]) => void;
interface Umfeld { sieg: Sieg; waehleSieg(sieg: Sieg): void; raten: string; toast(t: string): void; zurueck(): void; neu(): void }

const sicher = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const option = (wert: string, name: string, gewaehlt: string) => `<option value="${wert}"${wert === gewaehlt ? ' selected' : ''}>${name}</option>`;
const wahl = (name: string, label: string, gewaehlt: string, werte: [string, string][]) =>
  `<select data-${name} aria-label="${label}">${werte.map(([w, n]) => option(w, n, gewaehlt)).join('')}</select>`;

/** ein Platz als Wert der Auswahl: mensch, offen, zu oder ki:<Profil> */
const belegung = (p: Platz) => (p.art === 'ki' ? `ki:${p.profil}` : p.art);
const KIS = Object.entries(KI_PROFILE).map(([w, p]): [string, string] => [`ki:${w}`, `KI ${p.name}`]);
const BELEGUNG: [string, string][] = [['offen', 'Offen für Mitspieler'], ...KIS, ['zu', 'Leer']];
// der eigene Platz: wer ihn abgibt, schaut zu
const EIGENE: [string, string][] = [['mensch', 'Du'], ...KIS.map(([w, n]): [string, string] => [w, `${n} (du schaust zu)`]), ['zu', 'Leer (du schaust zu)']];

export function zeichneLobby(mp: Partie, status: Status, um: Umfeld) {
  const { lobby, host, code } = mp;
  const capture = um.sieg.art === 'capture';
  const teams = lobby.modus !== 'alle', gemeinsam = lobby.modus === 'gemeinsam';
  const reihe = reihenfolge(lobby);
  const seite = (p: Platz) => +(p.team !== reihe[0].team);
  const farbe = farben(gemeinsam ? [0, 1] : reihe.map((p, i) => (teams ? seite(p) : i))).spieler;
  // links steht, wer auf dem Platz spielt, rechts sein Team
  const zeile = (p: Platz, i: number) => {
    const ich = i === mp.platz, da = p.art === 'mensch' || p.art === 'ki';
    const punkt = da ? `<i style="background:${farbe[gemeinsam ? seite(p) : reihe.indexOf(p)].farbe}"></i>` : '<i></i>';
    const name = p.art === 'mensch' ? `${sicher(p.name)}${ich ? ' (du)' : i === 0 ? ' (Gastgeber)' : ''}`
      : p.art === 'ki' ? `KI ${KI_PROFILE[p.profil].name}` : p.art === 'offen' ? 'Wartet auf Mitspieler …' : 'Leer';
    const auswahl = (werte: [string, string][]) => wahl(`platz="${i}"`, `Wer spielt auf Platz ${i + 1}`, belegung(p), werte);
    const wer = !host ? `<b>${name}</b>`
      : i === 0 ? auswahl(EIGENE.map(([w, n]) => [w, w === 'mensch' ? `${sicher(mp.name || 'Gastgeber')} (du)` : n]))
        : p.art === 'mensch' ? `<b>${name}</b><button data-raus="${i}">Entfernen</button>` : auswahl(BELEGUNG);
    const team = !teams || !da ? '' : ich || host ? wahl(`team="${i}"`, `Team von Platz ${i + 1}`, String(p.team), [['0', 'Team A'], ['1', 'Team B']]) : `<b>Team ${p.team ? 'B' : 'A'}</b>`;
    return `<li>${punkt}<span>${wer}</span><span>${team}</span></li>`;
  };
  const kopf = `<li class="spalten"><i></i><span>Wer spielt</span><span>${teams ? 'Team' : ''}</span></li>`;
  const MODI: [string, string][] = [['alle', 'Jeder gegen jeden'], ['teams', 'Zwei Teams, jeder mit eigener Fabrik'], ['gemeinsam', 'Zwei Teams, je eine gemeinsame Fabrik']];
  const modus = host ? wahl('modus', 'Spielweise', lobby.modus, MODI) : `<b>${MODI.find(([w]) => w === lobby.modus)?.[1]}</b>`;
  // offene Plätze zählen mit: der Gastgeber wählt die Karte, bevor alle da sind
  const sitze = reihenfolge({ ...lobby, plaetze: lobby.plaetze.map((p) => (p.art === 'offen' ? { ...p, art: 'mensch' as const } : p)) });
  const vortexe = vortexeFuer(gemeinsam ? [0, 1] : sitze.map((p, i) => (teams ? +(p.team !== sitze[0].team) : i)));
  const karten = !host || !vortexe ? '' : `<p>Karte ${wahl('karte', 'Karte', sicher(gewaehlteKarte(vortexe, capture)), [['', vortexe === 4 ? 'Große Karte mit vier Ecken' : 'Standardkarte'], ...waehlbar(vortexe, capture).map((w): [string, string] => [sicher(w.wert), sicher(w.name)])])}</p>`;
  // ohne passende Zweier- oder Vierer-Aufstellung gilt die große Karte mit ihren Punkten
  const punkte = vortexe ? punktZahl(vortexe) : KARTE4.punkte.length * 4;
  // der Gastgeber wählt hier, die anderen lesen mit
  const regel = host ? `<div class="lobbyregel">${siegWahl(um.sieg, punkte)}<p>${siegSatz(um.sieg, punkte)}${um.raten}</p></div>` : `<p>${sicher(lobby.regel ?? '')}</p>`;
  if (host) mpRegel(siegSatz(um.sieg, punkte) + um.raten);
  const mehr = [
    !vortexe ? 'In dieser Aufstellung gilt die große Karte mit vier Ecken.' : '',
    gemeinsam && reihe.some((p) => p.art === 'ki' && reihe.some((q) => q.art === 'mensch' && q.team === p.team)) ? 'An einer gemeinsamen Fabrik mit Menschen baut keine KI mit.' : '',
  ].filter(Boolean).join(' ');
  const einladen = host
    ? `<p>Schicke deinen Mitspielern den Link oder den Code.</p><p class="code">${code.toUpperCase()}</p><p><input id="raumlink" readonly value="${raumLink(code)}"></p><p id="raumstand"></p>`
    : `<p>Der Gastgeber startet die Partie.</p>`;
  status(`Lobby ${code.toUpperCase()}`, `${einladen}<p><input id="name" maxlength="16" placeholder="Dein Name" aria-label="Dein Name" value="${sicher(mp.name)}"></p><p>${modus}</p>${karten}<ul class="lobby">${kopf}${lobby.plaetze.map(zeile).join('')}</ul><p>${[host && lobby.plaetze[0].art !== 'mensch' ? 'Du schaust nur zu.' : '', mehr].filter(Boolean).join(' ')}</p>${regel}`, [
    ...(host ? [
      { text: 'Partie starten', wichtig: true, tu: () => { const nein = mpStart(); if (nein) um.toast(nein); } },
      { text: 'Link kopieren', tu: () => void navigator.clipboard?.writeText(raumLink(code)).then(() => um.toast('Link kopiert')) },
      { text: 'Hauptmenü', tu: um.zurueck },
    ] : []),
    { text: 'Raum verlassen', tu: () => { void mpLeave(); um.zurueck(); } },
  ]);

  const text = document.getElementById('onlinetext')!;
  for (const i of text.querySelectorAll<HTMLInputElement>('input[name="sieg"], input[name="wert"]'))
    i.addEventListener('change', () => {
      um.waehleSieg(siegAus(um.sieg, i.name as 'sieg' | 'wert', i.value));
      um.neu();
      text.querySelector<HTMLInputElement>(`input[name="${i.name}"][value="${i.value}"]`)?.focus();
    });
  text.querySelector<HTMLInputElement>('#name')!.addEventListener('change', (e) => mpName((e.target as HTMLInputElement).value));
  text.querySelector<HTMLSelectElement>('select[data-karte]')?.addEventListener('change', (e) => { waehleKarte((e.target as HTMLSelectElement).value, vortexe as Vortexe, capture); um.neu(); });
  text.querySelector<HTMLSelectElement>('select[data-modus]')?.addEventListener('change', (e) => mpLobby((l) => (l.modus = (e.target as HTMLSelectElement).value as Modus)));
  for (const s of text.querySelectorAll<HTMLSelectElement>('select[data-platz]'))
    s.addEventListener('change', () => {
      const [art, profil] = s.value.split(':') as [PlatzArt, Profil?];
      const i = +s.dataset.platz!;
      if (i === 0) mpGastgeber(art, profil);
      else mpLobby((l) => besetze(l, i, art, profil));
    });
  for (const k of text.querySelectorAll<HTMLButtonElement>('button[data-raus]')) k.addEventListener('click', () => mpLobby((l) => besetze(l, +k.dataset.raus!, 'offen')));
  for (const s of text.querySelectorAll<HTMLSelectElement>('select[data-team]'))
    s.addEventListener('change', () => {
      const i = +s.dataset.team!;
      if (i === mp.platz) mpTeam(+s.value);
      else mpLobby((l) => (l.plaetze[i].team = +s.value));
    });
  // zeigt beim Warten, ob der Raum erreichbar ist und ob eine Anfrage ankommt
  const stand = text.querySelector<HTMLElement>('#raumstand');
  if (stand) {
    const zeige = () => {
      if (!stand.isConnected) return clearInterval(uhr);
      stand.textContent = mp.gaeste.size ? `${mp.gaeste.size} Mitspieler verbunden.` : gastgeberStand(mp.room);
    };
    const uhr = setInterval(zeige, 1000);
    zeige();
  }
}
