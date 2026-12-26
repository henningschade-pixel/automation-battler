// Raten-Übersicht vor Spielbeginn: oben die Raten der Partie, darunter die Fertigungskette einer Stufe mit
// Maschinenzahl und Auslastung. Zeichnet nur; wann sie erscheint und was Schließen bewirkt, bestimmt der Aufrufer.
import { parse } from '../sim/formen';
import { jeMinute } from '../sim/bauplan';
import type { Art } from '../sim/raster';
import { Satz, stufenFormen } from '../sim/satz';
import { STANDARD, Werte } from '../sim/werte';
import { warenBild } from './formbild';
import { bauBild } from './grafik';
import { Glied, kette, kleinsterAusstoss, rechne, Stand } from './kette';
import { NAMEN, warenName } from './texte';

const ARTEN = ['extraktor', 'zerschneider', 'rotor', 'stapler', 'faerber', 'mischer'] as const;
const BAND = 60; // Grundtempo des Bandes je Minute
const KARTE = { breit: 138, hoch: 118, x: 26, y: 10 };

const zahl = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
const symbole = new Map<string, string>();
const symbol = (art: Art) => {
  const k = `${document.documentElement.dataset.design}-${art}`;
  if (!symbole.has(k)) symbole.set(k, bauBild(art).toDataURL());
  return `<img alt="" src="${symbole.get(k)}">`;
};

/** die Raten aller Maschinen; der Balken zeigt, wie viele davon ein volles Band füllen oder leeren */
function ratenLeiste(w: Werte) {
  const kachel = (art: (typeof ARTEN)[number]) => {
    const rate = jeMinute(art, w), sonst = jeMinute(art, STANDARD), n = BAND / rate;
    const anders = rate === sonst ? '' : `<em class="${rate > sonst ? 'mehr' : 'weniger'}">Standard ${sonst}</em>`;
    return `<div class="masch">${symbol(art)}<span>${NAMEN[art]}</span><p><b>${rate}</b> je Minute</p>
      <div class="teile" title="${zahl(n)} Stück für ein volles Band">${'<i></i>'.repeat(Math.ceil(n))}</div><small>${zahl(n)} je Band</small>${anders}</div>`;
  };
  const farbe = w.menge.faerber![1], sonst = STANDARD.menge.faerber![1];
  return `<div class="leiste-raten">${ARTEN.map(kachel).join('')}<div class="masch">${symbol('faerber')}<span>Farbe je Form</span><p><b>${farbe}</b> im Färber</p>
    ${farbe === sonst ? '' : `<em class="${farbe < sonst ? 'mehr' : 'weniger'}">Standard ${sonst}</em>`}</div></div>`;
}

/** Spalte nach Abstand zum Ergebnis, Zeilen so, dass jeder Abnehmer mittig vor seinen Zulieferern steht */
function lege(glieder: Glied[]) {
  const tiefe = glieder.map(() => 0);
  for (let i = glieder.length - 1; i >= 0; i--) for (const j of glieder[i].von) tiefe[j] = Math.max(tiefe[j], tiefe[i] + 1);
  const zeile: number[] = [];
  let frei = 0;
  const setze = (i: number): void => {
    if (zeile[i] !== undefined) return;
    glieder[i].von.forEach(setze);
    const von = glieder[i].von.map((j) => zeile[j]);
    zeile[i] = von.length ? von.reduce((a, b) => a + b) / von.length : frei++;
  };
  setze(glieder.length - 1);
  const spalten = Math.max(...tiefe) + 1;
  return {
    orte: glieder.map((_, i) => ({ x: (spalten - 1 - tiefe[i]) * (KARTE.breit + KARTE.x), y: zeile[i] * (KARTE.hoch + KARTE.y) })),
    breit: spalten * (KARTE.breit + KARTE.x) - KARTE.x,
    hoch: frei * (KARTE.hoch + KARTE.y) - KARTE.y,
  };
}

function karte(s: Stand, ort: { x: number; y: number }, ende: boolean) {
  const klasse = s.auslastung === 100 ? 'voll' : s.auslastung >= 70 ? 'teils' : 'leer';
  const dreh = s.art === 'rotor' && s.mal > 1 ? ` (${s.mal}× drehen)` : '';
  const baender = s.bedarf > BAND ? `, ${Math.ceil(s.bedarf / BAND)} Bänder` : '';
  return `<div class="glied${ende ? ' ende' : ''}" style="left:${ort.x}px;top:${ort.y}px" title="${NAMEN[s.art]}${dreh}: je ${s.rate} je Minute">
    <span class="kopf">${symbol(s.art)}${NAMEN[s.art]}</span>
    <p><b>${s.anzahl}×</b>${warenBild(s.ware, 30)}</p>
    <small>${s.bedarf} je Minute${baender}</small>
    <div class="last ${klasse}" title="Auslastung"><i style="width:${s.auslastung}%"></i><span>${s.auslastung} %</span></div>
  </div>`;
}

function bild(satz: Satz, stufe: number, ausstoss: number, w: Werte) {
  const glieder = kette(satz, stufe), staende = rechne(glieder, ausstoss, w);
  const { orte, breit, hoch } = lege(glieder);
  const linien = glieder.flatMap((g, i) => g.von.map((j) => {
    const x0 = orte[j].x + KARTE.breit, y0 = orte[j].y + KARTE.hoch / 2, x1 = orte[i].x, y1 = orte[i].y + KARTE.hoch / 2, m = x1 - KARTE.x / 2;
    return `<path d="M${x0} ${y0}H${m}V${y1}H${x1}"/>`;
  }));
  return `<div class="kette" style="width:${breit}px;height:${hoch}px"><svg width="${breit}" height="${hoch}">${linien.join('')}</svg>${staende.map((s, i) => karte(s, orte[i], i === staende.length - 1)).join('')}</div>`;
}

export function baueUebersicht(el: HTMLElement, zu: () => void) {
  const blatt = el.querySelector<HTMLElement>('.blatt')!;
  let satz: Satz, w: Werte;
  let stufe = 2;
  let ausstoss = 0; // 0: kleinster Aufbau ohne Leerlauf
  let knopfText = '';

  const wahl = (name: string, werte: [number, string][], an: number) =>
    `<div class="werte" role="radiogroup" aria-label="${name}">${werte.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}"${v === an ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>`;

  /** breite Ketten passend verkleinern; darunter wird gescrollt */
  function passe() {
    const rahmen = blatt.querySelector<HTMLElement>('.rahmen'), k = rahmen?.firstElementChild as HTMLElement | null;
    if (!rahmen || !k) return;
    const f = Math.min(1, Math.max(0.65, rahmen.clientWidth / k.offsetWidth));
    k.style.transform = `scale(${f})`;
    k.style.marginRight = `${k.offsetWidth * (f - 1)}px`;
    k.style.marginBottom = `${k.offsetHeight * (f - 1)}px`;
  }

  function zeichne() {
    const formen = stufenFormen(satz).map(parse);
    const klein = kleinsterAusstoss(kette(satz, stufe), w);
    const mengen: [number, string][] = [[0, `Ohne Leerlauf (${klein})`], ...[10, 15, 20, 30, 60].map((n): [number, string] => [n, n === BAND ? '60 (volles Band)' : String(n)])];
    blatt.innerHTML = `<h2>Raten dieser Partie</h2>${ratenLeiste(w)}
      <h3>So hängt es zusammen</h3>
      <div class="filterzeile"><span>Zielform</span>${wahl('stufe', formen.map((f, i): [number, string] => [i + 1, `${warenBild(f, 26)}<span class="nur-ton">${warenName(f)}</span>Stufe ${i + 1}`]), stufe)}</div>
      <div class="filterzeile"><span>Stück je Minute</span>${wahl('ausstoss', mengen, ausstoss)}</div>
      <div class="rahmen">${bild(satz, stufe, ausstoss || klein, w)}</div>
      <p class="unter">Gerechnet bei Grundtempo ohne Forschung. Förder- und Maschinentempo verschieben die Verhältnisse. Halbe Formen, die niemand braucht, gehen in den Müllschlucker.</p>
      <div class="fussreihe"><button data-tat="zu" class="gross haupt">${knopfText}</button></div>`;
    passe();
  }

  blatt.addEventListener('change', (e) => {
    const i = e.target as HTMLInputElement;
    if (i.name === 'stufe') stufe = +i.value;
    else ausstoss = +i.value;
    const oben = blatt.scrollTop;
    zeichne();
    blatt.scrollTop = oben;
    blatt.querySelector<HTMLInputElement>(`input[name="${i.name}"]:checked`)?.focus({ preventScroll: true });
  });
  blatt.addEventListener('click', (e) => { if ((e.target as Element).closest('[data-tat="zu"]')) zu(); });
  addEventListener('resize', () => { if (!el.hidden) passe(); });

  return {
    zeige(neu: Satz, werte: Werte, knopf: string) {
      satz = neu;
      w = werte;
      knopfText = knopf;
      stufe = 2;
      ausstoss = 0;
      el.hidden = false;
      zeichne();
      blatt.scrollTop = 0;
      blatt.querySelector<HTMLElement>('[data-tat="zu"]')!.focus({ preventScroll: true });
    },
  };
}
