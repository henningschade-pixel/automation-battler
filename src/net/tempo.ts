// Tempo im Raum: langsamer darf jeder sofort, schneller (auch weiter nach der Pause) oder Pause nur mit
// Zustimmung aller anderen Menschen mit Fabrik. Ohne Netz, damit testbar; entschieden wird beim Gastgeber.
export interface Antrag { nr: number; v: number; von: string; offen: string[] } // offen: wer noch nicht zugestimmt hat
export type Ergebnis = 'gilt' | 'gefragt' | 'wartet' | 'abgelehnt' | 'zurueck' | 'belegt' | 'nichts';

export class TempoRegel {
  antrag: Antrag | null = null;
  private nr = 0;
  constructor(public tempo: number) {}

  /** ohne Rückfrage: Start der Partie, Halt für die Raten-Übersicht */
  setze(v: number) {
    this.tempo = v;
    this.antrag = null;
  }

  /** andere: die Menschen mit Fabrik außer dem, der wünscht */
  wunsch(v: number, von: string, andere: string[]): Ergebnis {
    const a = this.antrag;
    if (a?.v === v && a.offen.includes(von)) return this.antwort(a.nr, von, true); // derselbe Wunsch ist ein Ja
    if (v === this.tempo) return a?.von === von ? this.antwort(a.nr, von, false) : 'nichts';
    if (!(v > 0 && v < this.tempo)) {
      if (a && a.von !== von) return 'belegt';
      if (andere.length) {
        this.antrag = { nr: ++this.nr, v, von, offen: [...andere] };
        return 'gefragt';
      }
    }
    this.setze(v);
    return 'gilt';
  }

  /** nr: eine Antwort auf eine überholte Frage zählt nicht. Nein vom Fragenden selbst zieht den Wunsch zurück */
  antwort(nr: number, von: string, ja: boolean): Ergebnis {
    const a = this.antrag;
    if (!a || a.nr !== nr) return 'nichts';
    const eigen = a.von === von;
    if (!a.offen.includes(von) && !(eigen && !ja)) return 'nichts';
    if (!ja) {
      this.antrag = null;
      return eigen ? 'zurueck' : 'abgelehnt';
    }
    a.offen = a.offen.filter((k) => k !== von);
    if (a.offen.length) return 'wartet';
    this.setze(a.v);
    return 'gilt';
  }
}
