/** Reads the page as it stands: where every letter, tile and photo is, and what it looks like. */
import type { Sheet, Sprite } from './sheet';

export interface Piece {
  kind: 'letter' | 'tile' | 'photo' | 'me' | 'year';
  sprite: Sprite;
  /** Middle and half size of the box that falls. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** What it spells. Empty for a tile nobody wrote on. */
  char: string;
  /** A tile with room for a letter. */
  blank?: boolean;
  /** The picture it was, or the link it was. */
  from?: HTMLElement;
  /** What a year is called. */
  says?: string;
  /** Draws it again, at any size. */
  draw?: (pen: CanvasRenderingContext2D) => void;
  font?: { style: string; size: number; family: string; color: string };
}

/** The logo is a grid: 50 pixel tiles, 52 apart, the lower row 52 under the upper. */
const LOGO = { width: 765, tile: 50, pitch: 52, left: 28, upper: 96, lower: 148 };
const LOWER = 'timm.stokke.';
const CORNER = 5;
/** Everything from here on is me, or in front of me, and stays put. */
const ME = 626;

export interface Logo {
  x: number;
  y: number;
  /** Size of a logo pixel on this screen. */
  k: number;
  image: HTMLImageElement;
}

const load = async (src: string) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
};

export async function findLogo(brand: HTMLElement): Promise<Logo> {
  const image = await load(
    getComputedStyle(brand).backgroundImage.slice(4, -1).replaceAll('"', '')
  );
  return { ...placeLogo(brand), image };
}
export function placeLogo(brand: HTMLElement) {
  const { left: x, top: y, width } = brand.getBoundingClientRect();
  return { x, y, k: width / LOGO.width };
}

/** Middle of a tile. Rows count upwards from the one that spells the name. */
export const tileAt = (logo: Pick<Logo, 'x' | 'y' | 'k'>, column: number, row: number) => ({
  x: logo.x + (LOGO.left + column * LOGO.pitch) * logo.k,
  y: logo.y + (LOGO.lower - row * LOGO.pitch) * logo.k,
});
export const tileSize = (logo: Pick<Logo, 'k'>) => (LOGO.tile * logo.k) / 2;

export function readTiles(logo: Logo, sheet: Sheet): Piece[] {
  const half = tileSize(logo);
  return [0, 1].flatMap(row =>
    [...LOWER].map((letter, column): Piece => {
      const middle = tileAt(logo, column, row);
      const sprite = sheet.add(half * 2, half * 2, pen => {
        pen.beginPath();
        pen.roundRect(0, 0, half * 2, half * 2, CORNER * logo.k);
        pen.clip();
        const { width, height } = logo.image;
        pen.drawImage(
          logo.image,
          half - (middle.x - logo.x),
          half - (middle.y - logo.y),
          width * logo.k,
          height * logo.k
        );
      })!;
      // The first two have pictures on them.
      const blank = row > 0 && column > 1;
      return { kind: 'tile', sprite, ...middle, w: half, h: half, char: row ? '' : letter, blank };
    })
  );
}

/** What is left standing: my face, and the two tiles that say so. */
export function readMe(logo: Logo, sheet: Sheet): Piece {
  const { k, image } = logo;
  const w = (LOGO.width - ME) * k;
  const h = image.height * k;
  const sprite = sheet.add(w, h, pen =>
    pen.drawImage(image, -ME * k, 0, image.width * k, image.height * k)
  )!;
  // The corners of the picture are empty, so what falls is a little smaller than it.
  const box = { w: 60 * k, h: 83 * k };
  return {
    kind: 'me',
    char: '',
    sprite,
    x: logo.x + ME * k + sprite.w,
    y: logo.y + sprite.h,
    ...box,
  };
}

/** The same outline to land on, clockwise from the ear, in logo pixels. */
export const ME_OUTLINE = [
  [628, 72],
  [634, 55],
  [646, 37],
  [660, 21],
  [680, 10],
  [702, 5],
  [718, 6],
  [733, 17],
  [742, 31],
  [753, 45],
  [759, 62],
  [758, 84],
  [745, 104],
  [731, 122],
  [728, 172],
] as const;
/** Undersides and the left edges of the tiles in front of me. */
export const ME_TILES = [
  [652, 96],
  [652, 148],
  [704, 148],
] as const;

const transforms: Record<string, (text: string) => string> = {
  uppercase: text => text.toUpperCase(),
  lowercase: text => text.toLowerCase(),
};

export function readLetters(page: HTMLElement, sheet: Sheet, dpr: number): Piece[] {
  const pieces: Piece[] = [];
  const pen = sheet.canvas.getContext('2d')!;
  const range = document.createRange();
  const snap = (n: number) => Math.round(n * dpr) / dpr;

  const fontOf = (style: CSSStyleDeclaration) =>
    `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  /** How far the baseline is below the top of a line of this font. */
  const ascent = (font: string) => {
    pen.font = font;
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = pen.measureText('x');
    return { up: Math.round(up), tall: Math.round(up) + Math.round(down) };
  };

  const write = (char: string, x: number, baseline: number, css: CSSStyleDeclaration) => {
    const font = fontOf(css);
    const glyph = sheet.glyph(char, font, css.color);
    if (!glyph) return;
    pieces.push({
      kind: 'letter',
      sprite: glyph.sprite,
      x: snap(x) + glyph.inkX,
      y: snap(baseline) + glyph.inkY,
      w: glyph.inkW / 2,
      h: glyph.inkH / 2,
      char,
      font: {
        style: `${css.fontStyle} ${css.fontWeight}`,
        size: parseFloat(css.fontSize),
        family: css.fontFamily,
        color: css.color,
      },
    });
  };

  // Words a stylesheet wrote are not in the page, so no range can find them.
  const written = (el: Element, css: CSSStyleDeclaration) => {
    const before = getComputedStyle(el, '::before');
    const [, text] = /^"([^"]+)"/.exec(before.content) ?? [];
    if (!text) return;
    const box = el.getBoundingClientRect();
    const { up, tall } = ascent(fontOf(before));
    const floats = before.float !== 'none';
    let x = box.left + parseFloat(css.paddingLeft) + (floats ? parseFloat(before.marginLeft) : 0);
    const spare = css.display.startsWith('inline') ? 0 : (parseFloat(before.lineHeight) - tall) / 2;
    const baseline = box.top + parseFloat(css.paddingTop) + spare + up;
    for (const char of transforms[before.textTransform]?.(text) ?? text) {
      if (char.trim()) write(char, x, baseline, before);
      pen.font = fontOf(before);
      x += pen.measureText(char).width + (parseFloat(before.letterSpacing) || 0);
    }
  };

  const walker = document.createTreeWalker(page, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: node =>
      node instanceof Element && (node.matches('.brand, .menu') || !node.checkVisibility())
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node instanceof HTMLImageElement) continue;
    if (node instanceof Element) {
      written(node, getComputedStyle(node));
      continue;
    }
    const text = (node as Text).data;
    if (!text.trim()) continue;
    const css = getComputedStyle(node.parentElement!);
    const { up } = ascent(fontOf(css));
    const change = transforms[css.textTransform];
    let from = 0;
    for (const char of text) {
      const to = from + char.length;
      if (char.trim()) {
        range.setStart(node, from);
        range.setEnd(node, to);
        const { left, top, width } = range.getBoundingClientRect();
        if (width) write(change?.(char) ?? char, left, top + up, css);
      }
      from = to;
    }
  }
  return pieces;
}

/** Buttons made of the same stuff as the tiles, on narrow screens. */
export const readButtons = (page: HTMLElement, sheet: Sheet) =>
  readBoxes([...page.querySelectorAll<HTMLElement>('.door, .menu a')], sheet, 'tile');
/** The years are tiles too, and those are only as stuck as anything else here. */
export const readYears = (strip: HTMLElement, sheet: Sheet) =>
  readBoxes([...strip.querySelectorAll<HTMLElement>('.stops a')], sheet, 'year');

function readBoxes(boxes: HTMLElement[], sheet: Sheet, kind: Piece['kind']): Piece[] {
  return boxes.flatMap((el): Piece[] => {
    const css = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    const line = parseFloat(css.borderTopWidth);
    if (!line || !box.width || !el.checkVisibility()) return [];
    const sprite = sheet.add(box.width, box.height, pen => {
      pen.beginPath();
      pen.roundRect(
        line / 2,
        line / 2,
        box.width - line,
        box.height - line,
        parseFloat(css.borderTopLeftRadius) - line / 2
      );
      pen.fillStyle = css.backgroundColor;
      pen.fill();
      pen.lineWidth = line;
      pen.strokeStyle = css.borderTopColor;
      pen.stroke();
      if (el.matches('.door')) return;
      pen.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      pen.fillStyle = css.color;
      pen.textAlign = 'center';
      pen.textBaseline = 'alphabetic';
      const m = pen.measureText('x');
      const middle = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
      pen.fillText(el.textContent!.trim(), box.width / 2, box.height / 2 + middle);
    })!;
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    const says = el.textContent!.trim().toLowerCase();
    return [{ kind, from: el, says, sprite, x, y, w: box.width / 2, h: box.height / 2, char: '' }];
  });
}

/** Photos fall in their frames. One that hasn't loaded yet falls as an empty frame and fills up. */
export function readPhotos(page: HTMLElement, sheet: Sheet, signal: AbortSignal): Piece[] {
  return [...page.querySelectorAll<HTMLImageElement>('.photos img')].flatMap((img): Piece[] => {
    const css = getComputedStyle(img);
    const box = img.getBoundingClientRect();
    if (!box.width) return [];
    const line = parseFloat(css.borderTopWidth);
    const [focusX, focusY] = css.objectPosition.split(' ').map(part => parseFloat(part) / 100);
    const draw = (pen: CanvasRenderingContext2D) => {
      pen.fillStyle = css.borderTopColor;
      pen.fillRect(0, 0, box.width, box.height);
      if (!img.complete || !img.naturalWidth) return;
      const w = box.width - line * 2;
      const h = box.height - line * 2;
      const fill = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const [dw, dh] = [img.naturalWidth * fill, img.naturalHeight * fill];
      pen.beginPath();
      pen.rect(line, line, w, h);
      pen.clip();
      pen.drawImage(img, line + (w - dw) * focusX, line + (h - dh) * focusY, dw, dh);
    };
    const sprite = sheet.add(box.width, box.height, draw);
    if (!sprite) return [];
    if (!img.complete) {
      img.addEventListener('load', () => sheet.redraw(sprite, draw), { signal });
      img.loading = 'eager';
    }
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    const size = { w: box.width / 2, h: box.height / 2 };
    return [{ kind: 'photo', from: img, draw, sprite, x, y, ...size, char: '' }];
  });
}

/** The little Timely mark sits between the words, so it goes with them. */
export function readMarks(page: HTMLElement, sheet: Sheet): Piece[] {
  return [...page.querySelectorAll<HTMLImageElement>('.work img')].flatMap((img): Piece[] => {
    const box = img.getBoundingClientRect();
    if (!box.width || !img.complete) return [];
    const sprite = sheet.add(box.width, box.height, pen => {
      pen.drawImage(img, 0, 0, box.width, box.height);
      pen.globalCompositeOperation = 'source-in';
      pen.fillStyle = '#000';
      pen.fillRect(0, 0, box.width, box.height);
    })!;
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    return [{ kind: 'letter', sprite, x, y, w: box.width / 2, h: box.height / 2, char: '' }];
  });
}
