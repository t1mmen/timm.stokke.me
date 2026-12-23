/** Words in the pixel font, as one block per pixel. */
export interface Word {
  /** x, y, neighbours, letter, chance, and the beat it was shot out: `ROW` numbers to a block. */
  blocks: Float32Array;
  count: number;
  letters: number;
  wide: number;
  tall: number;
}

export const ROW = 6;
/** Nobody has shot it. */
export const WHOLE = 1e6;

const PIXEL = 8;
const LINE = 7;

export async function typesetter() {
  const family = getComputedStyle(document.documentElement).getPropertyValue('--font-2001');
  await document.fonts.load(`${PIXEL}px ${family}`).catch(() => []);
  const canvas = document.createElement('canvas');
  const ink = canvas.getContext('2d', { willReadFrequently: true })!;

  function set(text: string): Word {
    const lines = text.split('\n');
    canvas.width = 160;
    canvas.height = lines.length * LINE + 4;
    ink.font = `${PIXEL}px ${family}`;
    ink.fillStyle = '#000';
    const widths = lines.map(line => Math.round(ink.measureText(line).width) - 1);
    const wide = Math.max(...widths);
    lines.forEach((line, i) =>
      ink.fillText(line, Math.floor((wide - widths[i]) / 2), 6 + i * LINE)
    );
    const { data } = ink.getImageData(0, 0, canvas.width, canvas.height);
    const on = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < canvas.width && data[(y * canvas.width + x) * 4 + 3] > 110;

    const found: number[] = [];
    let top = Infinity;
    let bottom = 0;
    let letter = 0;
    lines.forEach((line, i) => {
      const start = Math.floor((wide - widths[i]) / 2);
      for (let c = 0; c < line.length; c++) {
        const from = start + Math.round(ink.measureText(line.slice(0, c)).width);
        const to = start + Math.round(ink.measureText(line.slice(0, c + 1)).width);
        for (let y = i * LINE; y < i * LINE + LINE + 1; y++)
          for (let x = from; x < to; x++) {
            if (!on(x, y)) continue;
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
            // Clockwise from north, a bit each.
            const near = [
              on(x, y - 1),
              on(x + 1, y - 1),
              on(x + 1, y),
              on(x + 1, y + 1),
              on(x, y + 1),
              on(x - 1, y + 1),
              on(x - 1, y),
              on(x - 1, y - 1),
            ].reduce((sum, yes, bit) => sum + (yes ? 1 << bit : 0), 0);
            found.push(x, y, near, letter, Math.random(), WHOLE);
          }
        if (line[c] !== ' ') letter++;
      }
    });
    const tall = bottom - top + 1;
    // Centred on the origin, with y pointing up.
    for (let i = 0; i < found.length; i += ROW) {
      found[i] -= wide / 2 - 0.5;
      found[i + 1] = tall / 2 - 0.5 - (found[i + 1] - top);
    }
    return {
      blocks: new Float32Array(found),
      count: found.length / ROW,
      letters: letter,
      wide,
      tall,
    };
  }
  return { set, family };
}
