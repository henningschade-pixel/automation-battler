import { describe, expect, it } from 'vitest';
import { KLANGSETS } from '../src/ansicht/klangsets';
import { PROBEN, PROBEN_NAMEN } from '../src/ansicht/proben';

const DATEIEN = Object.keys(import.meta.glob('../public/klang/*.mp3'));

describe('Aufgenommene Effekte', () => {
  it('jedes Design hat für jedes Baugeräusch eine vorhandene Datei', () => {
    for (const id of Object.keys(KLANGSETS) as (keyof typeof KLANGSETS)[]) {
      expect(Object.keys(PROBEN[id]).sort()).toEqual([...PROBEN_NAMEN].sort());
      for (const p of Object.values(PROBEN[id])) expect(DATEIEN).toContain(`../public/klang/${p.datei}.mp3`);
    }
  });
});
