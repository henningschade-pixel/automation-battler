// Raten-Übersicht vor Spielbeginn: die Raten der Partie. Wie die Maschinen zusammenpassen, finden die Spieler selbst heraus
// (Henning). Zeichnet nur; wann sie erscheint und was Schließen bewirkt, bestimmt der Aufrufer.
import { jeMinute } from '../sim/bauplan';
import type { Art } from '../sim/raster';
import { STANDARD, Werte } from '../sim/werte';
import { bauBild } from './grafik';
import { NAMEN } from './texte';

const ARTEN = ['extraktor', 'zerschneider', 'rotor', 'stapler', 'faerber', 'mischer'] as const;
const BAND = 60; // Grundtempo des Bandes je Minute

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

export function baueUebersicht(el: HTMLElement, zu: () => void) {
  const blatt = el.querySelector<HTMLElement>('.blatt')!;
  blatt.addEventListener('click', (e) => { if ((e.target as Element).closest('[data-tat="zu"]')) zu(); });

  return {
    zeige(w: Werte, knopf: string) {
      el.hidden = false;
      blatt.innerHTML = `<h2>Raten dieser Partie</h2>${ratenLeiste(w)}
        <p class="unter">Bei Grundtempo, ohne Forschung.</p>
        <div class="fussreihe"><button data-tat="zu" class="gross haupt">${knopf}</button></div>`;
      blatt.scrollTop = 0;
      blatt.querySelector<HTMLElement>('[data-tat="zu"]')!.focus({ preventScroll: true });
    },
  };
}
