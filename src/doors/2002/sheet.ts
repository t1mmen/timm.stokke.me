/** Every picture the room draws, on one texture: letters, tiles, photos and the face. */
export interface Sprite {
  /** Place on the sheet, in its own pixels. */
  u: number;
  v: number;
  uw: number;
  vh: number;
  /** Half the size it is drawn at. */
  w: number;
  h: number;
  /** From the middle of the box that falls to the middle of the picture. */
  dx: number;
  dy: number;
}

const GUTTER = 1;

export type Sheet = ReturnType<typeof createSheet>;

export function createSheet(dpr: number, size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  const fresh: Sprite[] = [];
  const glyphs = new Map<string, Glyph>();
  let shelfX = GUTTER;
  let shelfY = GUTTER;
  let shelfH = 0;

  /** Room for a picture of `w` by `h` page pixels. `draw` gets a pen that counts in those. */
  function add(w: number, h: number, draw: (pen: CanvasRenderingContext2D) => void) {
    const uw = Math.ceil(w * dpr);
    const vh = Math.ceil(h * dpr);
    if (shelfX + uw + GUTTER > size) {
      shelfX = GUTTER;
      shelfY += shelfH + GUTTER;
      shelfH = 0;
    }
    if (shelfY + vh + GUTTER > size) return;
    const sprite: Sprite = {
      ...{ u: shelfX, v: shelfY, uw, vh },
      ...{ w: uw / dpr / 2, h: vh / dpr / 2, dx: 0, dy: 0 },
    };
    shelfX += uw + GUTTER;
    shelfH = Math.max(shelfH, vh);
    redraw(sprite, draw);
    return sprite;
  }

  function redraw(sprite: Sprite, draw: (pen: CanvasRenderingContext2D) => void) {
    pen.save();
    pen.beginPath();
    pen.rect(sprite.u, sprite.v, sprite.uw, sprite.vh);
    pen.clip();
    pen.clearRect(sprite.u, sprite.v, sprite.uw, sprite.vh);
    pen.translate(sprite.u, sprite.v);
    pen.scale(dpr, dpr);
    pen.imageSmoothingQuality = 'high';
    draw(pen);
    pen.restore();
    fresh.push(sprite);
  }

  /** One letter in one font and colour. The box is its ink, so an i is thin and a full stop small. */
  function glyph(char: string, font: string, color: string) {
    const id = `${char}|${font}|${color}`;
    const known = glyphs.get(id);
    if (known) return known;
    pen.font = font;
    const m = pen.measureText(char);
    const left = Math.ceil(m.actualBoundingBoxLeft * dpr + 1) / dpr;
    const top = Math.ceil(m.actualBoundingBoxAscent * dpr + 1) / dpr;
    const inkW = m.actualBoundingBoxRight + m.actualBoundingBoxLeft;
    const inkH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const sprite = add(
      left + m.actualBoundingBoxRight + 2 / dpr,
      top + m.actualBoundingBoxDescent + 2 / dpr,
      pen => {
        pen.font = font;
        pen.fillStyle = color;
        pen.fillText(char, left, top);
      }
    );
    if (!sprite) return;
    const inkX = (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
    const inkY = (m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) / 2;
    sprite.dx = sprite.w - left - inkX;
    sprite.dy = sprite.h - top - inkY;
    const made: Glyph = { sprite, inkX, inkY, inkW, inkH };
    glyphs.set(id, made);
    return made;
  }

  return { canvas, size, fresh, add, redraw, glyph };
}

export interface Glyph {
  sprite: Sprite;
  /** From where the letter is written to the middle of its ink. */
  inkX: number;
  inkY: number;
  inkW: number;
  inkH: number;
}
