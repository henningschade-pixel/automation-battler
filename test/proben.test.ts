import { describe, expect, it } from 'vitest';
import { KLANGSETS } from '../src/ansicht/klangsets';
import { MUSIK, PROBEN, PROBEN_NAMEN, schleife } from '../src/ansicht/proben';

const DATEIEN = Object.keys(import.meta.glob('../public/klang/*.mp3'));

describe('Aufgenommene Effekte', () => {
  it('jedes Design hat für jedes Baugeräusch eine vorhandene Datei', () => {
    for (const id of Object.keys(KLANGSETS) as (keyof typeof KLANGSETS)[]) {
      expect(Object.keys(PROBEN[id]).sort()).toEqual([...PROBEN_NAMEN].sort());
      for (const p of Object.values(PROBEN[id])) expect(DATEIEN).toContain(`../public/klang/${p.datei}.mp3`);
    }
  });
});

describe('Aufgenommene Musik', () => {
  const STUECKE = Object.keys(import.meta.glob('../public/musik/*.mp3'));
  it('jedes Design hat ein vorhandenes Stück', () => {
    for (const id of Object.keys(KLANGSETS) as (keyof typeof KLANGSETS)[]) expect(STUECKE).toContain(`../public/musik/${MUSIK[id]}.mp3`);
  });
  it('die Schleife lässt die Stille an den Rändern weg', () => {
    expect(schleife(new Float32Array([0, 0, 0.5, -0.5, 0, 0.2, 0, 0]), 2)).toEqual([1, 3]);
    expect(schleife(new Float32Array(4), 2)).toEqual([0, 2]);
  });
});
