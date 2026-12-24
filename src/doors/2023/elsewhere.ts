/**
 * The other end picks up. The zucchini is still in your hand in the year you
 * dialled, only made the way things were made then. It says one line and hangs up.
 */
import { NOW, type EraId } from '../../data/eras';
import { bend, keyAt, WIDTH, type Build, type Handset } from './handset';
import { operator } from './operator';
import css from './elsewhere.css?inline';
import { KEYS, type Sound } from './sound';

type Pen = CanvasRenderingContext2D;

/** Everything about the call that has to survive leaving 2023. */
export interface Call {
  year: string;
  sound: Sound;
  /** Lets go of the line. */
  over(): void;
  muted: boolean;
  calm: boolean;
  /** The handset as it was last seen, upright, and where it was. */
  picture: HTMLCanvasElement;
  build: Build;
  /** Pixels per unit of the vegetable. */
  unit: number;
  x: number;
  y: number;
  angle: number;
  /** Where the time strip starts. */
  floor: number;
}

/** The handset with its own digits on, copied while its canvas is still full. */
export function portrait(phone: Handset, year: string) {
  const { build, dots } = phone;
  phone.draw(true);
  const canvas = document.createElement('canvas');
  canvas.width = phone.canvas.width;
  canvas.height = phone.canvas.height;
  const pen = canvas.getContext('2d')!;
  pen.drawImage(phone.canvas, 0, 0);
  pen.scale(dots, dots);
  const { stamp } = LOOKS[year as Year] ?? {};
  screen(pen, build, stamp ? '' : year);
  if (!stamp) label(pen, build, '#1d3315');
  return canvas;
}
/** Where the little screen starts. The short handset has less forehead. */
const screenTop = (build: Build) => (build.ear > 0 ? 178 : 72);
function screen(pen: Pen, build: Build, text: string) {
  const top = screenTop(build);
  const x = WIDTH / 2 + bend(build, top);
  pen.fillStyle = '#0c1c0d';
  pen.fillRect(x - 82, top - 4, 164, 52);
  pen.fillStyle = '#b8c898';
  pen.fillRect(x - 78, top, 156, 44);
  pen.fillStyle = '#1c2a12';
  pen.font = '700 34px ui-monospace, Menlo, Consolas, monospace';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(text, x, top + 24);
}
function label(pen: Pen, build: Build, ink: string, size = 32) {
  pen.fillStyle = ink;
  pen.font = `700 ${size}px Verdana, sans-serif`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  [...KEYS].forEach((key, i) => {
    const [x, y] = keyAt(build, i);
    pen.fillText(key, x, y + 2);
  });
}

/** The same curve as in the handset's shader. */
function girth({ top, length }: Build, y: number) {
  const t = (y - top) / length;
  if (t <= 0 || t >= 1) return 0;
  const a = 1 - Math.min(t / 0.17, 1);
  const b = 1 - Math.min((1 - t) / 0.15, 1);
  const s = Math.min(1, t / 0.8);
  return 118 * (0.8 + 0.2 * s * s * (3 - 2 * s)) * (1 - a ** 2.5) ** 0.42 * (1 - b ** 2.4) ** 0.44;
}
function outline(pen: Pen, build: Build, from = -1, to = 1) {
  pen.beginPath();
  const { top, length } = build;
  for (const side of [from, to])
    for (let i = 0; i <= 120; i++) {
      const y = top + length * (side === from ? i / 120 : 1 - i / 120);
      pen.lineTo(WIDTH / 2 + bend(build, y) + side * girth(build, y), y);
    }
  pen.closePath();
}
function stem(pen: Pen, { top }: Build) {
  pen.beginPath();
  pen.moveTo(128, top + 16);
  pen.lineTo(126, top - 36);
  pen.lineTo(144, top - 40);
  pen.lineTo(166, top + 16);
  pen.closePath();
}

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Few colours and hard edges. `mix` is how far a pixel may stray to fake the ones in between. */
function reduce(pen: Pen, colours: string[], mix: number) {
  const { width, height } = pen.canvas;
  const image = pen.getImageData(0, 0, width, height);
  const { data } = image;
  const palette = colours.map(rgb);
  for (let i = 0; i < data.length; i += 4) {
    const n = i / 4;
    const nudge = (BAYER[((n % width) % 4) | ((Math.floor(n / width) % 4) << 2)] / 16 - 0.5) * mix;
    // Shadows are for later years.
    if (data[i + 3] < 150) {
      data[i + 3] = 0;
      continue;
    }
    let best = palette[0];
    let near = Infinity;
    for (const colour of palette) {
      const far =
        (data[i] * 1.25 + nudge - colour[0]) ** 2 +
        (data[i + 1] * 1.25 + nudge - colour[1]) ** 2 * 1.4 +
        (data[i + 2] * 1.25 + nudge - colour[2]) ** 2;
      if (far < near) [near, best] = [far, colour];
    }
    data.set(best, i);
    data[i + 3] = 255;
  }
  pen.putImageData(image, 0, 0);
}

/** Three pixels by five. */
const GLYPHS: Record<string, string[]> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '.##', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '..#', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
  '*': ['...', '#.#', '.#.', '#.#', '...'],
  '#': ['#.#', '###', '#.#', '###', '#.#'],
};
type Spot = (x: number, y: number) => [x: number, y: number];
/** Too few pixels to write with a font, so the digits are set by hand. */
function byHand(pen: Pen, build: Build, spot: Spot, year: string) {
  const put = (key: string, x: number, y: number, fill: string) => {
    pen.fillStyle = fill;
    GLYPHS[key].forEach((row, dy) =>
      [...row].forEach((on, dx) => on === '#' && pen.fillRect(x + dx - 1, y + dy - 2, 1, 1))
    );
  };
  [...KEYS].forEach((key, i) => put(key, ...spot(...keyAt(build, i)), '#003300'));
  const top = screenTop(build);
  const [x, y] = spot(WIDTH / 2 + bend(build, top), top + 22);
  [...year].forEach((key, i) => put(key, x - 6 + i * 4, y, '#003300'));
}

/** One tile for every pixel, like the logo on that page, and the digits are on tiles too. */
function tiled(pen: Pen, build: Build, spot: Spot, year: string) {
  const { canvas } = pen;
  const { width, height } = canvas;
  const { data } = pen.getImageData(0, 0, width, height);
  const side = 20;
  canvas.width = width * side;
  canvas.height = height * side;
  pen.lineWidth = 1.2;
  pen.strokeStyle = '#33240e';
  const tile = (x: number, y: number, fill: string, text = '') => {
    pen.fillStyle = fill;
    pen.beginPath();
    pen.roundRect(x * side + 1, y * side + 1, side - 2, side - 2, 4);
    pen.fill();
    pen.stroke();
    pen.fillStyle = '#1b1206';
    pen.fillText(text, (x + 0.5) * side, (y + 0.56) * side);
  };
  pen.font = '900 15px Verdana, sans-serif';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3]) tile(x, y, `rgb(${data[i]} ${data[i + 1]} ${data[i + 2]})`);
    }
  [...KEYS].forEach((key, i) => tile(...spot(...keyAt(build, i)), '#ffe3ae', key));
  const top = screenTop(build);
  const [x, y] = spot(WIDTH / 2 + bend(build, top), top + 22);
  [...year].forEach((key, i) => tile(x - 2 + i, y, '#ff9400', key));
}

interface Look {
  /** What the other end says. True, and once. */
  line: string;
  /** Screen pixels to one of its own. */
  grain?: number;
  after?(pen: Pen): void;
  /** Writes the digits last, when there are too few pixels to have survived. */
  stamp?(pen: Pen, build: Build, spot: Spot, year: string): void;
  /** Draws it from nothing instead, in the vegetable's units. */
  draw?(pen: Pen, build: Build): void;
  shrink?: number;
  /** Falls in this many jumps. */
  frames?: number;
}
type Year = Exclude<EraId, '2023'>;
const LOOKS: Record<Year, Look> = {
  '1998': {
    line: 'You have reached 1998. The compile takes 46 hours. Please hold.',
    grain: 7,
    frames: 9,
    stamp: byHand,
    after: pen =>
      reduce(
        pen,
        ['#000000', '#003300', '#006600', '#339900', '#99cc33', '#ffff99', '#ff9900', '#663300'],
        44
      ),
  },
  '2000': {
    line: 'You have reached 2000. Three hostages are still on hold. They are in cs desert.',
    grain: 3,
    frames: 14,
    after: pen =>
      reduce(
        pen,
        ['#003333', '#006699', '#336600', '#669933', '#99cc66', '#cccc99', '#ffffcc', '#993333'],
        110
      ),
  },
  '2001': {
    line: 'You have reached 2001. The text is this small on purpose.',
    grain: 2,
    frames: 18,
    after: pen => reduce(pen, ['#000000', '#ffffff'], 330),
  },
  '2002': {
    line: 'You have reached 2002. Please do not shake the zucchini.',
    grain: 20,
    frames: 12,
    stamp: tiled,
    after: pen => {
      pen.globalCompositeOperation = 'source-atop';
      pen.fillStyle = 'rgb(255 150 20 / .3)';
      pen.fillRect(0, 0, pen.canvas.width, pen.canvas.height);
      reduce(pen, ['#3d2a10', '#6b4a1c', '#ad8040', '#d9ac66', '#f2d9ab', '#ff9400'], 40);
    },
  },
  '2003': {
    line: 'You have reached tiny timm dot com. This is as big as I get.',
    shrink: 0.24,
    draw(pen, build) {
      pen.lineWidth = 14;
      pen.strokeStyle = '#000';
      stem(pen, build);
      pen.fillStyle = '#9c3';
      pen.fill();
      pen.stroke();
      outline(pen, build);
      pen.fillStyle = '#f93';
      pen.fill();
      pen.stroke();
      outline(pen, build, -1, -0.25);
      pen.fillStyle = '#c60';
      pen.fill();
      keys(pen, build, '#fff', 25);
      label(pen, build, '#000', 38);
    },
  },
  '2015': {
    line: 'You have reached 2015. I am flat now. Everybody is.',
    draw(pen, build) {
      stem(pen, build);
      pen.fillStyle = '#2ecc40';
      pen.fill();
      outline(pen, build);
      pen.fillStyle = '#3d9970';
      pen.fill();
      outline(pen, build, 0, 1);
      pen.fillStyle = '#338461';
      pen.fill();
      pen.fillStyle = '#fff';
      pen.fillRect(72, screenTop(build), 166, 40);
      keys(pen, build, '#fff');
      label(pen, build, '#3d9970');
    },
  },
  '2018': {
    line: 'You have reached 2018. This zucchini is still to do.',
    draw(pen, build) {
      pen.lineWidth = 3;
      pen.strokeStyle = '#333';
      pen.setLineDash([9, 7]);
      pen.fillStyle = '#fff';
      stem(pen, build);
      pen.fill();
      pen.stroke();
      outline(pen, build);
      pen.fill();
      pen.stroke();
      pen.lineWidth = 2;
      [...KEYS].forEach((_, i) => {
        pen.beginPath();
        pen.arc(...keyAt(build, i), build.key, 0, 7);
        pen.stroke();
      });
      pen.setLineDash([]);
      pen.fillStyle = '#333';
      pen.font = '600 23px SFMono-Regular, Menlo, Consolas, monospace';
      pen.textAlign = 'center';
      pen.fillText('@todo gloss', WIDTH / 2, build.rows - 52);
      // Somebody did start on it.
      pen.fillText('1', ...keyAt(build, 0));
      pen.fillText('2', ...keyAt(build, 1));
    },
  },
  '2026': { line: 'You have reached today. Nobody calls any more. Send him an email.' },
};
function keys(pen: Pen, build: Build, fill: string, radius = build.key) {
  pen.fillStyle = fill;
  [...KEYS].forEach((_, i) => {
    pen.beginPath();
    pen.arc(...keyAt(build, i), radius, 0, 7);
    pen.fill();
  });
}

/**
 * Called while the page is changing years, so the first thing the seam uncovers is
 * already the other handset. Cleans up after itself, or at once if anything else happens.
 */
export function pickUpIn(call: Call) {
  const { year, sound, picture, build, unit, calm, floor } = call;
  const root = document.documentElement;
  const look = LOOKS[year as Year] ?? LOOKS[NOW];
  const over = new AbortController();
  const { signal } = over;
  const box = document.createElement('div');
  box.className = 'other-end';
  box.dataset.year = year;
  const style = document.createElement('style');
  style.textContent = css;
  const canvas = document.createElement('canvas');
  canvas.ariaHidden = 'true';
  const card = document.createElement('div');
  card.className = 'card';
  card.ariaHidden = 'true';
  const aloud = document.createElement('p');
  aloud.className = 'spoken';
  aloud.role = 'status';
  // Next to the short handset there is no room for words, so there they go above it.
  if (build.ear < 0) card.style.bottom = `${floor - call.y + 6}px`;
  box.append(style, canvas, card, aloud);
  document.body.append(box);

  const grain = look.grain ?? 1 / Math.min(devicePixelRatio, 2);
  const wide = innerWidth;
  canvas.width = Math.ceil(wide / grain);
  canvas.height = Math.ceil(floor / grain);
  const pen = canvas.getContext('2d', { willReadFrequently: !!look.after })!;
  const tall = build.height;
  pen.scale(1 / grain, 1 / grain);
  pen.translate(call.x, call.y + tall * 0.4 * unit);
  pen.rotate(call.angle);
  pen.scale(unit, unit);
  const smaller = look.shrink ?? 1;
  pen.scale(smaller, smaller);
  pen.translate(WIDTH / -2, tall * -0.4);
  if (look.draw) look.draw(pen, build);
  else pen.drawImage(picture, 0, 0, WIDTH, tall);
  const { a, b, c, d, e, f } = pen.getTransform();
  pen.setTransform(1, 0, 0, 1, 0, 0);
  look.after?.(pen);
  look.stamp?.(
    pen,
    build,
    (x, y) => [Math.floor(a * x + c * y + e), Math.floor(b * x + d * y + f)],
    year
  );

  const wait = (ms: number) =>
    new Promise<void>(done => {
      const timer = setTimeout(done, ms);
      signal.addEventListener('abort', () => clearTimeout(timer));
    });
  const voice = operator({ sound, caption: card, aloud, signal, onWord() {}, onTalk() {} });
  if (call.muted) voice.mute(true);

  function end() {
    if (signal.aborted) return;
    over.abort();
    watch.disconnect();
    box.remove();
    call.over();
  }
  root.addEventListener('erachange', end, { signal });
  addEventListener('popstate', end, { signal });
  addEventListener('keydown', event => event.key === 'Escape' && end(), { signal });
  document.addEventListener('visibilitychange', end, { signal });
  // Another door was opened.
  const watch = new MutationObserver(() => root.dataset.room && end());
  watch.observe(root, { attributeFilter: ['data-room'] });

  void (async () => {
    // The page is halfway through changing until the seam has crossed it.
    await wait(300);
    while (root.hasAttribute('data-travelling')) await wait(60);
    if (signal.aborted) return;
    sound.lift();
    box.dataset.talking = '';
    await wait(350);
    await voice.say(look.line);
    await wait(750);
    sound.lift();
    delete box.dataset.talking;
    if (!calm) {
      const fall = canvas.animate(
        [
          { transform: 'none' },
          { transform: 'translateY(-26px)', offset: 0.18, easing: 'cubic-bezier(.6,0,.9,.5)' },
          { transform: `translateY(${floor}px)` },
        ],
        {
          duration: 750,
          fill: 'forwards',
          easing: look.frames ? `steps(${look.frames})` : 'ease-out',
        }
      );
      signal.addEventListener('abort', () => fall.cancel());
      await wait(760);
    }
    end();
  })();
}
