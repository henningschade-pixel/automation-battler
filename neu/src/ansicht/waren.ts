// Waren-Texturen aus den SVG-Bildern; sie laden nachträglich, bis dahin bleibt die Fläche leer.
import { Texture } from 'pixi.js';
import { warenBild } from './formbild';

export const warenUrl = (ware: number, groesse: number) => `data:image/svg+xml,${encodeURIComponent(warenBild(ware, groesse))}`;

const fertig = new Map<number, Texture>();
const laden = new Set<number>();

export function warenTextur(ware: number): Texture {
  const t = fertig.get(ware);
  if (t) return t;
  if (!laden.has(ware)) {
    laden.add(ware);
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 48;
      cv.getContext('2d')!.drawImage(img, 0, 0, 48, 48);
      fertig.set(ware, Texture.from(cv));
    };
    img.src = warenUrl(ware, 48);
  }
  return Texture.EMPTY;
}
