/**
 * Everything a website thought it needed in 2018, as pictures of itself.
 * Nothing here is a real form, notice or request: it is all paint.
 */
export const SANS =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif";

/** What a part of a picture can do by itself. The shader knows them by number, from 1. */
export const WAYS = ['spin', 'wait', 'play', 'count'] as const;
export type Spot = 'middle' | 'foot' | 'corner' | 'toast' | 'top' | 'side';
export interface Art {
  /** What the list calls it. */
  todo: string;
  w: number;
  h: number;
  r: number;
  spot: Spot;
  /** The colour of its sides, for when it turns out to have some. */
  edge: string;
  /** The part that never holds still: what it does, and where, from the middle of the top. */
  alive?: { how: (typeof WAYS)[number]; x: number; y: number };
  paint(c: CanvasRenderingContext2D): void;
}

const INK = '#1f1d3d';
const GREY = '#77758f';
const LINE = '#e3e2ee';
const INDIGO = '#5a49f8';
const CORAL = '#ff5470';
const TEAL = '#12b89a';
const SUN = '#ffc233';
const SKY = '#2f9bff';
const PLUM = '#a63df0';

type Pen = CanvasRenderingContext2D;
interface Type {
  size?: number;
  bold?: boolean;
  colour?: string;
  align?: CanvasTextAlign;
  max?: number;
  lead?: number;
}

/** Returns the height it took, so what follows knows where to start. */
export function write(c: Pen, words: string, x: number, y: number, type: Type = {}) {
  const { size = 15, bold = false, colour = INK, align = 'left', max = 1e4 } = type;
  const lead = type.lead ?? size * 1.35;
  c.font = `${bold ? 700 : 400} ${size}px ${SANS}`;
  c.fillStyle = colour;
  c.textAlign = align;
  c.textBaseline = 'alphabetic';
  let line = '';
  let lines = 0;
  for (const word of words.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (line && c.measureText(longer).width > max) {
      c.fillText(line, x, y + size * 0.8 + lead * lines++);
      line = word;
    } else line = longer;
  }
  c.fillText(line, x, y + size * 0.8 + lead * lines++);
  return lines * lead;
}
export function block(
  c: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | number[],
  fill: string
) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
export function button(
  c: Pen,
  label: string,
  x: number,
  y: number,
  w: number,
  bg = INDIGO,
  fg = '#fff'
) {
  block(c, x, y, w, 40, 6, bg);
  write(c, label, x + w / 2, y + 14, { size: 15, bold: true, colour: fg, align: 'center' });
}
function disc(c: Pen, x: number, y: number, r: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
}
function stroke(c: Pen, colour: string, width: number, ...points: number[]) {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.stroke();
}
/** The one thing anybody was looking for. It is round and it is right there. */
function cross(c: Pen, x: number, y: number, colour = GREY) {
  disc(c, x, y, 15, colour === GREY ? '#efeef6' : '#ffffff38');
  stroke(c, colour, 2, x - 6, y - 6, x + 6, y + 6);
  stroke(c, colour, 2, x + 6, y - 6, x - 6, y + 6);
}
function field(c: Pen, hint: string, x: number, y: number, w: number) {
  block(c, x, y, w, 40, 6, LINE);
  block(c, x + 1, y + 1, w - 2, 38, 5, '#fff');
  write(c, hint, x + 14, y + 14, { colour: GREY });
}
function star(c: Pen, x: number, y: number, r: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const d = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  c.fill();
}
/** A slanted gradient, the way every hero had one. */
export function wash(c: Pen, w: number, h: number, ...colours: string[]) {
  const fill = c.createLinearGradient(0, 0, w, h);
  colours.forEach((colour, i) => fill.addColorStop(i / (colours.length - 1), colour));
  return fill;
}

/** `wide` is the screen, `m` a comfortable pop-up on it. Closing one gets you `replies`. */
export function catalogue(wide: number): { arts: Art[]; replies: Art[]; plea: Art } {
  const m = Math.min(420, wide - 56);
  const bar = Math.min(wide, 2560);
  const small = wide < 700;
  const p = 28;
  const inner = m - p * 2;
  const white = (c: Pen, w = m, h = 600) => {
    c.fillStyle = '#fff';
    c.fillRect(-20, -20, w + 40, h + 40);
  };
  const flood = (c: Pen, fill: string | CanvasGradient) => {
    c.fillStyle = fill;
    c.fillRect(-20, -20, bar + 40, 700);
  };
  /** A bar across the page: words, and something to press that does nothing. */
  const strap = (
    todo: string,
    words: string,
    label: string,
    spot: Spot,
    bg: string,
    fg: string,
    pill: string
  ): Art => {
    // The list stands in front of whatever comes in at the bottom, and the way out in
    // front of whatever comes in at the top.
    const foot = spot === 'foot';
    const h = small ? (foot ? 178 : 126) : 72;
    const left = foot && !small ? 284 : 24;
    const right = foot ? 24 : small ? 230 : 270;
    return {
      todo,
      w: bar,
      h,
      r: 0,
      spot,
      edge: bg,
      paint(c) {
        flood(c, bg);
        write(c, words, left, small ? 18 : 27, { colour: fg, max: bar - left - right, size: 16 });
        const x = small ? 24 : bar - right - 110;
        button(c, label, x, small ? 70 : 16, 110, pill, bg === '#fff' ? '#fff' : bg);
      },
    };
  };
  /** The usual: a heading, a sentence, and two ways to agree. */
  const modal = (
    todo: string,
    heading: string,
    words: string,
    yes: string,
    no: string,
    colour: string,
    spot: Spot = 'middle',
    dress?: (c: Pen) => void,
    top = 0,
    tall = small ? 236 : 204
  ): Art => ({
    todo,
    w: m,
    h: tall + top,
    r: 10,
    spot,
    edge: colour,
    paint(c) {
      white(c);
      dress?.(c);
      cross(c, m - 26, 26, top ? '#fff' : GREY);
      let y = top + p;
      y += write(c, heading, p, y, { size: 24, bold: true, max: inner - (top ? 0 : 16), lead: 29 });
      write(c, words, p, y + 10, { size: 16, colour: GREY, max: inner, lead: 23 });
      button(c, yes, p, this.h - 64, inner * 0.52, colour);
      write(c, no, p + inner * 0.52 + 20, this.h - 50, { colour: GREY });
    },
  });

  const reply = (heading: string, words: string, yes: string, no: string, colour: string) =>
    modal('a pop-up about that', heading, words, yes, no, colour);

  const arts: Art[] = [
    strap(
      'cookie notice',
      small
        ? "We use cookies. We don't, but you expected this."
        : "We use cookies. We don't, really, but a page without this looked unfinished.",
      'OK',
      'foot',
      INK,
      '#fff',
      SUN
    ),
    modal(
      'newsletter pop-up',
      'Never miss a post!',
      'There have been two. You can probably keep up.',
      'Sign me up',
      'I hate words',
      CORAL,
      'middle',
      c => {
        c.fillStyle = wash(c, m, 96, CORAL, SUN);
        c.fillRect(-20, -20, m + 40, 116);
        block(c, m / 2 - 38, 24, 76, 50, 5, '#fff');
        stroke(c, CORAL, 3, m / 2 - 34, 28, m / 2, 54, m / 2 + 34, 28);
      },
      96
    ),
    {
      todo: 'chat bubble',
      w: 68,
      h: 68,
      r: 34,
      spot: 'corner',
      edge: INDIGO,
      paint(c) {
        flood(c, INDIGO);
        block(c, 18, 20, 32, 23, 7, '#fff');
        stroke(c, '#fff', 5, 26, 42, 26, 49, 34, 42);
        for (const x of [27, 34, 41]) disc(c, x, 31.5, 2.2, INDIGO);
      },
    },
    {
      todo: 'someone to talk to',
      w: Math.min(300, m),
      h: 132,
      r: 14,
      spot: 'corner',
      edge: INDIGO,
      paint(c) {
        white(c);
        disc(c, 42, 42, 20, INDIGO);
        write(c, '?', 42, 34, { size: 20, bold: true, colour: '#fff', align: 'center' });
        write(c, 'nobody', 74, 24, { bold: true });
        write(c, 'online', 74, 44, { size: 13, colour: TEAL });
        cross(c, this.w - 24, 24);
        write(c, 'Hi! Nobody is here to help.', 22, 82, { size: 16, max: this.w - 44 });
      },
    },
    modal(
      'notification request',
      'This page wants to notify you',
      "About what? It hasn't thought that far ahead.",
      'Go on then',
      'Not now',
      SKY,
      'toast'
    ),
    {
      todo: 'autoplaying video',
      w: m,
      h: 252,
      r: 8,
      spot: 'middle',
      edge: '#12101f',
      alive: { how: 'play', x: 0, y: 224.5 },
      paint(c) {
        flood(c, wash(c, m, 252, '#2b1055', '#7597de'));
        cross(c, m - 26, 26, '#fff');
        disc(c, m / 2, 112, 36, '#ffffff33');
        block(c, m / 2 - 14, 96, 9, 32, 2, '#fff');
        block(c, m / 2 + 5, 96, 9, 32, 2, '#fff');
        write(c, 'Playing. With sound. You’re welcome.', m / 2, 172, {
          colour: '#fff',
          align: 'center',
        });
        block(c, 20, 222, m - 40, 5, 3, '#ffffff44');
      },
    },
    {
      todo: 'progress bars',
      w: m,
      h: 250,
      r: 10,
      spot: 'middle',
      edge: TEAL,
      paint(c) {
        white(c);
        write(c, 'Things, as percentages', p, p, { size: 24, bold: true });
        const rows: [string, number, string][] = [
          ['Percentages', 1, TEAL],
          ['Bars', 0.92, SKY],
          ['Progress', 0.38, SUN],
          ['Knowing what this means', 0.06, CORAL],
        ];
        rows.forEach(([name, much, colour], i) => {
          const y = 74 + i * 41;
          write(c, name, p, y, { size: 14 });
          block(c, p, y + 20, inner, 8, 4, LINE);
          block(c, p, y + 20, inner * much, 8, 4, colour);
        });
      },
    },
    modal(
      'privacy policy',
      'We updated our privacy policy',
      'Nobody read the old one either.',
      'I read it',
      'Did you?',
      INDIGO
    ),
    {
      todo: 'share buttons',
      w: 58,
      h: 290,
      r: 6,
      spot: 'side',
      edge: SKY,
      paint(c) {
        [SKY, INDIGO, CORAL, TEAL, SUN].forEach((colour, i) => {
          c.fillStyle = colour;
          c.fillRect(-20, i * 58 - (i ? 0 : 20), 98, i ? 100 : 80);
          const y = i * 58 + 29;
          stroke(c, '#fff', 2.5, 37, y - 9, 21, y, 37, y + 9);
          for (const [x, dy] of [
            [37, -9],
            [21, 0],
            [37, 9],
          ])
            disc(c, x, y + dy, 4.5, '#fff');
        });
      },
    },
    strap(
      'an app banner',
      small ? 'Better in the app. No app yet.' : 'This page is better in the app. There is no app.',
      'Get it',
      'top',
      TEAL,
      '#fff',
      '#fff'
    ),
    {
      todo: 'spin to win',
      w: m,
      h: 330,
      r: 12,
      spot: 'middle',
      edge: PLUM,
      alive: { how: 'spin', x: 0, y: 134 },
      paint(c) {
        flood(c, wash(c, m, 330, PLUM, INDIGO));
        cross(c, m - 26, 26, '#fff');
        const y = 134;
        const slices = [CORAL, SUN, TEAL, SKY];
        disc(c, m / 2, y, 104, '#fff');
        for (let i = 0; i < 12; i++) {
          c.fillStyle = slices[i % 4];
          c.beginPath();
          c.moveTo(m / 2, y);
          c.arc(m / 2, y, 96, (i * Math.PI) / 6, ((i + 1) * Math.PI) / 6);
          c.fill();
        }
        disc(c, m / 2, y, 16, '#fff');
        c.fillStyle = INK;
        c.beginPath();
        c.moveTo(m / 2 - 12, 9);
        c.lineTo(m / 2 + 12, 9);
        c.lineTo(m / 2, 37);
        c.fill();
        write(c, 'Spin for a discount!', m / 2, 254, {
          size: 24,
          bold: true,
          colour: '#fff',
          align: 'center',
        });
        write(c, 'Everything here is already free.', m / 2, 288, {
          size: 16,
          colour: '#fff',
          align: 'center',
        });
      },
    },
    modal(
      'exit intent',
      "Wait! Don't go!",
      small
        ? 'You moved your thumb, and we got scared.'
        : 'You moved your mouse, and we got scared.',
      'I’ll stay',
      'Let me out',
      CORAL
    ),
    {
      todo: 'star ratings',
      w: Math.min(340, m),
      h: 158,
      r: 10,
      spot: 'toast',
      edge: SUN,
      paint(c) {
        white(c);
        cross(c, this.w - 24, 24);
        write(c, 'Enjoying this pop-up?', this.w / 2, 30, {
          size: 19,
          bold: true,
          align: 'center',
        });
        for (let i = 0; i < 5; i++) star(c, this.w / 2 + (i - 2) * 46, 90, 19, i < 1 ? SUN : LINE);
        write(c, 'Thanks, noted', this.w / 2, 124, { size: 14, colour: GREY, align: 'center' });
      },
    },
    {
      todo: 'a countdown',
      w: m,
      h: 200,
      r: 10,
      spot: 'middle',
      edge: CORAL,
      alive: { how: 'count', x: 88, y: 103 },
      paint(c) {
        flood(c, wash(c, m, 200, '#ff3d68', '#ff8a3d'));
        write(c, 'Hurry!', m / 2, 26, { size: 26, bold: true, colour: '#fff', align: 'center' });
        ['00', '00', '03'].forEach((n, i) => {
          block(c, m / 2 - 126 + i * 88, 72, 76, 62, 8, '#fff');
          write(c, n, m / 2 - 88 + i * 88, 88, { size: 34, bold: true, align: 'center' });
        });
        write(c, 'Until what? No idea.', m / 2, 156, { size: 16, colour: '#fff', align: 'center' });
      },
    },
    modal(
      'ad blocker blocker',
      'Are you using an ad blocker?',
      'There are no ads. We just like asking things.',
      'Maybe',
      'Who’s asking?',
      INK
    ),
    {
      todo: 'prove you are human',
      w: Math.min(320, m),
      h: 372,
      r: 6,
      spot: 'middle',
      edge: SKY,
      paint(c) {
        white(c);
        const w = this.w - 20;
        block(c, 10, 10, w, 74, 3, SKY);
        write(c, 'Select every square with', 26, 25, { size: 15, colour: '#fff' });
        write(c, 'a pop-up in it', 26, 47, { size: 20, bold: true, colour: '#fff' });
        const s = (w - 12) / 3;
        for (let i = 0; i < 9; i++) {
          const x = 10 + (i % 3) * (s + 6);
          const y = 92 + Math.floor(i / 3) * (s * 0.88 + 4);
          block(
            c,
            x,
            y,
            s,
            s * 0.88,
            2,
            ['#cfd9ff', '#ffe0c9', '#cdf3ea'][(i * 2 + (i > 4 ? 1 : 0)) % 3]
          );
          block(c, x + 14, y + 16, s - 28, s * 0.88 - 32, 4, '#fff');
          block(c, x + 14, y + 16, s - 28, 11, [4, 4, 0, 0], [CORAL, INDIGO, TEAL][i % 3]);
          block(c, x + 21, y + 36, s - 48, 4, 2, LINE);
          block(c, x + 21, y + 44, s - 60, 4, 2, LINE);
        }
      },
    },
    {
      todo: 'a carousel',
      w: m,
      h: 240,
      r: 8,
      spot: 'middle',
      edge: SUN,
      paint(c) {
        flood(c, wash(c, m, 240, SUN, '#ff7a59'));
        write(c, 'Slide 1 of 5', m / 2, 82, {
          size: 30,
          bold: true,
          colour: '#fff',
          align: 'center',
        });
        write(c, 'Nobody has ever seen slide 2.', m / 2, 126, {
          size: 16,
          colour: '#fff',
          align: 'center',
        });
        stroke(c, '#fff', 4, 32, 104, 20, 120, 32, 136);
        stroke(c, '#fff', 4, m - 32, 104, m - 20, 120, m - 32, 136);
        for (let i = 0; i < 5; i++) disc(c, m / 2 + (i - 2) * 20, 210, 5, i ? '#ffffff77' : '#fff');
      },
    },
    modal(
      'a survey',
      'Would you recommend this pop-up to a friend?',
      '',
      'Submit',
      'What friend?',
      TEAL,
      'middle',
      c => {
        for (let i = 0; i < 10; i++)
          block(c, p + (i * inner) / 10, 112, inner / 10 - 5, 34, 4, i === 9 ? TEAL : '#dcf5ef');
      },
      0,
      236
    ),
    {
      todo: 'social proof',
      w: Math.min(320, m),
      h: 82,
      r: 41,
      spot: 'toast',
      edge: TEAL,
      paint(c) {
        white(c);
        disc(c, 41, 41, 25, TEAL);
        disc(c, 41, 34, 8, '#fff');
        c.beginPath();
        c.arc(41, 56, 14, Math.PI, 0);
        c.fill();
        write(c, 'Someone just opened', 80, 23, { bold: true });
        write(c, 'this page. It was you.', 80, 44, { colour: GREY });
      },
    },
    {
      todo: 'a login wall',
      w: m,
      h: 304,
      r: 10,
      spot: 'middle',
      edge: INK,
      paint(c) {
        white(c);
        write(c, 'Log in to see less', p, p, { size: 24, bold: true });
        field(c, 'name', p, 78, inner);
        field(c, 'other name', p, 130, inner);
        field(c, 'favourite pop-up', p, 182, inner);
        button(c, 'Log in', p, 240, inner, INK);
      },
    },
    strap(
      'another cookie notice',
      small
        ? 'We use a cookie to remember the cookie notice.'
        : 'We use a cookie to remember that you have seen the cookie notice.',
      'Great',
      'foot',
      SUN,
      INK,
      INK
    ),
    modal(
      'location request',
      'Where are you?',
      'This page would like to know. It gets lonely.',
      'Here',
      'Not here',
      PLUM,
      'toast'
    ),
    {
      todo: 'a loading screen',
      w: m,
      h: 220,
      r: 10,
      spot: 'middle',
      edge: INDIGO,
      alive: { how: 'wait', x: 0, y: 90 },
      paint(c) {
        flood(c, INDIGO);
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6;
          c.globalAlpha = (i + 1) / 12;
          stroke(
            c,
            '#fff',
            6,
            m / 2 + Math.cos(a) * 20,
            90 + Math.sin(a) * 20,
            m / 2 + Math.cos(a) * 34,
            90 + Math.sin(a) * 34
          );
        }
        c.globalAlpha = 1;
        write(c, 'Loading more pop-ups', m / 2, 158, {
          bold: true,
          colour: '#fff',
          align: 'center',
        });
      },
    },
    modal(
      'the blockchain',
      'Now on the blockchain',
      "Don't ask. It's 2018.",
      'Sounds right',
      'Why?',
      '#e88a00'
    ),
    {
      todo: 'back to top',
      w: 60,
      h: 60,
      r: 8,
      spot: 'corner',
      edge: CORAL,
      paint(c) {
        flood(c, CORAL);
        stroke(c, '#fff', 4, 18, 35, 30, 23, 42, 35);
      },
    },
    modal(
      'terms and conditions',
      'By closing this, you accept it',
      'By not closing this, you also accept it.',
      'Accept',
      'Also accept',
      SKY
    ),
    {
      todo: 'a pop-up update',
      w: Math.min(340, m),
      h: 118,
      r: 8,
      spot: 'toast',
      edge: INK,
      paint(c) {
        flood(c, INK);
        cross(c, this.w - 22, 22, '#fff');
        write(c, 'A new version of this pop-up is available', 22, 22, {
          size: 16,
          bold: true,
          colour: '#fff',
          max: this.w - 70,
          lead: 21,
        });
        write(c, 'Pops up faster', 22, 80, { size: 14, colour: '#b9b6e0' });
      },
    },
  ];
  return {
    arts,
    plea: arts.find(art => art.todo === 'exit intent')!,
    replies: [
      reply(
        'You closed a pop-up',
        'Here are two, in case that was a mistake.',
        'It was',
        'It wasn’t',
        INDIGO
      ),
      reply(
        'Was it something we said?',
        'Tell us in this pop-up. Or the next one.',
        'It was',
        'All of it',
        TEAL
      ),
      reply(
        'You seem to like closing things',
        'Good news. We have more things.',
        'Great',
        'Oh no',
        PLUM
      ),
      reply(
        'Closing is a premium feature',
        'There is no premium. So there is no closing.',
        'I see',
        'I don’t',
        '#e88a00'
      ),
    ],
  };
}

/** What it says on the back of every one of them. Eight times as wide as it is high. */
export const print: Art = {
  todo: '',
  w: 320,
  h: 40,
  r: 0,
  spot: 'middle',
  edge: '#000000',
  paint(c) {
    c.fillStyle = '#fff';
    c.fillRect(-20, -20, 360, 80);
    write(c, 'Nobody designed the back.', 160, 10, { size: 24, colour: '#000', align: 'center' });
  },
};

/** All that is left on the countdown, second by second. */
export const seconds: Art = {
  todo: '',
  w: 240,
  h: 46,
  r: 0,
  spot: 'middle',
  edge: '#ffffff',
  paint(c) {
    c.fillStyle = '#fff';
    c.fillRect(-20, -20, 280, 86);
    for (let i = 0; i < 4; i++)
      write(c, `0${3 - i}`, 30 + i * 60, 8, { size: 34, bold: true, align: 'center' });
  },
};

/** The last straw. */
export const straw: Art = {
  todo: '1',
  w: 84,
  h: 84,
  r: 42,
  spot: 'middle',
  edge: '#c40025',
  paint(c) {
    c.fillStyle = '#ff1f44';
    c.fillRect(-20, -20, 124, 124);
    write(c, '1', 42, 23, { size: 48, bold: true, colour: '#fff', align: 'center' });
  },
};
