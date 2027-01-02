// Die ersten Schritte als Hinweiszeile: vom Extraktor bis zum belieferten Frontposten. Zeichnet nichts und rechnet nichts.
import { FORSCHUNG } from '../config';

export interface Anfang {
  extraktor: boolean; // gebaut
  band: boolean;
  geliefert: boolean; // schon eine Zielform im Vortex
  postenForschung: number;
  punkte: number;
  posten: number;
  beliefert: boolean; // ein eigener Frontposten hat schon Nachschub bekommen
  stufe: number;
}

/** der nächste Schritt, null wenn die Einführung durch ist */
export function naechsterSchritt(a: Anfang): string | null {
  if (!a.extraktor) return 'Erster Schritt: Extraktor wählen (Taste 1) und auf ein Vorkommen setzen.';
  if (!a.band) return 'Führe ein Band (Taste 2) vom Extraktor zu einem grünen Eingang des Vortex. Wie jede Stufe entsteht, zeigt ein Klick auf die Zielform oben links.';
  if (!a.postenForschung && !a.posten) {
    const preis = FORSCHUNG.posten[0];
    if (a.punkte >= preis) return `Öffne die Forschung (Taste T) und kaufe den ersten Frontposten (${preis} Punkte).`;
    return a.geliefert ? `Jede gelieferte Form gibt Forschungspunkte. Ab ${preis} Punkten kaufst du den ersten Frontposten.`
      : 'Noch kommt nichts an: das Band muss in Laufrichtung an einem grünen Eingang des Vortex enden.';
  }
  if (!a.posten) return 'Setze den Frontposten (Taste 0) auf dein Gebiet, möglichst in Richtung Gegner.';
  if (!a.beliefert) return 'Führe ein Band mit Zielformen in einen grünen Eingang des Frontpostens. Sein Druck schiebt die Front vor und vergrößert dein Gebiet.';
  if (a.stufe === 1) return 'Nächstes Ziel: die nächste Stufe in der Forschung (T). Höhere Formen bringen mehr Punkte und setzen sich gegen niedrigere durch.';
  return null;
}
