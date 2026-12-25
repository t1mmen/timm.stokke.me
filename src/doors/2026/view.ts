/**
 * Everything is on a screen in something else, round and round: the page is on the first desk,
 * that desk is on the wall of the control room, that wall is on the screen in the quiet room,
 * and the quiet room is the picture on the page.
 */
import { clamp } from '../../lib/math';
import { readPage, type Page } from './page';
import type { Pen } from './pen';
import { control, desk, quiet, type Rect, type Scene } from './rooms';

type Ctx = CanvasRenderingContext2D;
/** Where the corner of a window has got to, and how large it is. */
interface Place {
  x: number;
  y: number;
  s: number;
}

/** The page, and the three rooms around it. */
export const PLACES = 4;
/** About as many drawn pixels fill any window. */
const PIXELS = 288 * 180;
/** Moments drawn per second. More would look less drawn. */
const BEAT = 12;
/** Nobody can tell what is on a screen this small. */
const SPECK = 6;
/** So many of the screen's pixels to a drawn one, and it no longer matters that some get one more. */
const CRISP = 4;

/** The same drawing in every size it is needed in, so that it neither blurs nor shimmers. */
function prints(canvas: HTMLCanvasElement) {
  const sizes = new Map<number, HTMLCanvasElement>();
  const made = new Map<number, number>();
  return (version: number, scale: number) => {
    // From here on the browser may stretch it: a drawn pixel is a good few of the screen's.
    if (scale >= CRISP) return canvas;
    let times = CRISP;
    let from = canvas;
    if (scale <= 1) for (times = 1; times / 2 >= scale && times > 1 / 32;) times /= 2;
    if (times === 1) return from;
    for (let step = times > 1 ? times : 0.5; ; step /= 2) {
      let to = sizes.get(step);
      if (!to) {
        sizes.set(step, (to = document.createElement('canvas')));
        to.width = Math.ceil(canvas.width * step);
        to.height = Math.ceil(canvas.height * step);
      }
      if (made.get(step) !== version) {
        made.set(step, version);
        const ctx = to.getContext('2d')!;
        ctx.imageSmoothingEnabled = step < 1;
        ctx.clearRect(0, 0, to.width, to.height);
        ctx.drawImage(from, 0, 0, to.width, to.height);
      }
      if (step === times) return to;
      from = to;
    }
  };
}

function makeView(page: Page, w: number, h: number, dpr: number) {
  const px = Math.max(1, Math.round(Math.sqrt((w * h) / PIXELS)));
  const [vw, vh] = [Math.ceil(w / px), Math.ceil(h / px)];
  const [r, g, b] = page.ground.match(/[\d.]+/g)!.map(Number);
  const light = (r + g + b) / 765;
  const { frame } = page;
  // The frame on the page has its own shape. The room goes on for as far as it shows.
  const fit = Math.min(frame.w / w, frame.h / h) * px;
  const same = { vw, vh, wide: vw + 4, tall: vh + 4 };
  const hung = {
    vw,
    vh,
    wide: Math.max(vw, Math.ceil(frame.w / fit)) + 4,
    tall: Math.max(vh, Math.ceil(frame.h / fit)) + 4,
  };
  const rooms = [desk(same, light), control(same), quiet(hung)].map(room => ({
    room,
    behind: prints(room.behind.canvas),
    before: prints(room.before.canvas),
    beat: -1,
    /** When someone came to look, if anyone is looking. */
    since: undefined as number | undefined,
  }));

  /** How a whole window fits on a screen. */
  const inside = (at: Rect): Place => {
    const s = Math.min(at.w / w, at.h / h);
    return { x: at.x + (at.w - w * s) / 2, y: at.y + (at.h - h * s) / 2, s };
  };
  const screenOf = ({ hole }: Scene): Rect => ({
    x: w / 2 + hole.x * px,
    y: h / 2 + hole.y * px,
    w: hole.w * px,
    h: hole.h * px,
  });
  /** The screen in this place that shows the one before it, and how a window fits on it. */
  const screenIn = (place: number, scroll: number) =>
    // Read here and not above: the picture may have moved since.
    inside(place ? screenOf(rooms[place - 1].room) : { ...page.frame, y: page.frame.y - scroll });
  const onto = ({ x, y, s }: Place, at: Place): Place => ({
    x: x + at.x * s,
    y: y + at.y * s,
    s: s * at.s,
  });

  function clipped(ctx: Ctx, at: Rect, { x, y, s }: Place, round: number, paint: () => void) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + at.x * s, y + at.y * s, at.w * s, at.h * s, round * s);
    ctx.clip();
    paint();
    ctx.restore();
  }

  function print(ctx: Ctx, pen: Pen, get: ReturnType<typeof prints>, version: number, at: Place) {
    const scale = px * at.s;
    const picture = get(version, scale * dpr);
    ctx.imageSmoothingEnabled = scale * dpr < CRISP;
    ctx.imageSmoothingQuality = 'high';
    const left = at.x + (w / 2) * at.s - (pen.wide >> 1) * scale;
    const top = at.y + (h / 2) * at.s - (pen.tall >> 1) * scale;
    ctx.drawImage(picture, left, top, pen.wide * scale, pen.tall * scale);
  }

  /** What they say, in the page's own letters. */
  function speak(ctx: Ctx, index: number, at: Place, now: number) {
    const { room, since } = rooms[index];
    const said = since !== undefined && at.s > 0.3 && room.says?.(now - since);
    if (!said || !room.mouth) return;
    const size = Math.max(17, px * 4.4) * at.s;
    ctx.font = `600 ${size}px ${getComputedStyle(document.body).fontFamily}`;
    const wide = ctx.measureText(said).width + size * 1.3;
    const step = px * at.s;
    const x = at.x + (w / 2 + room.mouth.x * px) * at.s - wide / 2;
    const y = at.y + (h / 2 + room.mouth.y * px) * at.s - size * 2;
    const tall = size * 1.9;
    /** Its corners are as coarse as everything else in there. `by` is how much larger, for the edge. */
    const balloon = (by: number) => {
      ctx.fillRect(x + step - by, y - by, wide - (step - by) * 2, tall + by * 2);
      ctx.fillRect(x - by, y + step - by, wide + by * 2, tall - (step - by) * 2);
      for (let i = 0; i < 4; i++)
        ctx.fillRect(
          x + wide - step * (9 - i) - by,
          y + tall + i * step - 0.5,
          step * (4 - i) + by * 2,
          step + by
        );
    };
    ctx.fillStyle = '#17131a';
    balloon(step);
    ctx.fillStyle = '#fff';
    balloon(0);
    ctx.fillStyle = '#17131a';
    ctx.fillText(said, x + size * 0.65, y + size * 1.27);
  }

  // The page as it looks at its own size. Smaller than that it is a picture like the others.
  const sheet = document.createElement('canvas');
  sheet.width = Math.round(w * dpr);
  sheet.height = Math.round(h * dpr);
  const sheets = prints(sheet);
  const onSheet = sheet.getContext('2d', { alpha: false })!;
  let sheetsMade = 0;
  /** When it was last written, and how far the page was scrolled then. */
  let [writtenAt, writtenFor] = [-Infinity, 0];

  function write(ctx: Ctx, at: Place, scroll: number, now: number) {
    const plain = ctx.getTransform();
    const hangRoom = (hangs: Rect) => {
      ctx.save();
      ctx.setTransform(plain);
      const shown = { ...hangs, y: hangs.y - scroll };
      // Up close the corners are square, or the page would show in the corners of the window.
      const round = page.round * clamp(2.2 - at.s * 1.2);
      clipped(ctx, shown, at, round, () => paint(ctx, 3, onto(at, inside(shown)), scroll, now));
      ctx.restore();
    };
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(at.s, at.s);
    // The room is still a room when it fills the window. There is no button in the middle of one.
    const filled = at.s * inside(frame).s;
    page.paint(ctx, scroll, w, h, hangRoom, clamp((1 - filled) * 6 - 0.3));
    ctx.restore();
  }

  function paintPage(ctx: Ctx, at: Place, scroll: number, now: number) {
    if (at.s > 1) return write(ctx, at, scroll, now);
    // In the picture on the page it is a speck of light, and that needn't be up to date.
    const age = at.s < 0.05 ? 1 : 1 / BEAT;
    if (now - writtenAt > age || scroll !== writtenFor) {
      // Noted before it is written, because it is in the picture on itself.
      [writtenAt, writtenFor] = [now, scroll];
      onSheet.setTransform(dpr, 0, 0, dpr, 0, 0);
      write(onSheet, { x: 0, y: 0, s: 1 }, scroll, now);
      sheetsMade++;
    }
    ctx.imageSmoothingEnabled = at.s < 1;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sheets(sheetsMade, at.s), at.x, at.y, w * at.s, h * at.s);
  }

  /** One place and all that is on the screens in it. `near` is for what stands closer by. */
  function paint(ctx: Ctx, place: number, at: Place, scroll: number, now: number, near = at) {
    if (place === 0) return paintPage(ctx, at, scroll, now);
    const it = rooms[place - 1];
    const { room } = it;
    // Never all rooms in the same frame.
    const beat = Math.floor(now * BEAT + place / PLACES);
    if (it.beat !== beat && at.s * w > 40) {
      it.beat = beat;
      room.paint({ time: now, seen: it.since === undefined ? -1 : now - it.since });
    }
    print(ctx, room.behind, it.behind, room.drawn, at);
    const glass = screenOf(room);
    if (glass.w * at.s > SPECK)
      clipped(ctx, glass, at, 0, () => paint(ctx, place - 1, onto(at, inside(glass)), scroll, now));
    if (near.s < 40) print(ctx, room.before, it.before, room.drawn, near);
    speak(ctx, place - 1, near, now);
  }

  return {
    page,
    w,
    h,
    dpr,
    /** The page has been read again. */
    renew(anew: Page) {
      Object.assign(page, anew);
      writtenAt = -Infinity;
    },
    /** The picture on the page, at the top left. */
    hang(ctx: Ctx, scroll: number, now: number) {
      paint(ctx, 3, inside({ ...frame, x: 0, y: 0 }), scroll, now);
    },
    /** What fills the window `out` places away from the page. Halfway, one is on a screen in the next. */
    show(ctx: Ctx, out: number, scroll: number, now: number) {
      const child = Math.floor(out);
      const far = out - child;
      const parent = (child + 1) % PLACES;
      if (!far) return paint(ctx, child, { x: 0, y: 0, s: 1 }, scroll, now);
      const { x, y, s } = screenIn(parent, scroll);
      // Straight back from the one point that stays where it is, each step so many times smaller.
      const eye = { x: x / (1 - s), y: y / (1 - s) };
      const from = (scale: number): Place => ({
        x: eye.x * (1 - scale),
        y: eye.y * (1 - scale),
        s: scale,
      });
      const scale = (1 / s) ** (1 - far);
      // Whoever sits in front of the screen comes into view from behind you.
      const nearer = (1 - s) / Math.max(1e-6, 1 / scale - s);
      paint(ctx, parent, from(scale), scroll, now, parent ? from(nearer) : undefined);
    },
    /** How many times smaller the place gets on the way to the next. */
    ratio: (place: number, scroll: number) => 1 / screenIn((place + 1) % PLACES, scroll).s,
    /** Someone is looking into a room now, or no longer. */
    visit(place: number, since?: number) {
      const it = rooms[place - 1];
      if (it) Object.assign(it, { since, beat: -1 });
    },
  };
}
export type View = ReturnType<typeof makeView>;

let last: { view: View; key: string } | undefined;
/** Reads the page anew every time. The rooms are only built again for another window. */
export function openView(): View {
  const page = readPage();
  // Up to its scroll bar, and down to where the time strip ends.
  const w = document.documentElement.clientWidth;
  const h = Math.round(document.querySelector('.strip')!.getBoundingClientRect().bottom);
  const { frame, ground } = page;
  const key = [w, h, devicePixelRatio, frame.w, frame.h, ground].join();
  if (last?.key === key) last.view.renew(page);
  else last = { key, view: makeView(page, w, h, devicePixelRatio) };
  return last.view;
}
