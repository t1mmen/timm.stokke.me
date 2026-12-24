/** A green box around something, with a name on it and how sure they are. They are very sure. */
export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** `part` goes from 0 to 1 as it closes in on what it has found. */
export function drawTag(
  on: CanvasRenderingContext2D,
  { x, y, w, h }: Spot,
  text: string,
  part: number,
  most: number
) {
  const slack = (1 - part) * 14;
  on.save();
  on.globalAlpha = part;
  on.strokeStyle = on.fillStyle = '#39ff6a';
  on.lineWidth = 2;
  on.strokeRect(x - slack, y - slack, w + slack * 2, h + slack * 2);
  on.font = '600 11px ui-monospace, Menlo, Consolas, monospace';
  on.textAlign = 'left';
  on.textBaseline = 'middle';
  const wide = on.measureText(text).width + 10;
  const left = Math.max(4, Math.min(x - 1, most - wide - 4));
  // On something small it goes on top, or there would be nothing left to see.
  const top = h < 60 ? y - 17 : y - 1;
  on.fillRect(left, top, wide, 17);
  on.fillStyle = '#04240d';
  on.fillText(text, left + 5, top + 9);
  on.restore();
}
