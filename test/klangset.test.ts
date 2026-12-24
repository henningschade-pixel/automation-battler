import { describe, expect, it } from 'vitest';
import type { KlangName } from '../src/ansicht/ereignisse';
import { EFFEKTE, takt } from '../src/ansicht/klang';
import { KLANGSETS } from '../src/ansicht/klangsets';
import { DESIGNS } from '../src/ansicht/design';

/** Attrappe statt WebAudio: merkt sich, welche Quellen mit welcher Höhe starten */
function attrappe() {
  const quellen: string[] = [];
  const param = () => {
    const p = { value: 0, erste: 0, setValueAtTime(v: number) { p.erste ||= v; }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} };
    return p;
  };
  const knoten = (extra: object = {}) => ({ connect: (z: unknown) => z, disconnect() {}, ...extra });
  const c = {
    sampleRate: 100, currentTime: 0,
    createOscillator: () => { const o = knoten({ type: 'sine', frequency: param(), detune: param(), stop() {}, start() { quellen.push(`${o.type} ${Math.round(o.frequency.erste || o.frequency.value)}`); } }) as any; return o; },
    createGain: () => knoten({ gain: param() }),
    createBiquadFilter: () => knoten({ type: '', frequency: param(), Q: param() }),
    createDelay: () => knoten({ delayTime: param() }),
    createBuffer: (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
    createBufferSource: () => knoten({ buffer: null, loop: false, stop() {}, start() { quellen.push('rauschen'); } }),
  };
  return { c: c as unknown as BaseAudioContext, ziel: c.createGain() as unknown as AudioNode, quellen };
}
const namen: KlangName[] = ['klick', 'bauen', 'posten', 'abriss', 'drehen', 'nein', 'lieferung', 'forschung', 'stufe', 'gewinn', 'verlust', 'alarm', 'warnung', 'sieg', 'niederlage'];
const klang = (id: keyof typeof KLANGSETS, name: KlangName) => {
  const a = attrappe();
  EFFEKTE[name](KLANGSETS[id], a.c, a.ziel, 0, 1);
  return a.quellen.join();
};

describe('Klangsets', () => {
  it('jedes Design hat seines, mit jedem Effekt', () => {
    for (const d of DESIGNS) for (const n of namen) expect(klang(d.id, n), `${d.id} ${n}`).not.toBe('');
  });
  it('jeder Effekt klingt in jedem Design anders', () => {
    for (const n of namen) expect(new Set(DESIGNS.map((d) => klang(d.id, n))).size, n).toBe(4);
  });
  it('jedes Design hat eigene Musik', () => {
    const musik = DESIGNS.map((d) => {
      const a = attrappe();
      for (let nr = 0; nr < 4; nr++) takt(KLANGSETS[d.id], a.c, a.ziel, 0, nr, () => 0.2);
      expect(a.quellen.length).toBeGreaterThan(0);
      return a.quellen.join();
    });
    expect(new Set(musik).size).toBe(4);
  });
});
