/**
 * Pictures of the pieces, for the canyon. Each is measured where it stands on the
 * page and drawn again line by line, so the words, type and breaks are the page's own.
 */
import type { Piece } from './pieces';

type Pen = CanvasRenderingContext2D;
export interface Shot {
  w: number;
  h: number;
  /** Canvas pixels for each pixel of the page. */
  scale: number;
  paint(pen: Pen): void;
  /** Pictures that have to arrive before it is complete. */
  waits: Promise<unknown>[];
}

const seen = (color: string) => color !== 'transparent' && !/, 0\)$|\/ 0\)$/.test(color);
const url = (image: string) => image.match(/url\("(.+?)"\)/)?.[1];

function box(pen: Pen, x: number, y: number, w: number, h: number, r: number, color: string) {
  pen.fillStyle = color;
  pen.beginPath();
  pen.roundRect(x, y, w, h, Math.max(0, r));
  pen.fill();
}

/** The icons are one path each, upside down, as Font Awesome had them. */
async function icon(from: string) {
  const text = await (await fetch(from)).text();
  const [x, y, w, h] = text
    .match(/viewBox="([^"]+)"/)![1]
    .split(' ')
    .map(Number);
  const path = new Path2D(text.match(/ d="([^"]+)"/)![1]);
  return (pen: Pen, left: number, top: number, size: number) => {
    const k = size / Math.max(w, h);
    pen.save();
    pen.translate(left, top);
    pen.scale(k, k);
    pen.translate(-x, -y);
    pen.scale(1, -1);
    pen.fillStyle = '#fff';
    pen.fill(path);
    pen.restore();
  };
}
const picture = async (src: string) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
};

/** The words in an element, one run for each line of each stretch of text. */
function words(el: Element, left: number, top: number) {
  const runs: { text: string; x: number; y: number; font: string; color: string }[] = [];
  const measure = document.createElement('canvas').getContext('2d')!;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walk.nextNode()) {
    const node = walk.currentNode as Text;
    const parent = node.parentElement!;
    if (parent.closest('.tag, .spelled, .spoken')) continue;
    const style = getComputedStyle(parent);
    const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    measure.font = font;
    const size = measure.measureText('x');
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = size;
    let line: (typeof runs)[number] | undefined;
    let row = NaN;
    // A line can also break after a hyphen.
    for (const word of node.data.matchAll(/(?:[^\s-]*-|[^\s-]+)\s*/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].trimEnd().length);
      const at = range.getClientRects()[0];
      if (!at?.width) continue;
      const text = style.textTransform === 'uppercase' ? word[0].toUpperCase() : word[0];
      if (line && Math.abs(at.top - row) < 3) {
        line.text += text.replace(/\s+/g, ' ');
        continue;
      }
      row = at.top;
      line = {
        text: text.replace(/\s+/g, ' '),
        x: at.left - left,
        y: at.top - top + (at.height - up - down) / 2 + up,
        font,
        color: style.color,
      };
      runs.push(line);
    }
  }
  return (pen: Pen) => {
    pen.textBaseline = 'alphabetic';
    for (const { text, x, y, font, color } of runs) {
      pen.font = font;
      pen.fillStyle = color;
      pen.fillText(text, x, y);
    }
  };
}

/** Painted boxes, borders and all. */
function boxes(el: HTMLElement, left: number, top: number) {
  const list = [el, ...el.querySelectorAll<HTMLElement>('*')].flatMap(one => {
    const style = getComputedStyle(one);
    const at = one.getBoundingClientRect();
    if (!at.width || one.matches('.tag, img, figcaption')) return [];
    const [t, r, b, l] = ['Top', 'Right', 'Bottom', 'Left'].map(side =>
      parseFloat(style[`border${side}Width` as 'borderTopWidth'])
    );
    const edge = seen(style.borderTopColor) && t + b > 0 ? style.borderBottomColor : '';
    const fill = seen(style.backgroundColor) ? style.backgroundColor : '';
    if (!edge && !fill) return [];
    const round = parseFloat(style.borderTopLeftRadius) || 0;
    return [
      {
        x: at.left - left,
        y: at.top - top,
        w: at.width,
        h: at.height,
        t,
        r,
        b,
        l,
        edge,
        fill,
        round,
      },
    ];
  });
  return (pen: Pen) => {
    for (const { x, y, w, h, t, r, b, l, edge, fill, round } of list) {
      if (!fill) continue;
      if (edge) box(pen, x, y, w, h, round, edge);
      box(pen, x + l, y + t, w - l - r, h - t - b, edge ? round - 1 : round, fill);
    }
  };
}

export function shoot(p: Piece, loose: boolean): Shot {
  const { el, kind, about } = p;
  const waits: Promise<unknown>[] = [];
  const steps: ((pen: Pen) => void)[] = [];
  let { w, h } = p;
  let scale = Math.min(3, Math.max(2, 620 / w));
  const wait = <T>(coming: Promise<T>, then: (pen: Pen, thing: T) => void) => {
    let thing: T | undefined;
    waits.push(coming.then(it => (thing = it)).catch(() => {}));
    steps.push(pen => thing !== undefined && then(pen, thing));
  };

  if (kind === 'face') {
    wait(picture(url(getComputedStyle(el, '::before').backgroundImage)!), (pen, image) => {
      pen.beginPath();
      pen.arc(w / 2, h / 2, w / 2, 0, 7);
      pen.clip();
      pen.drawImage(image, 0, 0, w, h);
    });
  } else if (kind === 'letter') {
    const style = getComputedStyle(el);
    const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const letter = el.textContent!.toUpperCase();
    steps.push(pen => {
      pen.font = font;
      pen.fillStyle = '#fff';
      pen.textBaseline = 'alphabetic';
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = pen.measureText(letter);
      pen.fillText(letter, 0, (h - up - down) / 2 + up);
    });
  } else {
    const slip = loose ? el.querySelector<HTMLElement>('.slip') : null;
    const from = slip ?? el;
    const at = from.getBoundingClientRect();
    // The green ones have some green around them.
    const spare = about === 'skills' && kind === 'card' ? 24 : 0;
    const [left, top] = [at.left - spare, at.top - spare];
    [w, h] = [at.width + spare * 2, at.height + spare * 2];
    scale = Math.min(3, Math.max(2, 620 / w));
    if (spare) steps.push(pen => box(pen, 0, 0, w, h, 0, '#2ecc40'));
    steps.push(boxes(from, left, top));

    if (kind === 'head') {
      const style = getComputedStyle(el);
      const over = getComputedStyle(el, '::before');
      const words = over.content.match(/^"(.+?)"/)?.[1];
      const line = parseFloat(style.borderBottomWidth);
      const { borderBottomColor } = style;
      const font = `${over.fontWeight} ${over.fontSize} ${over.fontFamily}`;
      const { color, lineHeight } = over;
      steps.push(pen => {
        box(pen, 0, h - line, w, line, 0, borderBottomColor);
        if (!words) return;
        pen.font = font;
        pen.fillStyle = color;
        pen.textBaseline = 'middle';
        pen.fillText(words.toUpperCase(), 0, parseFloat(lineHeight) * 0.54);
      });
    }

    const photo = el.querySelector<HTMLImageElement>('figure > img');
    if (photo) {
      const caption = el.querySelector('figcaption')!.getBoundingClientRect();
      const style = getComputedStyle(photo);
      const [fx, fy] = style.objectPosition.split(' ').map(n => parseFloat(n) / 100);
      const small = matchMedia('(max-width: 56rem)').matches;
      const last = p.i === p.n - 1;
      scale = last ? Math.min(4, 1300 / w) : Math.min(3, 760 / w);
      // The one you fly into has to be sharp. The others are fine as the page has them.
      const sizes = photo.srcset
        .split(', ')
        .map(one => one.split(' '))
        .map(([src, size]) => [src, parseInt(size)] as const);
      const source = sizes.find(([, size]) => size >= (last ? 900 : 480))?.[0] ?? photo.src;
      const ch = caption.height;
      steps.push(pen => {
        box(pen, 0, 0, w, h, 5, '#ddd');
        const dot = small ? [14, 15, 12, 5] : [17, 21, ch / 2, 7];
        ['#ff4136', '#ffdc00', '#2ecc40'].forEach((color, i) => {
          pen.fillStyle = color;
          pen.beginPath();
          pen.arc(dot[0] + i * dot[1], dot[2], dot[3], 0, 7);
          pen.fill();
        });
        if (small) box(pen, 7, 22, w - 14, ch - 29, 0, '#fff');
        else box(pen, 74, 7, w - 81, ch - 14, 0, '#fff');
      });
      wait(picture(source), (pen, image) => {
        const [bw, bh] = [w - 14, h - ch - 7];
        const k = Math.max(bw / image.width, bh / image.height);
        const [sw, sh] = [bw / k, bh / k];
        pen.imageSmoothingQuality = 'high';
        pen.drawImage(
          image,
          (image.width - sw) * fx,
          (image.height - sh) * fy,
          sw,
          sh,
          7,
          ch,
          bw,
          bh
        );
      });
    }

    // Icons and the little clock are masks and pictures on the page.
    const title = about === 'skills' ? el.querySelector('h3') : null;
    const link = about === 'contact' ? el.querySelector('a') : null;
    const holder = title ?? link;
    if (holder && kind === 'card') {
      const style = getComputedStyle(holder, '::before');
      const mask = url(style.maskImage || style.webkitMaskImage);
      const size = parseFloat(style.width);
      const where = holder.getBoundingClientRect();
      const x = title ? where.left - left : where.left - left + (where.width - size) / 2;
      const y = where.top - top + (title ? 0 : 15);
      if (mask) wait(icon(mask), (pen, draw) => draw(pen, x, y, size));
    }
    const small = kind === 'text' ? from.querySelector('img') : null;
    if (small) {
      const where = small.getBoundingClientRect();
      wait(picture(small.src), (pen, image) =>
        pen.drawImage(image, where.left - left, where.top - top, where.width, where.height)
      );
    }
    steps.push(words(from, left, top));
  }
  return { w, h, scale, waits, paint: pen => steps.forEach(step => step(pen)) };
}

export function develop({ w, h, scale, paint }: Shot) {
  const sheet = document.createElement('canvas');
  // A clear edge all round keeps the cut clean when it is seen from the side.
  sheet.width = Math.max(1, Math.ceil(w * scale));
  sheet.height = Math.max(1, Math.ceil(h * scale));
  // It is only going to be read, so it may as well be made where it can be.
  const pen = sheet.getContext('2d', { willReadFrequently: true })!;
  pen.scale(scale, scale);
  paint(pen);
  return sheet;
}
