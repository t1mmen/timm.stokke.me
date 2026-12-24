/** The page as the crew sees it: words to carry, lines to walk on, and where each section is. */
import { NOT_THEIRS } from './peek';
import { PIECE, upright } from '../lib/type';

export interface Word {
  range: StaticRange;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  baseline: number;
  /** Where feet go on top of it. */
  top: number;
  font: string;
  spacing: string;
  color: string;
  /** Out of its place, so it is drawn on the canvas instead. */
  loose: boolean;
  /** How far out of its place. */
  dx: number;
  dy: number;
  turn: number;
  size: number;
  /** Not on the page at all for now. */
  away: boolean;
  /** What somebody thinks it said. */
  says?: string;
  painted: boolean;
}

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export interface Ledge {
  left: number;
  right: number;
  y: number;
}
export interface Photo extends Box {
  el: HTMLImageElement;
}
export interface Section extends Box {
  name: string;
  el: HTMLElement;
}

export interface Page {
  width: number;
  height: number;
  words: Word[];
  /** From the top down. */
  ledges: Ledge[];
  photos: Photo[];
  sections: Section[];
  left: number;
  right: number;
}

const page = document.querySelector<HTMLElement>('.page')!;
/** A gap they stride over. Wider ones they jump. */
const STRIDE = 26;

export function boxOf(el: Element): Box {
  const { left, right, top, bottom } = el.getBoundingClientRect();
  return { left, right, top: top + scrollY, bottom: bottom + scrollY };
}

/**
 * Everything is in page coordinates, with the top left of the document at 0, 0. Words that were
 * there before stay the same objects, because somebody may be carrying them.
 */
export function readPage(old?: Page): Page {
  const root = document.documentElement;
  let words: Word[] = [];
  const live = document.createRange();
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text; node; node = walker.nextNode() as Text) {
    const parent = node.parentElement!;
    if (!node.data.trim() || parent.closest(NOT_THEIRS)) continue;
    if (!parent.checkVisibility({ visibilityProperty: true })) continue;
    const style = getComputedStyle(parent);
    // Somebody may have had the logo made bigger.
    const grown = Number(parent.closest<HTMLElement>('.brand')?.style.scale) || 1;
    const font = `${style.fontWeight} ${parseFloat(style.fontSize) * grown}px ${style.fontFamily}`;
    const { above, below, x: tall } = upright(font);
    for (const match of node.data.matchAll(PIECE)) {
      // Colour emoji can't be hidden by changing the colour of the text.
      if (/\p{Extended_Pictographic}/u.test(match[0])) continue;
      const place = {
        startContainer: node,
        startOffset: match.index,
        endContainer: node,
        endOffset: match.index + match[0].length,
      };
      live.setStart(node, place.startOffset);
      live.setEnd(node, place.endOffset);
      const rect = live.getBoundingClientRect();
      if (!rect.width) continue;
      const y = rect.top + scrollY;
      const baseline = y + (rect.height * above) / (above + below);
      words.push({
        range: new StaticRange(place),
        text: match[0],
        x: rect.left,
        y,
        width: rect.width,
        height: rect.height,
        baseline,
        top: baseline - tall,
        font,
        spacing: style.letterSpacing === 'normal' ? '0px' : style.letterSpacing,
        color: style.color,
        loose: false,
        dx: 0,
        dy: 0,
        turn: 0,
        size: 1,
        away: false,
        painted: false,
      });
    }
  }
  // They keep their order whatever the width.
  if (old?.words.length === words.length) {
    old.words.forEach((word, i) => {
      const { x, y, width, height, baseline, top, font, spacing, color } = words[i];
      Object.assign(word, { x, y, width, height, baseline, top, font, spacing, color });
    });
    words = old.words;
  }

  const photos = [...page.querySelectorAll<HTMLImageElement>('.photos img')].map(el => ({
    ...boxOf(el),
    el,
  }));
  const { left, right } = page.querySelector('main')!.getBoundingClientRect();
  return {
    width: root.clientWidth,
    height: root.scrollHeight,
    words,
    ledges: [...inLines(words), ...photos.map(({ left, right, top }) => ({ left, right, y: top }))]
      .filter(ledge => ledge.right - ledge.left > 12)
      .sort((a, b) => a.y - b.y),
    photos,
    sections: [...page.querySelectorAll<HTMLElement>('main > section')].map(el => ({
      ...boxOf(el),
      name: el.className,
      el,
    })),
    left,
    right,
  };
}

function inLines(words: Word[]): Ledge[] {
  const ledges: Ledge[] = [];
  for (const { top: y, x, width } of [...words].sort((a, b) => a.top - b.top || a.x - b.x)) {
    const near = ledges.find(
      line =>
        Math.abs(line.y - y) < 3.5 && x < line.right + STRIDE && x + width > line.left - STRIDE
    );
    if (!near) ledges.push({ left: x, right: x + width, y });
    else {
      near.left = Math.min(near.left, x);
      near.right = Math.max(near.right, x + width);
    }
  }
  return ledges;
}
