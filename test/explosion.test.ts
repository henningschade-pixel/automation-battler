import { describe, expect, it } from 'vitest';
import { explosionsBild, teileListe } from '../src/ansicht/formbild';
import { parse } from '../src/sim/formen';

const teile = (svg: string) => svg.match(/data-viertel="[^"]+"/g) ?? [];
const hoehen = (svg: string) => [...svg.matchAll(/data-ebene="\d" transform="translate\(0 (-?[\d.]+)\)/g)].map((m) => +m[1]);

describe('Explosionszeichnung', () => {
  const ware = parse('CrCrRuRu:--SyCv--');
  it('zeigt jedes belegte Viertel als eigenes, abgerücktes Teil', () => {
    const svg = explosionsBild(ware, 220);
    expect(teile(svg)).toHaveLength(6);
    expect(svg.match(/data-viertel="\d:\d" d="[^"]+" transform="translate/g)).toHaveLength(6);
  });
  it('zieht die Schichten auseinander, die obere steht oben', () => {
    const [unten, oben] = hoehen(explosionsBild(ware, 220));
    expect(oben).toBeLessThan(unten - 0.8);
  });
  it('benennt die Teile je Schicht von oben nach unten', () => {
    expect(teileListe(ware)).toEqual(['1× Stern gelb, 1× Kreis lila', '2× Kreis rot, 2× Quadrat ohne Farbe']);
  });
});
