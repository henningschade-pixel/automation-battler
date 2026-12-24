# Entwicklungsplan: Neustart nach Shapez-2-Vorbild

Das Spiel bekommt einen neuen, einfacheren Kern: Auf einem quadratischen Raster baut man Formen wie in Shapez 2. Jede fertige Form geht entweder an die Front und macht dort Druck oder in den Vortex und bringt Forschungspunkte. Das neue Spiel entsteht neben dem alten und ersetzt es erst, wenn es besser ist.

## Ziel und Umfang

Zwei Seiten spielen auf einer gemeinsamen Karte, eine Partie dauert etwa 30 Minuten. Gewonnen hat, wer den gegnerischen Vortex mit Druck übernimmt. Es gibt keine Einheiten und keine Angriffe, Gebäude kosten nichts.

| Bereich | Kommt ins Spiel | Bleibt draußen |
|---|---|---|
| Raster | Quadrate, vier Richtungen | Sechsecke |
| Transport | Förderband, Verteiler, Filter, Brücke, Müllschlucker | Züge, Weltraumbänder, Aufzüge, mehrere Stockwerke |
| Verarbeitung | Extraktor, Zerschneider, Rotor, Stapler, Färber | Pins, Kristalle, Tauscher, Halbvernichter, Schaltkreise |
| Farben | Rot, Grün, Blau als Anstrich einer Form | Mischfarben, Farbkreislauf (Rot schlägt Grün usw.), Rohre und Flüssigkeiten |
| Front | Ein Gebäude: der Frontposten; dazu feste Türme auf der Karte (Henning, 24.12.2026) | baubare Türme, Belagerer, Front-Regler, farbabhängiger Druck |
| Forschung | Eine Währung: Forschungspunkte | Bezahlen mit bestimmten Steinen, Transport-Limit |

**Regel für Sonnet:** Was in der rechten Spalte steht, wird nicht gebaut und auch nicht vorbereitet.

## Spielregeln

### Formen

Eine Form hat ein bis drei Ebenen, jede Ebene vier Viertel. Jedes Viertel ist leer oder trägt einen Typ und eine Farbe. Die Schreibweise folgt dem [Shapez-2-Wiki](https://shapez2.wiki.gg/wiki/Shapes#Shape_Gravity_Rules): Ebenen von unten nach oben, durch `:` getrennt, die Viertel im Uhrzeigersinn ab oben rechts.

- Typen: `C` Kreis, `R` Quadrat, `S` Stern
- Farben: `u` ungefärbt, `r` Rot, `g` Grün, `b` Blau
- Leeres Viertel: `--`

`CuCuRuRu` ist also rechts ein halber Kreis und links ein halbes Quadrat. Shapez 2 erlaubt vier Ebenen, hier reichen drei.

### Die fünf Stufen

Jede Stufe enthält die vorige vollständig. Eine alte Fertigungslinie wird deshalb verlängert und nicht abgerissen.

**Seit dem 23.12.2026 (Henning) lost jede Partie Formen, Farben und Bauschritte neu aus** (`src/sim/satz.ts`), für beide Seiten dieselben. Stufe 1 ist zerschneiden oder vierteln, Stufe 2 stapelt ein Stück einer Basisform, Stufe 3 und 4 färben oder stapeln ein gefärbtes Stück, Stufe 5 nimmt die Form aus der Kartenmitte mit der dritten Farbe. Die Tabelle unten ist der feste Satz für Tests und Etappe-0-Werte; Druckfaktor und Punkte gelten je Stufe für jeden Satz.

| Stufe | Form | Neuer Schritt | Rohstoff je Stück | Druckfaktor | Forschungspunkte |
|---|---|---|---|---|---|
| 1 | `CuCu----` | Kreis zerschneiden | 0,5 | 1 | 1 |
| 2 | `CuCuRuRu` | halbes Quadrat dazustapeln | 1 | 2 | 5 |
| 3 | `CrCrRrRr` | rot färben | 2 | 3 | 10 |
| 4 | `CrCrRrRr:--CbCb--` | halben blauen Kreis drehen und als zweite Ebene stapeln | 3 | 4 | 22 |
| 5 | `CrCrRrRr:--CbCb--:SgSgSgSg` | ganzen grünen Stern als dritte Ebene stapeln | 5 | 5 | 45 |

- Front und Vortex nehmen nur diese fünf Formen an, und nur bis zur erforschten Stufe. Alles andere bleibt auf dem Band stehen und bekommt ein sichtbares Warnzeichen.
- Die Drehung der ganzen Form ist egal. Innerhalb der Form zählt sie: In Stufe 4 sitzt der blaue Halbkreis quer über der Naht.
- Der Druck steigt langsamer als der Aufwand. In einer früheren Version stieg er mit 1, 3, 6 und 16, und wer vorne lag, war nicht mehr einzuholen.
- Hohe Stufen lohnen sich an der Front trotzdem, weil die Zahl der Frontposten begrenzt ist.

### Gebäude

Alle Maschinen haben feste Ein- und Ausgänge und eine Blickrichtung. „Links“ und „rechts“ gelten in Blickrichtung. Zerschneider, Stapler und Färber sind zwei Felder breit und ein Feld tief.

| Gebäude | Felder | Eingang | Ausgang | Takt |
|---|---|---|---|---|
| Extraktor | 1×1 auf Vorkommen | keiner | vorne | 2 s (30/min) |
| Förderband | 1×1 | hinten und seitlich | vorne | 60 Stück/min |
| Verteiler | 1×1 | jede Seite | reihum auf wegführende Bänder | wie Band |
| Filter | hinten | vorne (gewählte Ware oder jede Zielform), rechts der Rest; gespiegelt links | wie Band |
| Brücke (im Code `untergrund`) | Anfang und Ende | hinten | vorne | wie Band; erst nach dem ersten Ausbau, dann 1, 2, 3, 4 Felder (Henning, 23.12.2026) |
| Müllschlucker | 1×1 | jede Seite | keiner | sofort |
| Zerschneider | 2×1 | hinten links | vorne links: Osthälfte, vorne rechts: Westhälfte | 4 s (15/min) |
| Rotor | 1×1 | hinten | vorne, um 90° im Uhrzeigersinn gedreht | 2 s (30/min) |
| Stapler | 2×1 | hinten links: unten, hinten rechts: oben | vorne links | 6 s (10/min) |
| Färber | 2×1 | hinten links: Form, hinten rechts: Farbe (2 je Form) | vorne links | 6 s (10/min) |
| Frontposten | 3×3 | jede Seite | keiner | verbraucht 1 Stück je 3 s |
| Vortex | 3×3 | 4, je Seite einer in der Mitte (Henning, 23.12.2026) | keiner | sofort |

**Skalieren (Henning, 23.12.2026):** Ein Band trägt 60 Stück je Minute, die Maschinen sind langsamer und verschieden schnell: unten 2:1 (1 Extraktor versorgt 2 Zerschneider, 2 Zerschneider 1 Rotor), oben 3:2 (2 Zerschneider auf 3 Stapler-Eingänge; Henning, 24.12.2026). Ein volles Band braucht 2 Extraktoren, 4 Zerschneider, 2 Rotoren, 6 Stapler oder 6 Färber nebeneinander: verteilen, parallel verarbeiten, wieder zusammenführen.

Das Verhalten der Maschinen folgt dem Vorbild:

- **[Zerschneider](https://shapez2.wiki.gg/wiki/Cutting)****:** Er trennt immer in Ost und West, egal wie das Gebäude steht. Ist ein Ausgang voll, steht die Maschine. Eine leere Hälfte erzeugt keine Ware.
- **[Rotor](https://shapez2.wiki.gg/wiki/Rotator)****:** Es gibt nur eine Variante. Für 180° setzt man zwei hintereinander.
- **[Stapler](https://shapez2.wiki.gg/wiki/Stacker)****:** Die obere Form fällt so weit wie möglich. Zwei passende Hälften werden so zu einer Ebene. Ebenen über der dritten verfallen.
- **[Färber](https://shapez2.wiki.gg/wiki/Painter)****:** Er färbt nur die oberste Ebene.
- **Farbe** kommt als Ware vom Farbvorkommen über das Band, ein Stück je Färbung. Shapez 2 nutzt dafür Rohre; die sparen wir ein.

### Bedienung (Wunsch von Henning, nach Etappe 4)

- Zerschneider, Stapler und Färber lassen sich spiegeln (`M`): das zweite Feld liegt dann links.
- Beim Bandziehen setzt `C` einen Anker, Rücktaste oder rechte Taste nimmt ihn zurück. Die Vorschau zeigt Ecken schon rund.
- Mehrfachauswahl (`V` oder Umschalt+Ziehen): kopieren (`C`), löschen (`Entf`), die Kopie drehen und spiegeln.

### Front und Gebiet

Das Gebiet besteht aus Zonen zu 3×3 Feldern. Jede Zone hat einen Besitzwert von −1000 bis +1000 und wechselt ab 600 die Seite. Gebäude auf verlorenem Gebiet verschwinden.

- Ein Frontposten steht auf eigenem Gebiet und drückt, solange er Formen verbraucht. Druck = Grundstärke × Druckfaktor × Verbrauch: Die Forschung „Frontposten-Tempo“ lässt ihn schneller verbrauchen (20 bis 80 Formen je Minute) und damit stärker drücken. Band, Eingang und Verbrauch begrenzen sich gegenseitig (Henning, 23.12.2026).
- Der Druck fällt mit der Entfernung invers-quadratisch ab (halb nach 7 Feldern, ein Zehntel nach 21; Vortex halb nach 4) und baut sich nach dem Bau über 45 Sekunden auf. Die Anzeige zeigt drei Ringe (1/2, 1/4, 1/10).
- Pro Zone wird Druck gegen Druck gerechnet. Die Farbe einer Form spielt dabei keine Rolle.
- Jede Seite beginnt mit einem Frontposten und kann bis zu zehn freischalten.
- Fällt die Zone des Vortex, ist die Partie verloren. Nach 40 Minuten entscheidet sonst der Gebietsanteil.

Startwerte für die Front kommen aus dem heutigen Spiel: Grundstärke 16 (seit 23.12.2026, vorher 8), Reichweite 11, Vortex-Druck 5 (vorher 10) mit Reichweite 6, Verteidigung im eigenen Gebiet 75 %, Startgebiet mit Radius 24 (seit 23.12.2026, vorher 11). Druck wirkt überproportional (Druck hoch 1,5), damit Konzentration sich lohnt. Der Vortex deckt genau eine Zone ab.

### Türme auf der Karte (Henning, 24.12.2026)

- Türme stehen fest auf der Karte, je eine Zone groß, und sind am Anfang neutral. Auf ihnen kann man nicht bauen, ausgebaute Brücken führen darüber.
- Wem die Zone gehört, dem gehört der Turm. Er drückt selbst nicht und dehnt kein Gebiet aus.
- Er dämpft den Druck aller Gegner im Umkreis (auch in deren eigenen Zonen). Mehrere Türme zählen an derselben Stelle nicht doppelt.
- Ein neutraler Turm fällt wie jede Zone. Ein gehaltener wechselt erst, wenn der Gegner die Zone beansprucht **und** die meisten Nachbarzonen hält.
- Zwei Türme auf der Mittellinie (zu dritt und viert vier, zwischen den Nachbarn). Im Map-Designer setzbar (höchstens 8).
- Werte (von Claude gesetzt) in `TURM`: Umkreis 18 Felder, es bleiben 70 % des Drucks, 5 von 8 Nachbarzonen.

### Forschung im Vortex

Jede Form im Vortex zahlt ihre Punkte auf ein Konto. Der Spieler wählt, wofür er sie ausgibt. Jeder Pfad hat wie die Formen fünf Stufen, also Start und vier Käufe (Henning, 24.12.2026). Alle Kosten sind Startwerte für das spätere Balancing.

| Forschung | Wirkung | Kosten in Punkten |
|---|---|---|
| Stufe 2 | Stapler, Form 2 | 100 |
| Stufe 3 | Färber, Form 3 | 300 |
| Stufe 4 | Form 4 | 800 |
| Stufe 5 | Form 5 | 1.600 |
| Brückenlänge, 4 Schritte | 0 → 1, 2, 3, 4 Felder | 50, 100, 400, 1.200 |
| Postenlimit, 4 Schritte | höchstens 1 → 3, 5, 7, 10 Frontposten | 150, 690, 1.050, 4.000 |
| Bandtempo, 4 Schritte | 60 → 75 → 100 → 120 → 150 Stück/min | 200, 500, 1.000, 2.000 |
| Fördertempo, 4 Schritte | je +25 % für Extraktoren | 200, 500, 1.000, 2.000 |
| Maschinentempo, 4 Schritte | je +25 % für die übrigen Maschinen | 200, 500, 1.000, 2.000 |
| Frontposten-Tempo, 4 Schritte | 30, 43, 60, 80 Formen je Minute | 200, 500, 1.000, 2.000 |

Zu Beginn verfügbar sind Extraktor, Zerschneider, Rotor, Frontposten und alle Transportteile. Die Kosten der Stufen zielen darauf, dass Stufe 2 nach etwa 4 Minuten und Stufe 5 nach etwa 25 Minuten kommt.

### Karte

Die Karte hat 192×120 Felder (zu dritt und viert 180×180; Henning, 23.12.2026: mehr Platz für große Fabriken) und ist drehsymmetrisch, damit beide Seiten gleich starten.

| Vorkommen | Lage | Extraktoren | Reicht für |
|---|---|---|---|
| Kreis, Quadrat | im Hinterland hinter dem Vortex, gut zu verteidigen (Henning, 23.12.2026) | gut 30 (8 Bänder) | Stufe 1 und 2 |
| Rot | eigene Hälfte, weiter vorn an der Front | 13 (3 Bänder) | Stufe 3 |
| Blau | nahe der Mittellinie, umkämpft | 10 (2 Bänder) | Stufe 4 |
| Stern, Grün | Kartenmitte, umkämpft | 4 (1 Band) | Stufe 5 |

**Höhere Stufe, weniger Ausgänge (Henning, 23.12.2026):** Es gibt keine feste Obergrenze. Die Rohstoffe sind so bemessen, dass sich auf Stufe 5 nur ein Ausgang rechnet: Jedes Stück braucht eine Farbe aus der Kartenmitte, und dort passen nur vier Extraktoren hin.

**Löcher (Henning, 23.12.2026):** unbebaubare Flächen, mindestens zwei Felder breit, nur mit ausgebauter Brücke zu überqueren. Um die Riegel geht es außen herum. Zwei Inseln je Spieler sind ganz von Gräben umschlossen und tragen ein zweites Vorkommen der beiden ersten Farben: die nahe Farbe hinter 2 Feldern (zwei Ausbauten), die zweite hinter 3 Feldern (drei Ausbauten). Lage in `KARTE.loecher` und `KARTE4.loecher`.

**Eigene Karten (Henning, 23.12.2026):** Der Map-Designer (`editor.html`) zeichnet Größe, Vorkommen, Löcher und Vortexe mit wählbarer Symmetrie. Format und Prüfung in `src/sim/landkarte.ts`; gespeichert im Browser oder als Datei, im Menü wählbar, online gilt die Karte des Gastgebers. Spielbar ist eine Karte nur mit allen drei Formen und Farben und der Kreis-Stelle in allen Startgebieten.

**Neue Standardkarten (Henning, 24.12.2026):** hauptsächlich eins gegen eins, einige für zwei gegen zwei mit eigenen Fabriken; im Map-Designer abrufbar und beim Start wählbar. Sie liegen in `src/sim/vorlagen.ts` im Format des Map-Designers: „Kurzes Duell“, „Der Graben“, „Drei Bahnen“, „Die Festung“ sowie „Flanken“ und „Mittelinsel“ (2 gegen 2). Aufbau überall gleich: Grundformen im Hinterland, Rot und Blau weiter draußen, Stern und Grün klein und weit vorn (Spätspiel), dazu Gräben für die Brücken-Ausbauten und je Spieler ein schwächender Turm zwischen den Seiten.

**Siegbedingung (Henning, 23.12.2026):** je Partie wählbar: totale Zerstörung (nur der Vortex), Zeit (Standard 40 Minuten) oder Gebietsanteil in Prozent. Ein gefallener Vortex beendet immer. Online gilt die Wahl des Gastgebers.

## Mehrspieler (Henning, 23.12.2026)

- Bis zu vier Spieler über eine Lobby; freie Plätze kann eine KI übernehmen.
- Drei Spielweisen: jeder gegen jeden, zwei Teams mit eigenen Fabriken, zwei Teams mit je einer gemeinsamen Fabrik.
- Gebiet gehört Teams: Verbündete drücken gemeinsam und bauen beieinander. Forschung und Frontposten-Limit gelten je Fabrik.
- Fällt ein Vortex, scheidet diese Fabrik aus: Gebäude weg, ohne Mitspieler im Team auch das Gebiet. Gewonnen hat das letzte Team, sonst nach Zeit oder Gebietsziel das mit den meisten Zonen.
- Ab drei Fabriken gilt die Vier-Ecken-Karte (`KARTE4`, je 90° gedreht). Karten mit zwei Vortexen gelten für zwei Fabriken. Karten mit vier Vortexen gelten für zwei Teams zu zweit mit eigenen Fabriken; die Verbündeten sitzen auf derselben Seite. Der Gastgeber wählt die Karte in der Lobby.
- An einer gemeinsamen Fabrik kann man Rechtecke für den Partner sperren (Werkzeug „Sperren“, Taste `L`): dort baut, dreht und reißt nur, wer gesperrt hat.

Die Annahmen zu Spielerzahl, Ausscheiden und Sieg hat Claude gesetzt und Henning genannt.

## Technik

Der Spielkern wird neu geschrieben, das Gerüst drumherum übernommen. Sechseck-Geometrie, Steine und Farbkreislauf stecken heute in fast jeder Datei von Simulation, KI und Anzeige. Ein Rückbau wäre mehr Arbeit als ein sauberer Kern.

Grundlage ist das Repo [automation-battler](https://github.com/henningschade-pixel/automation-battler), Stand 0.34, Commit `6c3d85a`. TypeScript, Vite und PixiJS 8 bleiben.

### Was übernommen wird

| Datei heute | Umgang | Hinweis |
|---|---|---|
| `src/net/peer.ts`, `src/net/mp.ts` | übernehmen | Raumcode, Gleichlauf und Wiederaufnahme hängen nicht am Raster |
| `src/worker.ts` | übernehmen, `snapshot()` und `init()` anpassen | Modi solo, host, guest bleiben |
| `src/sim/rng.ts` | unverändert kopieren |  |
| `src/sim/sim.ts` | als Vorlage für einzelne Funktionen | `falloff`, `boost`, `isqrt`, `updateTerritory` ohne Farben, `dig`, `underPath`, `hash` |
| `src/sim/ai.ts` | nur die Wegsuche `route` als Vorlage | Bauplanung wird neu |
| `src/main.ts` | Bandziehen, Kamera, Infokarte, Online-Dialog als Vorlage | 1.701 Zeilen, wird auf mehrere Dateien verteilt |
| `src/stats.ts` | anpassen | zählt künftig je Stufe statt je Stein |
| `src/hex.ts`, `src/glyphs.ts` | entfallen |  |
| `.github/workflows/pages.yml` | bleibt, Tests kommen dazu | jeder Push auf `main` geht sofort live |

Die letzte Version mit quadratischem Raster ist 0.21 (Commit `ee9597f`). Dort stehen `DX`/`DY` und Zonen zu 3×3 Feldern schon fertig, zum Nachschlagen mit `git show ee9597f:src/sim/sim.ts`.

### Neuer Aufbau

Das neue Spiel liegt bis zum Umstieg im Ordner `neu/` und ist unter `/automation-battler/neu/` spielbar. Das alte bleibt solange unter der gewohnten Adresse. In `vite.config.ts` reicht dafür `build.rollupOptions.input: ['index.html', 'neu/index.html']`. Die Versionsprüfung muss dort `../version.json` laden.

| Datei | Inhalt |
|---|---|
| `src/config.ts` | alle Spielwerte und die fünf Stufen, sonst nirgends Zahlen |
| `src/sim/formen.ts` | Rechnen mit Formen, ohne Bezug zum Spielfeld |
| `src/sim/raster.ts` | Richtungen, Gebäudefelder, Ein- und Ausgänge |
| `src/sim/sim.ts` | Zustand, Befehle, Tick-Ablauf, Prüfsumme |
| `src/sim/transport.ts` | Bänder, Verteiler, Untergrund |
| `src/sim/maschinen.ts` | Extraktor, Zerschneider, Rotor, Stapler, Färber |
| `src/sim/gebiet.ts` | Druck, Zonen, Sieg |
| `src/sim/ki.ts` | KI, gibt nur Befehle aus |
| `src/ansicht/` | Zeichnen, Eingabe, Bauleiste, Infokarte, Forschung |
| `test/` | Tests mit Vitest, Balancing-Skripte |

### Feste technische Regeln

1. **Gleichlauf:** Zwei Rechner müssen mit gleichem Startwert und gleichen Befehlen denselben Zustand haben. In der Simulation sind `Math.random`, `Date`, `Math.sin`, `Math.exp` und `Math.hypot` verboten.
2. **Befehle:** Mensch, KI und Netzgegner ändern das Spiel nur über Befehle: `place`, `dig`, `remove`, `research`, `leeren`.
3. **Takt:** 20 Ticks pro Sekunde im Web Worker. Die Anzeige rechnet nichts, was das Spiel beeinflusst.
4. **Richtungen:** 0 Ost, 1 Süd, 2 West, 3 Nord. Rechts von `d` ist `(d + 1) % 4`. Bei zwei Feldern breiten Maschinen ist der Anker das linke Feld in Blickrichtung.
5. **Übergabe:** Alle Gebäude nehmen Ware über eine gemeinsame Funktion an, die Feld, Seite und Ware prüft. Maschinen dürfen direkt aneinander stehen.
6. **Bandtakt:** Ein volles Band liefert genau ein Stück alle 20, 16, 12, 10 oder 8 Ticks, unabhängig davon, in welcher Reihenfolge es gebaut wurde. Heute kostet jede Übergabe einen zusätzlichen Tick: Gemessen sind es 66,6 statt rechnerisch 70,6 Stück pro Minute.

### Rechnen mit Formen

Eine Form ist eine einzige Zahl. Dadurch braucht es keine Tabelle, die zwischen Worker, Anzeige und Mitspieler abgeglichen werden muss. Der folgende Code ist geprüft und kann so nach `formen.ts` übernommen werden.

```ts
// Ware: 0 = nichts, 1..3 = Farbe r, g, b, ab 4 = Form.
// Form: Ebene 0 + Ebene 1 * 2^16 + Ebene 2 * 2^32. Ebene: vier Viertel zu je 4 Bit.
// Viertel: Typ << 2 | Farbe (Typ 1 C, 2 R, 3 S; Farbe 0 u, 1 r, 2 g, 3 b).
const TYPES = '-CRS', COLORS = 'urgb', MAX_LAYERS = 3;
const quarter = (layer: number, i: number) => (layer >> (4 * i)) & 15;

export function toLayers(n: number): number[] {
  const out: number[] = [];
  for (; n > 0; n = Math.floor(n / 65536)) out.push(n % 65536);
  return out;
}
export const fromLayers = (ls: number[]) => ls.reduceRight((a, l) => a * 65536 + l, 0);

export const parse = (s: string) =>
  fromLayers(s.split(':').map((part) => {
    let l = 0;
    for (let i = 0; i < 4; i++) {
      const t = TYPES.indexOf(part[2 * i]);
      if (t > 0) l |= ((t << 2) | COLORS.indexOf(part[2 * i + 1])) << (4 * i);
    }
    return l;
  }));
export const code = (n: number) =>
  toLayers(n).map((l) => [0, 1, 2, 3].map((i) => {
    const v = quarter(l, i);
    return v ? TYPES[v >> 2] + COLORS[v & 3] : '--';
  }).join('')).join(':');

/** Schwerkraft: waagrecht verbundene Viertel fallen gemeinsam, von unten nach oben. */
function settle(layers: number[]): number[] {
  const out: number[] = [];
  for (const l of layers) {
    const seen = new Set<number>();
    for (let i = 0; i < 4; i++) {
      if (!quarter(l, i) || seen.has(i)) continue;
      const group = [i];
      seen.add(i);
      for (let k = 0; k < group.length; k++)
        for (const j of [(group[k] + 1) % 4, (group[k] + 3) % 4])
          if (quarter(l, j) && !seen.has(j)) { seen.add(j); group.push(j); }
      let h = out.length;
      while (h > 0 && group.every((j) => !quarter(out[h - 1], j))) h--;
      let bits = 0;
      for (const j of group) bits |= quarter(l, j) << (4 * j);
      out[h] = (out[h] ?? 0) | bits;
    }
  }
  return out;
}

export const rotate = (n: number) => fromLayers(toLayers(n).map((l) => ((l << 4) | (l >> 12)) & 0xffff));
/** [Osthälfte, Westhälfte]; 0 = leer */
export const cut = (n: number) => [0x00ff, 0xff00].map((m) => fromLayers(settle(toLayers(n).map((l) => l & m))));
export const stack = (bottom: number, top: number) =>
  fromLayers(settle([...toLayers(bottom), ...toLayers(top)]).slice(0, MAX_LAYERS));
export function paint(n: number, color: number) {
  const ls = toLayers(n), l = ls[ls.length - 1];
  let bits = 0;
  for (let i = 0; i < 4; i++) if (quarter(l, i)) bits |= ((quarter(l, i) & 12) | color) << (4 * i);
  ls[ls.length - 1] = bits;
  return fromLayers(ls);
}
/** Kleinster Wert aller vier Drehungen: zum Vergleich an Front und Vortex */
export function canon(n: number) {
  let best = n;
  for (let i = 0; i < 3; i++) { n = rotate(n); if (n < best) best = n; }
  return best;
}
```

Drei Fallen dabei:

- Formen mit drei Ebenen sind größer als 32 Bit. Bit-Operatoren nur auf einzelne Ebenen anwenden, nie auf die ganze Zahl. Kein `Int32Array` für Waren.
- Die Prüfsumme muss beide Hälften einrechnen, also `n | 0` und `Math.floor(n / 2 ** 32)`. Sonst bleibt eine falsche dritte Ebene unbemerkt.
- Lager und Statistik dürfen nicht mehr mit der Ware als Listenindex arbeiten, wie es `inv` und `use` heute tun.

Diese Ergebnisse sind mit dem Code nachgerechnet und gehören als Tests ins Repo:

| Aufruf | Ergebnis |
|---|---|
| `cut(CuCuCuCu)` | `CuCu----` und `----CuCu` |
| `cut(CuCu----)` | `CuCu----` und leer |
| `cut(----CuCu:RuRuRuRu)` | `RuRu----` und `----CuCu:----RuRu` |
| `rotate(CuCu----)` | `--CuCu--` |
| `stack(CuCu----, ----RuRu)` | `CuCuRuRu` |
| `stack(CuCu----, RuRu----)` | `CuCu----:RuRu----` |
| `stack(Cu------, Ru--Ru--)` | `Cu--Ru--:Ru------` |
| `stack(Cu------, RuRu----)` | `Cu------:RuRu----` |
| `paint(CrCrRrRr:--CbCb--, g)` | `CrCrRrRr:--CgCg--` |
| `stack(CrCrRrRr:--CbCb--:SgSgSgSg, CuCuCuCu)` | unverändert, vierte Ebene verfällt |
| `canon(CuCuRuRu) === canon(RuRuCuCu)` | wahr |
| `canon(CrCrRrRr:--CbCb--) === canon(CrCrRrRr:Cb----Cb)` | falsch |

## Etappen

Acht Etappen, jede ein eigener Pull Request. Eine Etappe beginnt erst, wenn die vorige gemergt ist. Ab Etappe 3 kann Henning jeden Stand im Browser ausprobieren.

### Etappe 0: Vorbereitung

- Stand 0.34 als Git-Tag `v0.34-hex` sichern.
- Ordner `neu/` mit leerer Seite und zweitem Einstieg in Vite anlegen.
- Vitest einrichten, `npm test` und `npm run typecheck` anlegen. Heute ist `npm test` nur ein Platzhalter.
- Tests und Typprüfung für jeden Pull Request in GitHub Actions laufen lassen, vor dem Deploy ebenso.
- Diesen Plan als `docs/PLAN.md` ablegen und eine `CLAUDE.md` mit den festen technischen Regeln schreiben.

**Fertig, wenn:** das alte Spiel unverändert läuft, `/neu/` eine leere Seite zeigt und die Prüfungen im Pull Request grün sind.

### Etappe 1: Formen

- `formen.ts` mit dem Code oben, dazu die Tests aus der Tabelle.
- Die fünf Stufen in `config.ts` und eine Funktion `stufeVon(form)`, die 0 bis 5 liefert.
- Eine Zeichenfunktion, die jede Form lesbar darstellt: obere Ebenen kleiner, Farben mit klarem Kontrast.

**Fertig, wenn:** alle Tests grün sind und `/neu/` die fünf Stufen, die drei Grundformen und die drei Farben als Bild zeigt, auch bei 16 Pixel Größe unterscheidbar.

### Etappe 2: Fabrik ohne Oberfläche

- Karte mit Vorkommen, Gebäude setzen und abreißen, alle Transportteile und Maschinen.
- Der Vortex nimmt Formen an und zählt Punkte. Gebiet und Gegner fehlen noch, gebaut werden darf überall.
- Prüfsumme und Gleichlauf-Test.

**Fertig, wenn:**

- ein volles Band auf jeder Tempostufe die Sollmenge liefert (±1 %), vorwärts wie rückwärts gebaut;
- jede Maschine in allen vier Richtungen richtig arbeitet und bei vollem Ausgang stehen bleibt, ohne Ware zu verlieren;
- ein Test eine vollständige Fabrik für Stufe 5 aufbaut und der Vortex sie annimmt;
- zwei Läufe über 10 Minuten dieselbe Prüfsumme haben.

### Etappe 3: Spielbare Werkstatt

- Karte, Kamera, Gebäude und Waren zeichnen. Bauleiste, Drehen mit `R`, Bänder ziehen, Abreißen, Untergrund-Ansicht.
- Ein- und Ausgänge sind an jeder Maschine und in der Bauvorschau sichtbar.
- Die Infokarte zeigt, was eine Maschine gerade verarbeitet, ihre Auslastung und warum sie steht.
- Eine feste Leiste zeigt die fünf Zielformen und den Punktestand.

**Fertig, wenn:** Stufe 1 bis 5 von Hand baubar sind, 2.000 Bänder flüssig laufen (mindestens 50 Bilder pro Sekunde auf Hennings Rechner) und Henning das Bauen für gut befunden hat.

### Etappe 4: Front und Forschung

- Zonen, Besitz, Frontposten, Druck, Gebietsverlust, Sieg und Zeitlimit.
- Forschungsauswahl im Vortex mit allen Zeilen der Kostentabelle. Gebaut wird nur noch auf eigenem Gebiet.
- Warnzeichen für Formen, die nicht angenommen werden.
- Als Gegner dient ein Übungsgegner: feste Frontposten, die nach Zeitplan stärker werden.

**Fertig, wenn:** gleicher Druck auf beiden Seiten die Front ruhen lässt, mehr Druck sie messbar verschiebt, eine Partie gewonnen und verloren werden kann und jede Forschung nachweislich wirkt.

### Etappe 5: KI-Gegner

- Die KI baut mit fertigen Bauplänen: ein geprüfter Grundriss je Stufe mit festen Ein- und Ausgängen. Jeder Bauplan nimmt die Form der vorigen Stufe auf.
- Sie sucht dafür Platz, dreht den Plan passend und verbindet ihn mit der Wegsuche.
- Sie entscheidet laufend, ob eine Linie an die Front oder in den Vortex liefert.
- Geht ein Teil einer Linie verloren, repariert sie ihn oder reißt den Rest ab.
- Profile: Normal, Aggressiv, Ökonom. KI gegen KI zum Zuschauen.

**Fertig, wenn:** jeder Bauplan einzeln per Test die richtige Form liefert, die KI in 20 Testpartien immer Stufe 3 und in mindestens 15 davon Stufe 5 erreicht und nie länger als 3 Minuten untätig ist, solange Bauplatz da ist.

### Etappe 6: Online-Partie und Umstieg

- Raumcode, Gleichlauf und Fortsetzen aus dem alten Spiel anschließen.
- Auswertung nach der Partie anpassen.
- Nach Hennings Zusage: `neu/` wird zum Hauptspiel, der alte Code wird gelöscht. Er bleibt über den Tag erreichbar.

**Fertig, wenn:** zwei Browser 15 Minuten ohne Abweichung spielen, eine unterbrochene Partie weitergeht und die gewohnte Adresse das neue Spiel zeigt.

**Umstieg erledigt (23.12.2026, Henning):** das neue Spiel liegt im Stamm des Repos, das alte ist gelöscht (letzter Stand mit beiden: Commit `221f43a`). Angaben in diesem Plan zum Ordner `neu/` und zum alten Spiel sind Geschichte.

### Etappe 7: Balancing

In den gespeicherten Testreihen zu 0.32 bis 0.34 wurde keine der 99 KI-Partien in 45 Minuten entschieden. Das ist das wichtigste Problem, das der Neustart lösen muss.

- Vorgabe von Henning (22.12.2026): Die Wirkung der Frontposten darf unbegrenzt weit reichen, soll aber invers-quadratisch mit der Entfernung abnehmen. Umgesetzt am 23.12.2026 (`FRONTPOSTEN.halbwert`, `abfall`).
- Testreihen mit mindestens 40 Partien, Ergebnisse als Datei ablegen.
- Nur Werte in `config.ts` ändern, je Testreihe höchstens zwei. Ausnahme ist die Abfallfunktion oben.

**Fertig, wenn:**

- mindestens 80 % der Partien zwischen 20 und 40 Minuten durch Übernahme des Vortex enden;
- keine Seite mehr als 55 % gewinnt, gemessen an mindestens 200 Partien mit gleichen Profilen;
- wer nach 10 Minuten vorne liegt, höchstens 75 % der Partien gewinnt;
- Stufe 5 in den meisten Partien erreicht wird, aber nicht vor Minute 18.

## Übergabe an Sonnet

Pro Etappe eine neue Unterhaltung mit diesem Auftrag, nur die Nummer ändert sich:

```
Lies den Entwicklungsplan "Neustart nach Shapez-2-Vorbild" (docs/PLAN.md im Repo
automation-battler, vor Etappe 0 das verlinkte Dokument) vollständig.
Setze Etappe 0 um und nur diese.

- Halte die festen technischen Regeln ein. Baue nichts aus der Spalte "Bleibt draußen".
- Schreibe zuerst die Tests zu "Fertig, wenn", dann den Code.
- Alle Spielwerte stehen in src/config.ts.
- Das alte Spiel bleibt bis Etappe 6 unverändert.
- Ist eine Spielregel unklar oder widersprüchlich, frage Henning, statt sie zu erfinden.
- Öffne am Ende einen Pull Request. Schreibe hinein, welche Punkte von
  "Fertig, wenn" du wie geprüft hast und welche offen sind. Merge nicht selbst.
```

Henning probiert nach den Etappen 3, 4 und 5 selbst. Gefällt das Bauen nach Etappe 3 nicht, wird dort nachgebessert, bevor Front und KI dazukommen.

## Annahmen, die Henning ändern kann

Der Plan ist ohne weitere Antworten umsetzbar. Diese Punkte sind Auslegungen und keine Vorgaben von Henning:

| Punkt | Im Plan | Alternative | Spätestens klären vor |
|---|---|---|---|
| „Splitter“ | beides: Zerschneider für Formen und Verteiler für Bänder | nur eines davon | Etappe 2 |
| Farbe | kommt als Ware über das Band | Rohre wie in Shapez 2 | Etappe 2 |
| Zielformen | je Partie neu ausgelost, auch die Bauschritte; Kreis und Quadrat bleiben Grundformen, Stern und Grün kommen erst später (Henning, 23.12.2026) | fünf feste Formen | erledigt |
| Filter | ja (Henning, 23.12.2026: gegen Stau durch falsche Formen) | kein Filter | erledigt |
| Brücke statt Untergrund | Brücke, Länge im Vortex ausbaubar (Henning, 23.12.2026) | Tunnel wie in 0.30 | erledigt |
| Limits | nur Frontposten, 1 bis 10 | auch Transport begrenzen | Etappe 4 |
| Zeitlimit | nach 40 Minuten zählt der Gebietsanteil | ohne Zeitlimit | Etappe 4 |
