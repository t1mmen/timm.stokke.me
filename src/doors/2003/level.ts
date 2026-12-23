/**
 * The page, read as ground. Every word is measured where it really is, so any
 * text at any width is a level.
 */

export interface Word {
  range: StaticRange;
  text: string;
  /** Left edge of every letter, from the left edge of the word. */
  at: Float32Array;
  x: number;
  y: number;
  width: number;
  height: number;
  baseline: number;
  font: string;
  color: string;
  link: boolean;
  spring: boolean;
  /** How far it hangs under his weight. */
  dip: number;
  speed: number;
  /** Letters that are somewhere else, as bits. Its full stops are. */
  gone: number;
  /** The bits that are full stops. */
  stops: number;
  shown: boolean;
}

/** Something to stand on. Everything is solid from above only. */
export interface Ledge {
  left: number;
  right: number;
  y: number;
  /** The words it is made of, left to right. */
  words: Word[];
}

export interface Dot {
  range: StaticRange;
  x: number;
  y: number;
  size: number;
  /** Place in the tail behind him, or -1 while it is still in its sentence. */
  place: number;
  /** When it woke, then when it was fetched. */
  since: number;
}

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** A photo hangs on a nail, so it can be knocked. */
export interface Picture extends Box {
  el: HTMLImageElement;
}

export interface Level {
  width: number;
  height: number;
  words: Word[];
  ledges: Ledge[];
  photos: Picture[];
  dots: Dot[];
  /** Where Indy sleeps. */
  bed?: Box;
  /** The way the graph at the bottom rises and falls, one height per pixel across. */
  hills: Float32Array;
  summit: number;
  /** Where the text is, across. */
  left: number;
  right: number;
  /** The last line of the page. Under it there are only the hills. */
  foot: number;
  /** The i he is, in what the button says. */
  letter: { word: Word; index: number };
}

const page = document.querySelector<HTMLElement>('.page')!;
/** The browser may break a line after these. */
const PIECE = /[^\s\-/]+[-/]?|[-/]/g;

const uprights = new Map<string, { above: number; below: number; x: number }>();
let ruler: CanvasRenderingContext2D;
function upright(font: string) {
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

/** Everything is in page coordinates, with the top left of the document at 0, 0. */
export function readLevel(old?: Level): Level {
  const root = document.documentElement;
  const width = root.clientWidth;
  const height = root.scrollHeight;
  const words: Word[] = [];
  const dots: Dot[] = [];
  const live = document.createRange();
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);

  for (let node = walker.nextNode() as Text; node; node = walker.nextNode() as Text) {
    const parent = node.parentElement!;
    if (!node.data.trim() || !parent.checkVisibility?.({ visibilityProperty: true })) continue;
    const style = getComputedStyle(parent);
    const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const { above, below } = upright(font);
    const upper = style.textTransform === 'uppercase';
    const link = !!parent.closest('a, button, summary');
    for (const match of node.data.matchAll(PIECE)) {
      const start = match.index;
      const end = start + match[0].length;
      live.setStart(node, start);
      live.setEnd(node, end);
      const rect = live.getBoundingClientRect();
      // Hidden by indenting it out of the window, as was the custom.
      if (!rect.width || rect.right < 0) continue;
      const y = rect.top + scrollY;
      const baseline = y + (rect.height * above) / (above + below);
      const at = new Float32Array(match[0].length + 1);
      let stops = 0;
      for (let i = 0; i < match[0].length; i++) {
        live.setStart(node, start + i);
        live.setEnd(node, start + i + 1);
        const letter = live.getBoundingClientRect();
        at[i] = letter.left - rect.left;
        if (match[0][i] !== '.' || link) continue;
        stops |= 1 << i;
        dots.push({
          range: new StaticRange({
            startContainer: node,
            startOffset: start + i,
            endContainer: node,
            endOffset: start + i + 1,
          }),
          x: letter.left + letter.width / 2,
          y: baseline,
          size: parseFloat(style.fontSize),
          place: -1,
          since: 0,
        });
      }
      at[match[0].length] = rect.width;
      words.push({
        range: new StaticRange({
          startContainer: node,
          startOffset: start,
          endContainer: node,
          endOffset: end,
        }),
        text: upper ? match[0].toUpperCase() : match[0],
        at,
        x: rect.left,
        y,
        width: rect.width,
        height: rect.height,
        baseline,
        font,
        color: style.color,
        link,
        spring: /\p{Extended_Pictographic}/u.test(match[0]),
        dip: 0,
        speed: 0,
        gone: stops,
        stops,
        shown: true,
      });
    }
  }
  // The words keep their order whatever the width, and so do the dots.
  dots.forEach((dot, i) => {
    dot.place = old?.dots[i]?.place ?? -1;
    dot.since = old?.dots[i]?.since ?? Infinity;
  });

  const door = words.find(
    word => word.text.includes('i') && word.range.startContainer.parentElement?.closest('.door')
  )!;
  const photos = [...page.querySelectorAll<HTMLImageElement>('.photos img')].map(el => {
    // Where it hung before he knocked it.
    const { left, top } = boxOf(el.parentElement!);
    return { left, top, right: left + el.offsetWidth, bottom: top + el.offsetHeight, el };
  });
  const { hills, summit } = readHills(width, height);
  const { left, right } = page.querySelector('main')!.getBoundingClientRect();
  const ledges = [...inLines(words), ...lettering(), ...photos.map(shelf)]
    .map(ledge => toTheSide(ledge, width))
    .sort((a, b) => a.y - b.y);
  return {
    width,
    height,
    words,
    ledges,
    photos,
    dots,
    bed: photos.find(({ el }) => /French bulldog/.test(el.alt)),
    hills,
    summit,
    left,
    right,
    foot: ledges.at(-1)!.y,
    letter: { word: door, index: door.text.indexOf('i') },
  };
}

function boxOf(el: Element): Box {
  const { left, right, top, bottom } = el.getBoundingClientRect();
  return { left, right, top: top + scrollY, bottom: bottom + scrollY };
}
const shelf = ({ left, right, top }: Box): Ledge => ({ left, right, y: top, words: [] });

/** Between a line and the side of the window there may be too little room to fall, but enough to miss it. */
const SLIVER = 30;
const toTheSide = (ledge: Ledge, width: number): Ledge => ({
  ...ledge,
  left: ledge.left < SLIVER ? 0 : ledge.left,
  right: ledge.right > width - SLIVER ? width : ledge.right,
});

/** A gap he strides over. Wider ones he has to jump. */
const STRIDE = 26;

function inLines(words: Word[]): Ledge[] {
  const ledges: Ledge[] = [];
  for (const word of [...words].sort((a, b) => a.baseline - b.baseline || a.x - b.x)) {
    const y = word.baseline - upright(word.font).x;
    const near = ledges.find(
      line =>
        Math.abs(line.y - y) < 3.5 &&
        word.x < line.right + STRIDE &&
        word.x + word.width > line.left - STRIDE
    );
    if (!near) {
      ledges.push({ left: word.x, right: word.x + word.width, y, words: [word] });
      continue;
    }
    near.left = Math.min(near.left, word.x);
    near.right = Math.max(near.right, word.x + word.width);
    near.words.push(word);
  }
  for (const { words } of ledges) words.sort((a, b) => a.x - b.x);
  return ledges;
}

/** The lettering on the banner, which is a picture. On a phone there is no room above it. */
function lettering(): Ledge[] {
  const { right, top, bottom } = boxOf(page.querySelector('.brand')!);
  return bottom - top < 120 ? [] : [{ left: right - 390, right, y: top + 57, words: [] }];
}

/** The line at the bottom of the page is the last bit of ground. */
function readHills(width: number, height: number) {
  const strip = document.querySelector('.strip')!.getBoundingClientRect();
  const svg = document.querySelector('.plot svg')!.getBoundingClientRect();
  const trace = document.querySelector<SVGPathElement>('.plot .trace')!;
  const [, , across, tall] = trace.ownerSVGElement!.getAttribute('viewBox')!.split(' ').map(Number);
  // On a phone lying down there is only the edge of the strip.
  const seen = svg.height > 20;
  // As it lies when the page is scrolled all the way down.
  const lift = height - innerHeight;
  const flat = (seen ? svg.bottom : strip.top) + lift;
  const raw = new Float32Array(width + 1).fill(flat);
  if (seen) {
    let [x0, y0] = [0, 0];
    for (const [, px, py] of trace.getAttribute('d')!.matchAll(/([\d.]+) ([\d.]+)/g)) {
      const x1 = svg.left + (Number(px) / across) * svg.width;
      const y1 = svg.top + lift + (Number(py) / tall) * svg.height;
      for (let x = Math.ceil(x0); x0 && x <= x1; x++)
        raw[x] = Math.min(raw[x], y0 + ((y1 - y0) * (x - x0)) / (x1 - x0));
      [x0, y0] = [x1, y1];
    }
  }
  // Feet are wider than a month: rest on the highest point under the sole, then round it off.
  const sole = raw.map((_, x) => {
    let top = Infinity;
    for (let k = -4; k <= 4; k++) top = Math.min(top, raw[x + k] ?? Infinity);
    return top;
  });
  const hills = sole.map((_, x) => {
    let sum = 0;
    for (let k = -5; k <= 5; k++) sum += sole[Math.min(width, Math.max(0, x + k))];
    return sum / 11;
  });
  let summit = width - 1;
  const from = Math.floor(width * 0.9);
  for (let x = from; x < Math.min(width, svg.right - 10); x++)
    if (summit > width - 2 || hills[x] <= hills[summit]) summit = x;
  return { hills, summit };
}
