# Automation-Battler

Zwei Spiele in einem Repo: das alte (`src/`, Sechseckraster, Stand 0.34, Tag im Plan: `v0.34-hex`) und der Neustart (`neu/`, Quadratraster).
Plan des Neustarts mit Spielregeln, Etappen und Abnahmekriterien: `docs/PLAN.md`. Vor jeder Etappe vollständig lesen.

## Befehle
`npm ci`, `npm test` (Vitest, `neu/test`), `npm run typecheck`, `npm run build`, `npm run dev`.
Jeder Push auf `main` geht sofort live.

## Regeln
- Nichts aus der Spalte "Bleibt draußen" im Plan bauen oder vorbereiten.
- Alle Spielwerte stehen in `neu/src/config.ts`.
- Das alte Spiel bleibt bis Etappe 6 unverändert.
- Zuerst die Tests zu "Fertig, wenn", dann der Code.
- Ist eine Spielregel unklar oder widersprüchlich, Henning fragen statt sie zu erfinden.

## Feste technische Regeln
- Gleichlauf: gleicher Startwert und gleiche Befehle ergeben denselben Zustand. In der Simulation kein `Math.random`, `Date`, `Math.sin`, `Math.exp`, `Math.hypot`; Ausnahme ist die gerundete Abfalltabelle `falloff`.
- Mensch, KI und Netzgegner ändern das Spiel nur über die Befehle `place`, `dig`, `remove`, `research`.
- 20 Ticks pro Sekunde im Web Worker. Die Anzeige rechnet nichts, was das Spiel beeinflusst.
- Richtungen: 0 Ost, 1 Süd, 2 West, 3 Nord. Rechts von `d` ist `(d + 1) % 4`. Anker zweifelderbreiter Maschinen ist das linke Feld in Blickrichtung; gespiegelt liegt das zweite Feld links vom Anker, Ein- und Ausgänge behalten ihre Nummer.
- Alle Gebäude nehmen Ware über eine gemeinsame Funktion an, die Feld, Seite und Ware prüft.
- Ein volles Band liefert genau ein Stück alle 20, 16, 12 oder 10 Ticks, unabhängig von der Baureihenfolge.
- Waren sind Zahlen bis über 32 Bit (`neu/src/sim/formen.ts`): Bit-Operatoren nur auf einzelne Ebenen, kein `Int32Array`, Prüfsumme über beide Hälften, Lager und Statistik nicht mit der Ware indizieren.
