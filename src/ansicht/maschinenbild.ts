// Was in einer laufenden Maschine zu sehen ist: rein, verarbeiten, raus. Nur Anzeige.

export interface Szene {
  art: string;
  p: number; // Fortschritt des laufenden Takts, 0..1
  spiegel: boolean;
  ein: readonly number[]; // wartet am Eingang (links, rechts)
  arbeit: readonly number[]; // in Bearbeitung; leer, wenn die Maschine steht
  raus: readonly number[]; // was herauskommt, oder was vor dem vollen Ausgang wartet
}

export interface Teil {
  ware: number;
  q: number; // quer: 0 erstes Feld, 1 zweites
  u: number; // in Laufrichtung, in Feldern: -0.5 Rückkante, 0 Mitte, 0.5 Vorderkante
  dreh: number; // Bogenmaß
  alpha: number;
  groesse: number; // in Feldern
  schnitt: number; // Deckkraft des Schnittstrichs in Laufrichtung
}

const GROSS = 0.56, KLEIN = 0.4;
/** Anteile des Takts: bis REIN schiebt sich die Ware hinein, ab RAUS wieder hinaus */
const REIN = 0.3, RAUS = 0.72;
const WARTET = -0.35, VOLL = 0.3;
/** ab diesem Anteil des Takts kommt die Ware aus dem Extraktor */
const FOERDERT = 0.6;

/** 0 vor `a`, 1 nach `b`, dazwischen weich */
const weich = (p: number, a: number, b: number) => {
  const t = Math.max(0, Math.min(1, (p - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const zwischen = (a: number, b: number, t: number) => a + (b - a) * t;
const teil = (ware: number, q: number, u: number, mehr: Partial<Teil> = {}): Teil => ({ ware, q, u, dreh: 0, alpha: 1, groesse: GROSS, schnitt: 0, ...mehr });

/** von unten nach oben: später in der Liste liegt obenauf */
export function buehne({ art, p, spiegel, ein, arbeit, raus }: Szene): Teil[] {
  const laeuft = arbeit.some((w) => w);
  if (!laeuft) return [...ein.flatMap((w, i) => (w ? [teil(w, i, WARTET, { groesse: KLEIN })] : [])), ...raus.flatMap((w, i) => (w ? [teil(w, i, VOLL)] : []))];

  const hinein = zwischen(WARTET, 0, weich(p, 0, REIN)), hinaus = zwischen(0, 0.5, weich(p, RAUS, 1));
  const u = p < REIN ? hinein : hinaus;
  const [a, b] = arbeit, [neu, zweite] = raus;
  if (art === 'extraktor') {
    // der Müll rückwärts: aus der Mitte wachsend gerade zum Ausgang, wo das Band sie übernimmt
    if (p <= FOERDERT) return [];
    const o = sturz(1 - (p - FOERDERT) / (1 - FOERDERT), 0, 0.5);
    return [teil(neu, 0, o.y, { alpha: o.alpha, groesse: 0.62 * o.anteil })]; // 0.62 wie auf dem Band
  }
  let teile: Teil[];
  if (art === 'rotor') {
    const gedreht = p >= RAUS;
    teile = [teil(gedreht ? neu : a, 0, u, { dreh: gedreht ? 0 : (spiegel ? -1 : 1) * (Math.PI / 2) * weich(p, REIN, RAUS) })];
  } else if (art === 'zerschneider') {
    if (p < REIN) teile = [teil(a, 0, u)];
    else {
      // erst der Schnitt, dann rücken die Hälften auseinander, dann wandert die zweite auf ihr Feld
      const luecke = 0.14 * weich(p, REIN + 0.05, 0.5);
      const strich = p < 0.5 ? 1 - weich(p, 0.4, 0.5) : 0;
      teile = [
        ...(neu ? [teil(neu, 0 - luecke * (1 - weich(p, RAUS, 1)), u, { schnitt: strich })] : []),
        ...(zweite ? [teil(zweite, zwischen(luecke, 1, weich(p, 0.45, RAUS)), u)] : []),
      ];
    }
  } else if (art === 'stapler') {
    teile = p < RAUS
      ? [teil(a, 0, u), teil(b, 1 - weich(p, REIN, 0.66), u, { groesse: GROSS * (1 + 0.25 * Math.sin(Math.PI * weich(p, REIN, RAUS))) })]
      : [teil(neu, 0, u)];
  } else if (art === 'faerber' || art === 'mischer') {
    // die zweite Zutat schiebt sich über die erste, dann blendet das Neue ein
    const blende = weich(p, 0.45, 0.68);
    teile = p < RAUS
      ? [
        teil(a, 0, u),
        teil(b, 1 - weich(p, REIN, 0.52), u, { alpha: art === 'faerber' ? 1 - blende : 1, groesse: art === 'faerber' ? GROSS * 0.8 : GROSS }),
        ...(blende > 0 ? [teil(neu, 0, u, { alpha: blende })] : []),
      ]
      : [teil(neu, 0, u)];
  } else return [];
  return teile; // der Nachschub für den nächsten Takt bleibt unsichtbar, sonst verdeckt er Eingang und Schild
}

/** Verschluckte Ware: von (x, y), vom Ziel aus gemessen, fällt sie mit t = 0..1 gerade in die Mitte */
export function sturz(t: number, x: number, y: number) {
  const rest = 1 - t * t;
  return { x: x * rest, y: y * rest, anteil: 1 - t * t * t, alpha: 1 - t * t * t * t };
}
