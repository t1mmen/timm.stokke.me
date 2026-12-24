/** Text on the page, measured well enough to be drawn again somewhere else. */

/** What a browser keeps together on one line. It may break after these. */
export const PIECE = /[^\s\-/]+[-/]?|[-/]/g;

const uprights = new Map<string, { above: number; below: number; x: number }>();
let ruler: CanvasRenderingContext2D;
/** How far a font goes above and below its baseline, and how tall its x is. */
export function upright(font: string) {
  let known = uprights.get(font);
  if (!known) {
    ruler ??= document.createElement('canvas').getContext('2d')!;
    ruler.font = font;
    const m = ruler.measureText('x');
    known = {
      above: m.fontBoundingBoxAscent,
      below: m.fontBoundingBoxDescent,
      x: m.actualBoundingBoxAscent,
    };
    uprights.set(font, known);
  }
  return known;
}
