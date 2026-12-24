// Womit die Klangsets bauen: Töne und gefiltertes Rauschen aus WebAudio. Keine Tondateien.

export interface Note { f: number; t?: number; dauer: number; laut?: number; art?: OscillatorType; nach?: number; an?: number; verstimmt?: number; tief?: number }

/** ein Ton mit weichem Einsatz und Ausklang, wahlweise gleitend, verstimmt oder gedämpft (tief: Grenzfrequenz) */
export function note(c: BaseAudioContext, ziel: AudioNode, ab: number, { f, t = 0, dauer, laut = 0.2, art = 'sine', nach, an = 0.005, verstimmt, tief }: Note) {
  const o = c.createOscillator(), g = c.createGain(), s = ab + t;
  o.type = art;
  o.frequency.setValueAtTime(f, s);
  if (nach) o.frequency.exponentialRampToValueAtTime(nach, s + dauer);
  if (verstimmt) o.detune.value = verstimmt;
  g.gain.setValueAtTime(0, s);
  g.gain.linearRampToValueAtTime(laut, s + an);
  g.gain.exponentialRampToValueAtTime(0.0001, s + dauer);
  if (tief) {
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = tief;
    o.connect(filter).connect(g).connect(ziel);
  } else o.connect(g).connect(ziel);
  o.start(s);
  o.stop(s + dauer + 0.02);
}

const rauschen = new WeakMap<BaseAudioContext, AudioBuffer>();
function rauschPuffer(c: BaseAudioContext) {
  let p = rauschen.get(c);
  if (!p) {
    rauschen.set(c, (p = c.createBuffer(1, c.sampleRate, c.sampleRate)));
    const d = p.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return p;
}

export interface Rauschen { f: number; t?: number; dauer: number; laut: number; nach?: number; q?: number; an?: number }

/** gefiltertes Rauschen: Aufsetzen, Scharren, Zischen, Wind */
export function stoss(c: BaseAudioContext, ziel: AudioNode, ab: number, { f, t = 0, dauer, laut, nach, q = 1.4, an }: Rauschen) {
  const quelle = c.createBufferSource(), filter = c.createBiquadFilter(), g = c.createGain(), s = ab + t;
  quelle.buffer = rauschPuffer(c);
  quelle.loop = dauer > 1;
  filter.type = 'bandpass';
  filter.Q.value = q;
  filter.frequency.setValueAtTime(f, s);
  if (nach) filter.frequency.exponentialRampToValueAtTime(nach, s + dauer);
  g.gain.setValueAtTime(an ? 0 : laut, s);
  if (an) g.gain.linearRampToValueAtTime(laut, s + an);
  g.gain.exponentialRampToValueAtTime(0.0001, s + dauer);
  quelle.connect(filter).connect(g).connect(ziel);
  quelle.start(s);
  quelle.stop(s + dauer);
}
