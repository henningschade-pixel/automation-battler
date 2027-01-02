# Entwicklungsplan: Neustart nach Shapez-2-Vorbild

Das Spiel bekommt einen neuen, einfacheren Kern: Auf einem quadratischen Raster baut man Formen wie in Shapez 2. Jede fertige Form geht entweder an die Front und macht dort Druck oder in den Vortex und bringt Forschungspunkte. Das neue Spiel entsteht neben dem alten und ersetzt es erst, wenn es besser ist.

## Ziel und Umfang

Zwei Seiten spielen auf einer gemeinsamen Karte, eine Partie dauert etwa 30 Minuten. Gewonnen hat, wer den gegnerischen Vortex mit Druck übernimmt. Es gibt keine Einheiten und keine Angriffe, Gebäude kosten nichts.

| Bereich | Kommt ins Spiel | Bleibt draußen |
|---|---|---|
| Raster | Quadrate, vier Richtungen | Sechsecke |
| Transport | Förderband, Verteiler, Filter, Brücke, Müllschlucker | Züge, Weltraumbänder, Aufzüge, mehrere Stockwerke |
| Verarbeitung | Extraktor, Zerschneider, Rotor, Stapler, Färber, Mischer | Pins, Kristalle, Tauscher, Halbvernichter, Schaltkreise |
| Farben | Grundfarben Rot, Blau, Gelb, subtraktiv gemischt zu Lila, Orange, Grün (Henning, 25.12.2026) | Farbkreislauf (Rot schlägt Grün usw.), Rohre und Flüssigkeiten |
| Front | Ein Gebäude: der Frontposten; dazu feste Türme auf der Karte (Henning, 24.12.2026) | baubare Türme, Belagerer, Front-Regler, farbabhängiger Druck |
| Forschung | Eine Währung: Forschungspunkte | Bezahlen mit bestimmten Steinen, Transport-Limit |

**Regel für Sonnet:** Was in der rechten Spalte steht, wird nicht gebaut und auch nicht vorbereitet.

## Spielregeln

### Formen

Eine Form hat ein bis drei Ebenen, jede Ebene vier Viertel. Jedes Viertel ist leer oder trägt einen Typ und eine Farbe. Die Schreibweise folgt dem [Shapez-2-Wiki](https://shapez2.wiki.gg/wiki/Shapes#Shape_Gravity_Rules): Ebenen von unten nach oben, durch `:` getrennt, die Viertel im Uhrzeigersinn ab oben rechts.

- Typen: `C` Kreis, `R` Quadrat, `S` Stern
- Anstriche: `u` ungefärbt, `r` Rot, `b` Blau, `y` Gelb, `v` Lila, `o` Orange, `g` Grün.
- Leeres Viertel: `--`

`CuCuRuRu` ist also rechts ein halber Kreis und links ein halbes Quadrat. Shapez 2 erlaubt vier Ebenen, hier reichen drei.

### Die fünf Stufen

Jede Stufe entsteht aus der vorigen (ab Stufe 3 enthält sie diese vollständig). Eine alte Fertigungslinie wird deshalb verlängert und nicht abgerissen.

**Jede Partie lost Formen, Farben und Bauschritte neu aus** (`src/sim/satz.ts`; Henning, 23.12.2026), für beide Seiten dieselben. Regeln seit dem 25.12.2026 (Henning):

- Jede Stufe bringt genau ein neues Gerät dazu (Henning, 25.12.2026):
  1. Kreis oder Quadrat, wie sie aus dem Vorkommen kommen (Extraktor und Band).
  2. Zerschneider: die Vorstufe halbieren oder vierteln. Den Rotor gibt es schon ab Stufe 1 (Henning, 31.12.2026).
  3. Stapler: ein Viertel, eine Hälfte, ein Dreiviertel oder eine ganze Form dazu.
  4. Färber: die oberste Ebene in der nahen Grundfarbe.
  5. Mischer: den Stern aus der Kartenmitte in Orange oder Grün aufsetzen (Gelb mit Rot oder Blau).
- Je Partie ausgelost: Kreis oder Quadrat, der Schnitt auf Stufe 2, das Stück auf Stufe 3, Rot oder Blau und die Mischfarbe.

Die Tabelle unten ist der feste Satz für Tests; der Wert gilt je Stufe für jeden Satz.

| Stufe | Form | Neuer Schritt | Rohstoff je Stück | Wert (Druckfaktor und Forschungspunkte) |
|---|---|---|---|---|
| 1 | `CuCuCuCu` | Kreis fördern | 1 Kreis | 1 |
| 2 | `CuCu----` | zerschneiden | 1 Kreis | 2 |
| 3 | `CuCuRuRu` | halbes Quadrat stapeln | + 1 Quadrat | 4 |
| 4 | `CrCrRrRr` | rot färben | + Farbe Rot | 8 |
| 5 | `CrCrRrRr:SoSoSoSo` | orangen Stern stapeln | + 1 Stern, Rot und Gelb | 16 |

- Front und Vortex nehmen nur diese fünf Formen an, und nur bis zur erforschten Stufe. Alles andere bleibt auf dem Band stehen und bekommt ein sichtbares Warnzeichen.
- Die Lage zählt wie in Shapez 2 (Henning, 28.12.2026): eine gedrehte Form ist eine andere, außer sie sieht gedreht genauso aus. Das gilt für Vortex, Front, Missionen und Filter.
- Am Vortex und am Frontposten ist jede Form gleich viel wert und verdoppelt sich je Stufe: 1, 2, 4, 8, 16 (Henning, 25.12.2026); der Gegner techt mit auf und hält dagegen.
- Hohe Stufen lohnen sich an der Front trotzdem, weil die Zahl der Frontposten begrenzt ist.

### Missionen (Henning, 25. und 26.12.2026)

Fünf befristete Wettrennen für alle Seiten dieselben (`src/sim/mission.ts`, Werte in `MISSION`). Jede Form entsteht in **genau 4 Schritten** und nicht in weniger: Zerschneiden, Stapeln, Färben und Mischen zählen, Drehen nicht.

- Erst wenn alle den Stapler haben, frühestens nach 4 Minuten. Die niedrigste Stufe, die ein Spieler erforscht hat, bestimmt die Geräte: mit Stapler grau, mit Färber mit der nahen Grundfarbe, mit Mischer mit der Gelbmischung dieser Farbe.
- Die möglichen Formen stehen als Rezepte in `src/sim/rezepte.ts` (514, 567 und 84), erzeugt aus `test/rezeptsuche.ts`. Keine Mission ist eine Zielform der Partie.
- Offen ist jede 8 Minuten. Die nächste kommt 1 Minute, nachdem sie verfallen oder der Boost des Siegers abgelaufen ist (Henning: Pause, nie während des Boosts).
- Wer im Team zuerst 25 Stück an den Vortex liefert, bekommt 60 s lang +50 % auf die ganze Fabrik: Extraktoren, Bänder, Maschinen, Frontposten (bauen ihren Druck schneller auf; mehr Nachschub heißt mehr Druck).
- Ein Stück bringt die Vortex-Punkte der Stufe, deren Geräte die Mission braucht. Nach dem Ende schluckt der Vortex die Form ohne Punkte, damit Reste kein Band verstopfen.
- Die KI baut dafür eine eigene Zusatzlinie ab den Vorkommen (`rezeptPlan` in `src/sim/bauplan.ts`).

### Gebäude

Alle Maschinen haben feste Ein- und Ausgänge und eine Blickrichtung. „Links“ und „rechts“ gelten in Blickrichtung. Zerschneider, Stapler, Färber und Mischer sind zwei Felder breit und ein Feld tief.

| Gebäude | Felder | Eingang | Ausgang | Takt |
|---|---|---|---|---|
| Extraktor | 1×1 auf Vorkommen | keiner | vorne | 2 s (30/min) |
| Förderband | 1×1 | hinten und seitlich | vorne | 60 Stück/min |
| Verteiler | 1×1 | jede Seite | reihum auf wegführende Bänder | wie Band |
| Filter | hinten | vorne, rechts und links: je Ausgang anklickbare Waren (Standard: jede Zielform vorne), der Rest rechts, gespiegelt links | wie Band |
| Brücke (im Code `untergrund`) | Anfang und Ende | hinten | vorne | wie Band; erst nach dem ersten Ausbau, dann 1, 2, 3, 4 Felder (Henning, 23.12.2026) |
| Müllschlucker | 1×1 | jede Seite | keiner | sofort |
| Zerschneider | 2×1 | hinten links | vorne links: linke Hälfte, vorne rechts: rechte Hälfte | 4 s (15/min) |
| Rotor | 1×1 | hinten | vorne, um 90° im Uhrzeigersinn gedreht (gespiegelt gegen den Uhrzeigersinn) | 2 s (30/min) |
| Stapler | 2×1 | hinten links: unten, hinten rechts: oben | vorne links | 6 s (10/min) |
| Färber | 2×1 | hinten links: Form, hinten rechts: Farbe (2 je Form) | vorne links | 6 s (10/min) |
| Mischer | 2×1 | hinten links und rechts: je eine Grundfarbe | vorne links: die Mischfarbe (zweimal dieselbe bleibt) | 2 s (30/min) |
| Frontposten | 3×3 | jede Seite | keiner | verbraucht jede gelieferte Form sofort |
| Vortex | 3×3 | 4, je Seite einer in der Mitte (Henning, 23.12.2026) | keiner | sofort |

**Skalieren (Henning, 23.12.2026):** Ein Band trägt 60 Stück je Minute, die Maschinen sind langsamer und verschieden schnell: unten 2:1 (1 Extraktor versorgt 2 Zerschneider, 2 Zerschneider 1 Rotor), oben 3:2 (2 Zerschneider auf 3 Stapler-Eingänge; Henning, 24.12.2026). Ein volles Band braucht 2 Extraktoren, 4 Zerschneider, 2 Rotoren, 6 Stapler oder 6 Färber nebeneinander: verteilen, parallel verarbeiten, wieder zusammenführen.

Das Verhalten der Maschinen folgt dem Vorbild:

- **[Zerschneider](https://shapez2.wiki.gg/wiki/Cutting)****:** Er teilt wie im Vorbild immer in linke und rechte Hälfte der Form, egal wie er gedreht ist: die linke geht am linken Ausgang hinaus, die rechte am rechten (in Blickrichtung; Henning, 29.12.2026). Ist ein Ausgang voll, steht die Maschine. Eine leere Hälfte erzeugt keine Ware.
- **[Rotor](https://shapez2.wiki.gg/wiki/Rotator)****:** Es gibt nur eine Variante. Für 180° setzt man zwei hintereinander.
- **[Stapler](https://shapez2.wiki.gg/wiki/Stacker)****:** Die obere Form fällt so weit wie möglich. Zwei passende Hälften werden so zu einer Ebene. Ebenen über der dritten verfallen.
- **[Färber](https://shapez2.wiki.gg/wiki/Painter)****:** Er färbt nur die oberste Ebene.
- **Farbe** kommt als Ware vom Farbvorkommen über das Band, ein Stück je Färbung. Shapez 2 nutzt dafür Rohre; die sparen wir ein.

### Bedienung (Wunsch von Henning, nach Etappe 4)

- Zerschneider, Stapler und Färber lassen sich spiegeln (`M`): das zweite Feld liegt dann links. Der Rotor dreht gespiegelt andersherum.
- An einem Ausgang richten sich nur Band und Rotor selbst aus (Henning, 28.12.2026).
- Blaupausen (`B`, gelten nur in der laufenden Runde): den ausgewählten Bereich speichern, wieder einsetzen, umbenennen und im Entwurf bearbeiten. Der Entwurf ist eine leere Werkbank neben der laufenden Partie, ohne Vortex, Zone, Stufen und Gegner, mit Stück je Minute über jeder Maschine. Was in der Partie nicht gesetzt werden kann, wird beim Einsetzen ausgelassen und mit Grund gemeldet.
- Beim Bandziehen setzt `C` einen Anker, Rücktaste oder rechte Taste nimmt ihn zurück. Die Vorschau zeigt Ecken schon rund.
- Mehrfachauswahl (`V` oder Umschalt+Ziehen): kopieren (`Strg+C`), löschen (`Entf`), die Kopie drehen und spiegeln.

### Front und Gebiet

Das Gebiet besteht aus Zonen zu 3×3 Feldern. Jede Zone hat einen Besitzwert von −1000 bis +1000 und wechselt ab 600 die Seite. Gebäude auf verlorenem Gebiet verschwinden.

- Ein Frontposten steht auf eigenem Gebiet und drückt, solange er beliefert wird. Er nimmt wie der Vortex jede Menge an. Sein Druck ist Grundstärke × Stückzahl × Stufenwert (1, 2, 4, 8, 16), über 15 s geglättet.
- Der Druck wirkt 16 Felder weit, darin überall gleich, außerhalb gar nicht (`FRONTPOSTEN.radius`, Henning, 02.01.2027; Zahl von Claude). Er baut sich nach dem Bau über 45 Sekunden auf. Invers-quadratisch fällt nur noch der Druck des Vortex ab.
- Frontposten stapeln nicht (Henning, 02.01.2027): je Zone und Seite zählt nur der stärkste Posten, auch im Team. Der Vortex kommt dazu.
- Wer in einer Zone im Druckvorteil ist, nimmt sie ein, immer im selben Tempo, egal wie groß der Vorsprung ist (Henning, 01.01.2027): eine freie Zone nach 15 s, eine gegnerische nach 40 s. Bei Gleichstand ruht die Front. Die Farbe spielt keine Rolle.
- Eingenommen werden nur Zonen, die an eigenes Gebiet grenzen: die Front rückt Zone um Zone vor (Ergänzung von Claude; ohne sie schlüge mit gleichem Tempo die ganze unverteidigte Karte auf einmal um).
- Jede Seite beginnt ohne Frontposten und kann bis zu zehn freischalten, einzeln (Henning, 27.12.2026).
- Fällt die Zone des Vortex, ist die Partie verloren. Nach 40 Minuten entscheidet sonst der Gebietsanteil.

Startwerte für die Front kommen aus dem heutigen Spiel: Grundstärke 32, Vortex-Druck 10 mit Halbwert 4, eigener Druck im eigenen Gebiet zählt voll (100 %), Startgebiet mit Radius 18. Der Vortex deckt genau eine Zone ab.

### Türme auf der Karte (Henning, 24.12.2026)

- Türme stehen fest auf der Karte, je eine Zone groß, und sind am Anfang neutral. Auf ihnen kann man nicht bauen, ausgebaute Brücken führen darüber.
- Der Turm gehört dem, der ihn zuletzt übernommen hat. Er drückt selbst nicht und dehnt kein Gebiet aus.
- Er dämpft den Druck aller Gegner im Umkreis (auch in deren eigenen Zonen). Mehrere Türme zählen an derselben Stelle nicht doppelt.
- Übernahme (Henning, 26.12.2026, für alle festen Gebäude der Karte): Die Zone wechselt wie jede andere. Wer sie 30 Sekunden hält, dem gehört danach das Gebäude; vorher läuft der Fortschritt im selben Tempo zurück. Die frühere Umzingelungs-Regel für Türme entfällt.
- Zwei Türme auf der Mittellinie (zu dritt und viert vier, zwischen den Nachbarn). Im Map-Designer setzbar (höchstens 8).
- Werte (von Claude gesetzt) in `TURM`: Umkreis 18 Felder, es bleiben 70 % des Drucks. Dauer der Übernahme: `UEBERNAHME`.

### Modus Capture (Henning, 26.12.2026)

- Auf der Karte stehen Siegpunkte: je eine Zone groß, neutral, nicht bebaubar, ohne Wirkung. Übernommen werden sie wie Türme. Nur in diesem Modus sichtbar.
- Je Partie wählbar, wie viele Punkte man zum Sieg halten muss (Vorgabe: mehr als die Hälfte). Verbündete zählen zusammen. Ein gefallener Vortex beendet weiter, ein Zeitlimit gibt es nicht (Annahme von Claude).
- Karten: die Standardkarten haben Punkte (`KARTE.punkte`, `KARTE4.punkte`), dazu vier eigene in `vorlagen.ts`. Im Map-Designer setzbar (höchstens 13).

### Forschung im Vortex

Jede Form im Vortex zahlt ihre Punkte auf ein Konto. Der Spieler wählt, wofür er sie ausgibt. Jeder Pfad hat wie die Formen fünf Stufen, also Start und vier Käufe (Henning, 24.12.2026); Ausnahme ist das Postenlimit, das einzeln steigt (Henning, 27.12.2026). Alle Kosten sind Startwerte für das spätere Balancing.

Höhere Schritte verlangen zusätzlich einen Nachweis (Henning, 01.01.2027; Zahlen von Claude, `NACHWEIS` in `config.ts`): so viele Formen einer Stufe oder höher muss man insgesamt in den Vortex geliefert haben, sie werden nicht verbraucht. Stufe 3, 4, 5: 100 × Stufe 2, 150 × Stufe 3, 200 × Stufe 4. Tempo und Brückenlänge, Schritt 2 bis 4: 50 × Stufe 2, 3, 4. Frontposten 4 und 5: Stufe 2; 6 und 7: Stufe 3; 8 und 9: Stufe 4; 10: Stufe 5 (je 50).

| Forschung | Wirkung | Kosten in Punkten |
|---|---|---|
| Stufe 2 | Zerschneider, Form 2 | 50 |
| Stufe 3 | Stapler, Form 3 | 150 |
| Stufe 4 | Färber, Form 4 | 400 |
| Stufe 5 | Mischer, Form 5 | 800 |
| Brückenlänge, 4 Schritte | 0 → 1, 2, 3, 4 Felder | 25, 50, 200, 600 |
| Postenlimit, 10 Schritte | Start 0, je Schritt 1 Frontposten mehr, höchstens 10 (Henning, 27.12.2026) | 10, 25, 50, 150, 200, 250, 300, 400, 600, 950 |
| Bandtempo, 4 Schritte | 60 → 75 → 100 → 120 → 150 Stück/min | 100, 250, 500, 1.000 |
| Fördertempo, 4 Schritte | je +25 % für Extraktoren | 100, 250, 500, 1.000 |
| Maschinentempo, 4 Schritte | je +25 % für die übrigen Maschinen | 100, 250, 500, 1.000 |
| Frontposten-Tempo, 4 Schritte | 30, 43, 60, 80 Formen je Minute | 100, 250, 500, 1.000 |

Zu Beginn verfügbar sind Extraktor, Rotor, Frontposten und alle Transportteile; die Maschinen kommen mit ihren Stufen. Die Kosten der Stufen zielen darauf, dass Stufe 2 nach etwa 4 Minuten und Stufe 5 nach etwa 25 Minuten kommt.

### Karte

Die Karte hat 192×120 Felder (zu dritt und viert 180×180; Henning, 23.12.2026: mehr Platz für große Fabriken) und ist drehsymmetrisch, damit beide Seiten gleich starten.

| Vorkommen | Lage | Extraktoren | Reicht für |
|---|---|---|---|
| Grundform, zusätzlich | zwei Felder je Spieler zwischen Start und Mitte (Henning, 01.01.2027) | je 9 | Stufe 1 und 2 |
| Kreis, Quadrat | im Hinterland hinter dem Vortex, gut zu verteidigen (Henning, 23.12.2026) | gut 30 (8 Bänder) | Stufe 1 bis 3 |
| Rot | eigene Hälfte, weiter vorn an der Front | 13 (3 Bänder) | Stufe 4 und 5 |
| Blau | nahe der Mittellinie, umkämpft | 10 (2 Bänder) | Stufe 5 |
| Stern, Gelb | Kartenmitte, umkämpft | 4 (1 Band) | Stufe 5 |

**Höhere Stufe, weniger Ausgänge (Henning, 23.12.2026):** Es gibt keine feste Obergrenze. Die Rohstoffe sind so bemessen, dass sich auf Stufe 5 nur ein Ausgang rechnet: Jedes Stück braucht eine Farbe aus der Kartenmitte, und dort passen nur vier Extraktoren hin.

**Mischfelder (Henning, 26.12.2026):** Rein liegt nur die Grundform von Stufe 1 (dazu der Stern). Sonst liegen Mischformen auf der Karte: je Viertel Kreis, Quadrat oder leer. Die Karte legt für bis zu sechs Mischfelder fest, welche Elemente verbunden werden dürfen (`KQ`, `KQ-`, `K-`, `Q-`), jede Partie lost die Viertel aus, für beide Seiten gleich (`src/sim/misch.ts`). Was man braucht, schneidet man heraus. Stern und Farben bleiben rein.

**Löcher (Henning, 23.12.2026):** unbebaubare Flächen, mindestens zwei Felder breit, nur mit ausgebauter Brücke zu überqueren. Um die Riegel geht es außen herum. Zwei Inseln je Spieler sind ganz von Gräben umschlossen und tragen ein zweites Vorkommen der beiden ersten Farben: die nahe Farbe hinter 2 Feldern (zwei Ausbauten), die zweite hinter 3 Feldern (drei Ausbauten). Lage in `KARTE.loecher` und `KARTE4.loecher`.

**Eigene Karten (Henning, 23.12.2026):** Der Map-Designer (`editor.html`) zeichnet Größe, Vorkommen, Löcher und Vortexe mit wählbarer Symmetrie. Format und Prüfung in `src/sim/landkarte.ts`; gespeichert im Browser oder als Datei, im Menü wählbar, online gilt die Karte des Gastgebers. Spielbar ist eine Karte nur mit allen drei Formen (das Quadrat auch in einem Mischfeld) und Farben und der Kreis-Stelle in allen Startgebieten.

**Neue Standardkarten (Henning, 24.12.2026):** hauptsächlich eins gegen eins, einige für zwei gegen zwei mit eigenen Fabriken; im Map-Designer abrufbar und beim Start wählbar. Sie liegen in `src/sim/vorlagen.ts` im Format des Map-Designers: „Kurzes Duell“, „Der Graben“, „Drei Bahnen“, „Die Festung“ sowie „Flanken“ und „Mittelinsel“ (2 gegen 2). Aufbau überall gleich: Grundformen im Hinterland, Rot und Blau weiter draußen, Stern und Gelb klein und weit vorn (Spätspiel), dazu Gräben für die Brücken-Ausbauten und je Spieler ein schwächender Turm zwischen den Seiten.

**Siegbedingung (Henning, 23.12.2026):** je Partie wählbar: totale Zerstörung (nur der Vortex), Zeit (Standard 40 Minuten) oder Gebietsanteil in Prozent. Ein gefallener Vortex beendet immer. Online gilt die Wahl des Gastgebers; er trifft sie in der Lobby, die anderen sehen sie dort.

## Mehrspieler (Henning, 23.12.2026)

- Bis zu vier Spieler über eine Lobby; freie Plätze kann eine KI übernehmen.
- Drei Spielweisen: jeder gegen jeden, zwei Teams mit eigenen Fabriken, zwei Teams mit je einer gemeinsamen Fabrik.
- Gebiet gehört Teams: Verbündete drücken gemeinsam und bauen beieinander. Forschung und Frontposten-Limit gelten je Fabrik.
- Fällt ein Vortex, scheidet diese Fabrik aus: Gebäude weg, ohne Mitspieler im Team auch das Gebiet. Gewonnen hat das letzte Team, sonst nach Zeit oder Gebietsziel das mit den meisten Zonen.
- Tempo im Raum (Henning, 29.12.2026): Verlangsamen darf jeder sofort. Beschleunigen (auch Weiterspielen nach der Pause) und Pausieren gelten erst, wenn alle anderen verbundenen Menschen mit Fabrik zustimmen.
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

Eine Form ist eine einzige Zahl. Dadurch braucht es keine Tabelle, die zwischen Worker, Anzeige und Mitspieler abgeglichen werden muss. Gerechnet wird in `src/sim/formen.ts`. Seit dem 25.12.2026 (Mischfarben) ist jedes Viertel als Ware eine Ziffer zur Basis 19 (leer oder 3 Typen × 6 Anstriche), damit drei Ebenen unter 2^53 bleiben; Waren 1 bis 6 sind Farben, ab 8 Formen.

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
| `paint(CrCrRrRr:--CvCv--, o)` | `CrCrRrRr:--CoCo--` |
| `stack(CrCrRrRr:--CvCv--:SoSoSoSo, CuCuCuCu)` | unverändert, vierte Ebene verfällt |
| `canon(CuCuRuRu) === canon(RuRuCuCu)` | wahr |
| `canon(CrCrRrRr:--CvCv--) === canon(CrCrRrRr:Cv----Cv)` | falsch |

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

- Vorgabe von Henning (22.12.2026): Die Wirkung der Frontposten darf unbegrenzt weit reichen, soll aber invers-quadratisch mit der Entfernung abnehmen. Umgesetzt am 23.12.2026 (`FRONTPOSTEN.halbwert`, `abfall`). Geändert am 25.12.2026 (Henning): Die Reichweite wächst mit der Stufe und hat je Stufe eine Grenze. Am 29.12.2026 hob Henning die Grenze wieder auf: Ein Posten wirkt über die ganze Karte, in der Ferne nur sehr langsam. Am 02.01.2027 begrenzte Henning die Wirkung wieder: fester Radius für alle Stufen, darin gleicher Druck.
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
| Zielformen | je Partie neu ausgelost, auch die Bauschritte; Kreis und Quadrat bleiben Grundformen, Stern und Gelb kommen erst später (Henning, 23.12.2026) | fünf feste Formen | erledigt |
| Filter | ja (Henning, 23.12.2026: gegen Stau durch falsche Formen) | kein Filter | erledigt |
| Brücke statt Untergrund | Brücke, Länge im Vortex ausbaubar (Henning, 23.12.2026) | Tunnel wie in 0.30 | erledigt |
| Limits | nur Frontposten, 1 bis 10 | auch Transport begrenzen | Etappe 4 |
| Zeitlimit | nach 40 Minuten zählt der Gebietsanteil | ohne Zeitlimit | Etappe 4 |
