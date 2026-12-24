/**
 * The front page once more, on a canvas, and so exact that nobody sees one take the other's
 * place. Everything is read from where the browser has put it.
 */
import { NOT_THEIRS, peek } from '../../crew/peek';
import { PIECE, upright } from '../../lib/type';
import type { Rect } from './rooms';

type Ctx = CanvasRenderingContext2D;
interface Mark {
  top: number;
  bottom: number;
  paint(ctx: Ctx): void;
}
export interface Page {
  /** What the marks are painted on. */
  ground: string;
  /** Where the picture hangs, from the top of the page. */
  frame: Rect;
  /** How round its corners are. */
  round: number;
  height: number;
  /**
   * Draws what a window of this size shows when it is scrolled this far. `room` fills the
   * picture, and the button on it is as visible as `button` says, 0…1.
   */
  paint(
    ctx: Ctx,
    scroll: number,
    w: number,
    h: number,
    room: (frame: Rect) => void,
    button?: number
  ): void;
}

const px = parseFloat;
const ruler = document.createElement('canvas').getContext('2d')!;
const snap = (n: number) => Math.round(n * devicePixelRatio) / devicePixelRatio;
const fontOf = ({ fontWeight, fontSize, fontFamily }: CSSStyleDeclaration, size = fontSize) =>
  `${fontWeight} ${size} ${fontFamily}`;
/** Above and below the baseline, as the page has it. A canvas rounds small sizes in its own way. */
function reach(style: CSSStyleDeclaration) {
  const { above, below } = upright(fontOf(style, '1000px'));
  const size = px(style.fontSize) / 1000;
  return [snap(above * size), snap(below * size)];
}
const isSeen = (color: string) => !/^transparent$|[,/] ?0\)$/.test(color);

export const PICTURE = '.charge canvas';

/**
 * `up` is how far the page is scrolled, or 0 for what never moves. Returns how many marks come
 * before the picture: the rest, like its button, may lie on it.
 */
function read(root: Element, up: number, marks: Mark[]) {
  const line = document.createRange();
  const add = (y: number, h: number, paint: Mark['paint']) =>
    marks.push({ top: y - 4, bottom: y + h + 4, paint });

  /** `places` is where each letter stands, for when the canvas would put them elsewhere. */
  function say(
    text: string,
    x: number,
    baseline: number,
    style: CSSStyleDeclaration,
    wide?: number,
    places?: () => DOMRect[],
    isTheirs = false
  ) {
    const font = fontOf(style);
    const { color, letterSpacing } = style;
    const spacing = letterSpacing === 'normal' ? '0px' : letterSpacing;
    ruler.font = font;
    ruler.letterSpacing = spacing;
    // Not emoji, which are one sign and not as many as they are long.
    const isOff =
      wide !== undefined &&
      /^[\0-\u2bff]+$/.test(text) &&
      Math.abs(ruler.measureText(text).width - wide) > 0.25;
    const spots =
      isOff &&
      places!().map(({ left, width }, i) => left + (width - ruler.measureText(text[i]).width) / 2);
    add(baseline - px(style.fontSize), px(style.fontSize) * 1.4, ctx => {
      ctx.font = font;
      ctx.letterSpacing = spacing;
      ctx.fillStyle = (isTheirs && peek.ink) || color;
      if (spots) spots.forEach((spot, i) => ctx.fillText(text[i], spot, baseline));
      else ctx.fillText(text, x, baseline);
    });
  }

  function words(node: Text, style: CSSStyleDeclaration) {
    const [above] = reach(style);
    const base = ({ top }: DOMRect) => snap(top + up + above);
    const parent = node.parentElement!;
    // Only the page gets painted, not the time strip.
    const isTheirs = root.matches('.page') && !parent.closest(NOT_THEIRS);
    const link = parent.closest('a, button');
    const decorated = link && getComputedStyle(link);
    if (decorated?.textDecorationLine === 'underline' && isSeen(decorated.textDecorationColor)) {
      line.selectNodeContents(node);
      for (const rect of line.getClientRects()) {
        const y = snap(
          base(rect) + (px(decorated.textUnderlineOffset) || px(style.fontSize) * 0.1)
        );
        const { textDecorationColor: color, textDecorationThickness: thick } = decorated;
        add(y, 2, ctx => {
          ctx.fillStyle = color;
          ctx.fillRect(rect.left, y, rect.width, px(thick) || 1);
        });
      }
    }
    for (const { 0: text, index } of node.data.matchAll(PIECE)) {
      line.setStart(node, index);
      line.setEnd(node, index + text.length);
      const rect = line.getBoundingClientRect();
      if (!rect.width) continue;
      const letters = () =>
        Array.from(text, (_, i) => {
          line.setStart(node, index + i);
          line.setEnd(node, index + i + 1);
          return line.getBoundingClientRect();
        });
      say(text, rect.left, base(rect), style, rect.width, letters, isTheirs);
    }
  }

  function box(el: Element, style: CSSStyleDeclaration) {
    // The browser puts the edges of a box on whole pixels.
    const at = el.getBoundingClientRect();
    const [left, y] = [snap(at.left), snap(at.top + up)];
    const [width, height] = [snap(at.right) - left, snap(at.bottom + up) - y];
    const round = Math.min(px(style.borderTopLeftRadius) || 0, height / 2);
    const shape = (ctx: Ctx, inset = 0) =>
      ctx.roundRect(
        left + inset,
        y + inset,
        width - inset * 2,
        height - inset * 2,
        Math.max(0, round - inset)
      );
    const { backgroundColor, borderTopColor, boxShadow } = style;
    if (isSeen(backgroundColor))
      add(y, height, ctx => {
        ctx.fillStyle = backgroundColor;
        ctx.beginPath();
        shape(ctx);
        ctx.fill();
      });
    const edge = px(style.borderTopWidth);
    const [, ring, thin] = boxShadow.match(/^(.+?) 0px 0px 0px (.+)px inset$/) ?? [];
    if (ring)
      add(y, height, ctx => {
        ctx.fillStyle = ring;
        ctx.beginPath();
        shape(ctx);
        shape(ctx, +thin);
        ctx.fill('evenodd');
      });
    else if (edge && isSeen(borderTopColor))
      add(y, height, ctx => {
        ctx.fillStyle = borderTopColor;
        ctx.fillRect(left, y, width, edge);
      });

    if (el instanceof HTMLImageElement) {
      const [fx, fy] = style.objectPosition.split(' ').map(n => px(n) / 100);
      add(y, height, ctx => {
        if (!el.complete || !el.naturalWidth) return;
        // As `cover` cuts it.
        const by = Math.max(width / el.naturalWidth, height / el.naturalHeight);
        const [w, h] = [el.naturalWidth * by, el.naturalHeight * by];
        ctx.save();
        ctx.beginPath();
        shape(ctx);
        ctx.clip();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(el, left - (w - width) * fx, y - (h - height) * fy, w, h);
        ctx.restore();
      });
    }
    const { stroke } = style;
    if (el instanceof SVGPathElement && isSeen(stroke) && stroke !== 'none') {
      const { a, d, e, f } = el.getScreenCTM()!;
      const path = new Path2D();
      path.addPath(new Path2D(el.getAttribute('d')!), new DOMMatrix([a, 0, 0, d, e, f + up]));
      const thick = px(style.strokeWidth);
      add(y, height, ctx => {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = thick;
        ctx.lineJoin = 'round';
        ctx.stroke(path);
      });
    }
    if (el.matches('summary'))
      add(y, height, ctx => {
        const [size, middle] = [px(style.fontSize), y + height / 2];
        ctx.fillStyle = style.color;
        ctx.beginPath();
        ctx.moveTo(left, middle - size * 0.33);
        ctx.lineTo(left + size * 0.57, middle);
        ctx.lineTo(left, middle + size * 0.33);
        ctx.fill();
      });
    if (el instanceof HTMLInputElement) {
      const text = el.value || el.placeholder;
      const look = el.value ? style : getComputedStyle(el, '::placeholder');
      const [above, below] = reach(style);
      say(text, left + edge + px(style.paddingLeft), y + (height + above - below) / 2, look);
    }
    // What the design says without the page: the zucchini's line.
    const said = getComputedStyle(el, '::before');
    const [, quote] = said.content.match(/^"(.+?)"/) ?? [];
    if (quote && said.position === 'absolute' && said.opacity === '1') {
      const [above, below] = reach(said);
      const high = px(said.height);
      say(quote, left + px(said.left), y + px(said.top) + (high + above - below) / 2, said);
    }
  }

  const walk = document.createTreeWalker(
    root,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    node =>
      node instanceof Element &&
      !node.checkVisibility({ visibilityProperty: true, opacityProperty: true })
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT
  );
  let hung = 0;
  for (let node: Node | null = root; node; node = walk.nextNode())
    if (node instanceof HTMLCanvasElement) {
      if (node.matches(PICTURE)) hung = marks.length;
    } else if (node instanceof Element) box(node, getComputedStyle(node));
    else if (node.nodeValue!.trim()) words(node as Text, getComputedStyle(node.parentElement!));
  return hung;
}

export function readPage(): Page {
  const root = document.documentElement;
  const up = scrollY;
  const page: Mark[] = [];
  const fixed: Mark[] = [];
  const hung = read(document.querySelector('.page')!, up, page);
  read(document.querySelector('.strip')!, 0, fixed);
  // The red marker is all pseudo-elements.
  const marker = document.querySelector('.marker')!;
  const at = marker.getBoundingClientRect();
  const x = at.left + at.width / 2;
  const red = getComputedStyle(marker, '::before').backgroundColor;
  if (at.height && getComputedStyle(marker).visibility === 'visible')
    fixed.push({
      top: at.top,
      bottom: at.bottom,
      paint(ctx) {
        ctx.fillStyle = red;
        ctx.fillRect(x - 1, at.top, 2, at.height);
        ctx.beginPath();
        ctx.moveTo(x, at.bottom);
        ctx.lineTo(x + 7, at.bottom + 11);
        ctx.lineTo(x - 7, at.bottom + 11);
        ctx.fill();
      },
    });
  const picture = document.querySelector(PICTURE)!;
  const hangs = picture.getBoundingClientRect();
  const [x0, y0] = [snap(hangs.left), snap(hangs.top + up)];
  const frame = { x: x0, y: y0, w: snap(hangs.right) - x0, h: snap(hangs.bottom + up) - y0 };
  const ground = getComputedStyle(root).backgroundColor;
  return {
    ground,
    frame,
    round: px(getComputedStyle(picture).borderTopLeftRadius),
    height: root.scrollHeight,
    paint(ctx, scroll, w, h, room, button = 1) {
      ctx.fillStyle = ground;
      // A little over the edge: a screen may be a hair wider than the window.
      ctx.fillRect(-w * 0.05, -h * 0.05, w * 1.1, h * 1.1);
      ctx.save();
      ctx.translate(0, -scroll);
      const show = (marks: Mark[]) => {
        for (const mark of marks)
          if (mark.bottom > scroll && mark.top < scroll + h) mark.paint(ctx);
      };
      show(page.slice(0, hung));
      if (frame.y + frame.h > scroll && frame.y < scroll + h) room(frame);
      const isOnIt = (mark: Mark) => mark.bottom < frame.y + frame.h;
      ctx.globalAlpha = button;
      if (button) show(page.slice(hung).filter(isOnIt));
      ctx.globalAlpha = 1;
      show(page.slice(hung).filter(mark => !isOnIt(mark)));
      peek.draw?.(ctx);
      ctx.restore();
      ctx.letterSpacing = '0px';
      for (const mark of fixed) mark.paint(ctx);
    },
  };
}
