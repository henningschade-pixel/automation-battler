// Rückgängig (Strg+Z): zu jedem Bau- oder Abrissbefehl wird gemerkt, was ihn aufhebt. Ein Schritt ist eine
// Geste (einmal drücken bis loslassen, einmal Entf). Zurückgenommen wird nur über die normalen Befehle.
import type { BauBild } from '../protokoll';
import { felder, W } from '../sim/raster';
import type { Befehl } from '../sim/sim';

export type Bauen = Extract<Befehl, { t: 'place' | 'dig' | 'remove' }>;
export type Bei = (x: number, y: number) => BauBild | undefined;
/** weg: das Gesetzte wieder abreißen (nur, wenn dort noch dieselbe Art steht); sonst ein Befehl, der den alten Stand herstellt */
type Gegen = { weg: { p: number; art: BauBild['art']; x: number; y: number } } | { befehl: Bauen };

const setzen = (b: BauBild): Bauen =>
  ({ t: 'place', p: b.p, art: b.art, x: b.x, y: b.y, dir: b.dir, spiegel: b.spiegel, ...(b.art === 'filter' ? { filter: b.filter } : {}) });

export class Verlauf {
  private schritte: Gegen[][] = [];
  private offen: Gegen[] | null = null;
  private gerissen = new Set<number>(); // im laufenden Schritt: jedes Gebäude nur einmal

  constructor(private tiefe = 100) {}

  /** ab hier beginnt ein neuer Schritt */
  beginne() {
    this.offen = null;
    this.gerissen.clear();
  }

  leere() {
    this.schritte = [];
    this.beginne();
  }

  /** vor dem Absenden aufrufen: bei und bauten zeigen den Stand, auf den der Befehl trifft */
  merke(c: Bauen, bei: Bei, bauten: ReadonlyMap<number, BauBild>) {
    const gegen: Gegen[] = [];
    if (c.t === 'remove') {
      const b = bei(c.x, c.y);
      if (!b || b.p !== c.p || b.art === 'vortex' || this.gerissen.has(b.id)) return;
      this.gerissen.add(b.id);
      if (b.art !== 'untergrund') gegen.push({ befehl: setzen(b) });
      else {
        const o = bauten.get(b.partner);
        if (!o) return;
        this.gerissen.add(o.id);
        const [ein, aus] = b.einstieg ? [b, o] : [o, b];
        gegen.push({ befehl: { t: 'dig', p: b.p, x0: ein.x, y0: ein.y, x1: aus.x, y1: aus.y, dir: aus.dir, einDir: ein.dir } });
      }
    } else if (c.t === 'dig') {
      // die Schächte ersetzen eigene Bänder: die kommen beim Zurücknehmen wieder
      for (const b of [bei(c.x0, c.y0), bei(c.x1, c.y1)]) if (b?.p === c.p && b.art === 'band') gegen.push({ befehl: setzen(b) });
      gegen.push({ weg: { p: c.p, art: 'untergrund', x: c.x0, y: c.y0 } });
    }
    else {
      const alt = bei(c.x, c.y), eigen = alt?.p === c.p ? alt : undefined;
      if (c.art === 'band' && eigen?.art === 'band') { // nur umgedreht
        if (eigen.dir !== c.dir) gegen.push({ befehl: setzen(eigen) });
      } else if (c.art === 'filter' && eigen?.art === 'filter') gegen.push({ befehl: setzen(eigen) });
      else if (c.art === 'band') { if (!alt) gegen.push({ weg: { p: c.p, art: c.art, x: c.x, y: c.y } }); }
      else {
        // Bänder darunter werden ersetzt; steht etwas anderes im Weg, lehnt die Simulation ab
        const drunter = (felder(c.art, c.x, c.y, c.dir, c.spiegel) ?? []).map((f) => bei(f % W, Math.floor(f / W))).filter((b) => !!b);
        if (drunter.every((b) => b!.p === c.p && b!.art === 'band')) {
          for (const b of drunter) gegen.push({ befehl: setzen(b!) });
          gegen.push({ weg: { p: c.p, art: c.art, x: c.x, y: c.y } });
        }
      }
    }
    if (!gegen.length) return;
    if (!this.offen) {
      this.schritte.push((this.offen = []));
      if (this.schritte.length > this.tiefe) this.schritte.shift();
    }
    this.offen.push(...gegen);
  }

  /** die Befehle, die den letzten Schritt aufheben, in der Reihenfolge zum Absenden */
  zurueck(bei: Bei): Bauen[] {
    const schritt = this.schritte.pop() ?? [];
    this.beginne();
    return schritt.reverse().flatMap((g): Bauen[] => {
      if ('befehl' in g) return [g.befehl];
      const { p, art, x, y } = g.weg, b = bei(x, y);
      // noch nicht in der Anzeige (online kommt sie verzögert): der Abriss reiht sich hinter dem Bau ein
      return !b || (b.p === p && b.art === art) ? [{ t: 'remove', p, x, y }] : [];
    });
  }
}
