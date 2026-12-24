/** What they bring out. Drawn a pixel at a time where there are few enough of them. */
import logo from '../assets/eras/1998/logo.jpg?url';
import { clamp, dice, mix } from '../lib/math';
import { hats, type HatName } from './hats';
import { TALL } from './stage';

type On = CanvasRenderingContext2D;
export const DARK = '#17131a';
/** The same size of pixel as they are made of. */
const UNIT = 1.5;

let family = '';
/** The page's own type, for what is written on things. */
export const type = (size: number, weight = 600) =>
  `${weight} ${size}px ${(family ||= getComputedStyle(document.body).fontFamily)}`;

const cast = new Map<string, HTMLCanvasElement>();
/** Something with a dark line around it, and a white one around that, as they have themselves. */
function sticker(name: string, art: readonly string[], inks: Record<string, string>) {
  let print = cast.get(name);
  if (print) return print;
  print = document.createElement('canvas');
  const wide = Math.max(...art.map(row => row.length));
  print.width = wide + 4;
  print.height = art.length + 4;
  const on = print.getContext('2d')!;
  const near = [-1, 0, 1].flatMap(x => [-1, 0, 1].map(y => [x, y]));
  for (const [ink, reach] of [
    ['#fff', 2],
    [DARK, 1],
    ['', 0],
  ] as const)
    art.forEach((row, j) =>
      [...row].forEach((mark, i) => {
        if (mark === '.') return;
        on.fillStyle = ink || inks[mark];
        for (const [x, y] of reach ? near : [[0, 0]])
          if (Math.abs(x) + Math.abs(y) < 2 || reach > 1)
            on.fillRect(i + 2 + x * reach, j + 2 + y * reach, 1, 1);
      })
    );
  cast.set(name, print);
  return print;
}
/** Its middle at `x`, and its bottom at `y`. */
function put(on: On, print: HTMLCanvasElement, x: number, y: number, unit = UNIT, turn = 0) {
  const [w, h] = [print.width * unit, print.height * unit];
  on.save();
  on.imageSmoothingEnabled = false;
  on.translate(x, y - h / 2 + 2 * unit);
  if (turn) on.rotate(turn);
  on.drawImage(print, -w / 2, -h / 2, w, h);
  on.restore();
}

// ── Hats, with nobody under them ───────────────────────────────────────────

export function drawHat(on: On, name: HatName, x: number, y: number, turn = 0, unit = UNIT) {
  put(on, sticker(name, hats[name].art, hats[name].inks), x, y, unit, turn);
}
/** What it adds to a pile. The next one goes a little over it. */
export const hatTall = (name: HatName) => (hats[name].art.length - 1.5) * UNIT;

// ── A screen from 1998 ─────────────────────────────────────────────────────

let front: HTMLImageElement | undefined;
const linesOf = (on: On, text: string, wide: number) => {
  const lines = [''];
  for (const word of text.split(/\s+/)) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (on.measureText(longer).width > wide) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
};
/** As tall as it is for this width. */
export const monitorTall = (wide: number) => wide * 0.86;
export interface Screen {
  /** How much of it has come in over the phone. */
  loaded: number;
  text: string;
  /** Someone picked up the phone. */
  isLost?: boolean;
}
/** Its bottom at 0, 0. */
export function drawMonitor(on: On, wide: number, screen: Screen, clock: number) {
  if (!front) {
    front = new Image();
    front.src = logo;
  }
  const tall = monitorTall(wide);
  const u = wide / 60;
  const box = (x: number, y: number, w: number, h: number, ink: string) => {
    on.fillStyle = ink;
    on.fillRect(x * u, y * u, w * u, h * u);
  };
  on.save();
  on.translate(-wide / 2, -tall);
  const high = tall / u;
  box(-0.7, -0.7, 61.4, high - 4.6, '#fff');
  box(13, high - 6, 34, 6.7, '#fff');
  box(0, 0, 60, high - 6, DARK);
  box(14, high - 6, 32, 6, DARK);
  box(15, high - 6, 30, 5, '#b7ae97');
  box(1, 1, 58, high - 8, '#ddd6c2');
  box(1, high - 9, 58, 2, '#b7ae97');
  box(4, 3.5, 52, high - 14.5, '#8f8873');
  const [x, y, w, h] = [5, 4.5, 50, high - 16.5];
  box(x, y, w, h, '#000');
  box(50, high - 9.6, 3, 1.2, '#39ff6a');
  box(6, high - 9.6, 9, 1.2, '#8f8873');

  on.beginPath();
  on.rect(x * u, y * u, w * u, h * u);
  on.clip();
  on.translate(x * u, y * u);
  const [sw, sh] = [w * u, h * u];
  on.textBaseline = 'alphabetic';
  on.textAlign = 'left';
  if ('letterSpacing' in on) on.letterSpacing = '0px';
  const size = clamp(wide / 24, 9, 13);
  const verdana = (weight: number, px = size) => `${weight} ${px}px Verdana, Geneva, sans-serif`;
  if (screen.isLost) {
    const roll = dice(Math.floor(clock * 14));
    for (let i = 0; i < 260; i++) {
      on.fillStyle = `rgb(255 255 255 / ${roll() * 0.4})`;
      on.fillRect(roll() * sw, roll() * sh, 4 + roll() * 22, 2);
    }
    on.fillStyle = '#e19800';
    on.font = verdana(700, size * 1.3);
    on.textAlign = 'center';
    on.fillText('NO CARRIER', sw / 2, sh / 2);
    on.restore();
    return;
  }
  // It came down the line from the top, a strip at a time.
  const strips = 15;
  on.save();
  on.beginPath();
  on.rect(0, 0, sw, (Math.floor(screen.loaded * strips) / strips) * sh);
  on.clip();
  const wideLogo = Math.min(sw * 0.8, 336);
  const tallLogo = (wideLogo * 77) / 336;
  if (front.complete && front.naturalWidth)
    on.drawImage(front, (sw - wideLogo) / 2, sh * 0.05, wideLogo, tallLogo);
  let at = sh * 0.05 + tallLogo + size * 1.9;
  on.fillStyle = '#e19800';
  on.font = verdana(700);
  on.textAlign = 'right';
  if ('letterSpacing' in on) on.letterSpacing = `${size * 0.3}px`;
  on.fillText("Hi, I'm Timm", sw * 0.94, at);
  if ('letterSpacing' in on) on.letterSpacing = '0px';
  on.fillRect(sw * 0.35, at + size * 0.6, sw * 0.59, 1);
  on.textAlign = 'left';
  on.fillStyle = '#fff';
  on.font = verdana(400);
  at += size * 2;
  for (const line of linesOf(on, screen.text, sw * 0.88)) {
    on.fillText(line, sw * 0.06, at);
    at += size * 1.32;
  }
  on.restore();
  on.fillStyle = '#c3c3c3';
  on.fillRect(0, sh - size * 1.5, sw, size * 1.5);
  on.fillStyle = '#000';
  on.font = verdana(400, size * 0.8);
  const part = Math.round(screen.loaded * 100);
  on.fillText(
    part < 100 ? `${part}% of 14K (at 2.4K/sec)` : 'Document: Done',
    size * 0.5,
    sh - size * 0.45
  );
  on.restore();
}

// ── A zucchini ─────────────────────────────────────────────────────────────

/** Its middle at 0, 0. */
export function drawZucchini(on: On, long: number) {
  const tall = long * 0.19;
  const shape = () => {
    on.beginPath();
    on.moveTo(-long * 0.44, -tall * 0.28);
    on.bezierCurveTo(-long * 0.2, -tall * 0.62, long * 0.3, -tall * 0.6, long * 0.46, -tall * 0.36);
    on.bezierCurveTo(long * 0.53, -tall * 0.2, long * 0.53, tall * 0.3, long * 0.45, tall * 0.42);
    on.bezierCurveTo(long * 0.2, tall * 0.56, -long * 0.25, tall * 0.5, -long * 0.45, tall * 0.26);
    on.closePath();
  };
  on.fillStyle = '#a9b86a';
  on.fillRect(-long * 0.52, -tall * 0.2, long * 0.1, tall * 0.36);
  shape();
  on.fillStyle = '#2f5a2a';
  on.strokeStyle = DARK;
  on.lineWidth = Math.min(3, long * 0.02);
  on.fill();
  on.save();
  on.clip();
  on.fillStyle = '#4b7d3c';
  for (let i = 0; i < 4; i++)
    on.fillRect(-long * 0.46, -tall * (0.42 - i * 0.24), long, tall * 0.07);
  const speck = dice(7);
  on.fillStyle = '#86ad62';
  const dot = Math.min(3, long * 0.02);
  for (let i = 0; i < 90; i++)
    on.fillRect((speck() - 0.5) * long, (speck() - 0.5) * tall, dot, dot * 0.7);
  on.restore();
  shape();
  on.stroke();
}

// ── A horse ────────────────────────────────────────────────────────────────

const HORSE = [
  '....33.1.....',
  '...3311111...',
  '..331111111..',
  '..3311114111.',
  '.331111111111',
  '.331111111111',
  '3311111..1121',
  '3311111...111',
  '331111.......',
  '331111.......',
  '.31111.......',
];
const HIDE = { '1': '#a8703c', '2': '#5e3a1d', '3': '#3a261a', '4': DARK };
/**
 * Over the two of them, from the one at the back to the one in front. `slip` goes to 1 as it comes
 * off, which it always does.
 */
export function drawHorse(
  on: On,
  back: { x: number; y: number },
  head: { x: number; y: number },
  facing: number,
  clock: number,
  slip = 0
) {
  const bob = Math.sin(clock * 9) * 1.2;
  const y = mix(back.y, head.y, 0.5);
  const top = y - TALL - 3 + slip * (TALL - 5);
  const low = y - 9 + slip * 7;
  const [from, to] = [back.x - facing * 17, head.x + facing * 13];
  on.save();
  on.lineJoin = 'round';
  // The tail is a rope.
  on.strokeStyle = '#3a261a';
  on.lineWidth = 4;
  on.beginPath();
  on.moveTo(from, top + 12);
  on.quadraticCurveTo(from - facing * 13, top + 13, from - facing * (10 + bob * 2), low + 3);
  on.stroke();
  const cloth = () => {
    on.beginPath();
    on.moveTo(from + facing * 5, top + 3);
    on.quadraticCurveTo(mix(from, to, 0.5), top + 11, to - facing * 5, top + 1 + bob * 0.5);
    on.quadraticCurveTo(to + facing * 2, top + 8, to, low);
    for (let i = 1; i <= 6; i++)
      on.lineTo(mix(to, from, i / 6), low + (i % 2 ? -4 : 0) + (i % 3) * bob * 0.6);
    on.quadraticCurveTo(from - facing * 2, top + 9, from + facing * 5, top + 3);
    on.closePath();
  };
  on.strokeStyle = '#fff';
  on.lineWidth = 6;
  cloth();
  on.stroke();
  on.strokeStyle = DARK;
  on.lineWidth = 3;
  on.stroke();
  on.fillStyle = '#a8703c';
  on.fill();
  on.clip();
  // Somebody's old picnic blanket, by the look of it.
  on.fillStyle = 'rgb(94 58 29 / 0.55)';
  for (let x = -90; x < 90; x += 13) on.fillRect(mix(from, to, 0.5) + x, top - 6, 5, 60);
  on.fillRect(Math.min(from, to) - 20, top + 14, 200, 4);
  on.restore();
  if (slip > 0.6) return;
  on.save();
  on.translate(head.x + facing * 15, top + 16 + bob);
  on.scale(facing, 1);
  put(on, sticker('horse', HORSE, HIDE), 0, 0, 2.1);
  on.restore();
}

// ── Paper ──────────────────────────────────────────────────────────────────

/** HELLO, my title is. Its middle at `x`, `y`. */
export function drawBadge(on: On, x: number, y: number, text: string, turn: number, size = 1) {
  on.save();
  on.translate(x, y);
  on.rotate(turn);
  on.scale(size, size);
  on.fillStyle = 'rgb(0 0 0 / 0.18)';
  on.beginPath();
  on.roundRect(-66, -28, 134, 60, 8);
  on.fill();
  on.fillStyle = '#d3202a';
  on.beginPath();
  on.roundRect(-67, -30, 134, 60, 8);
  on.fill();
  on.fillStyle = '#fff';
  on.fillRect(-67, -10, 134, 30);
  on.textAlign = 'center';
  on.textBaseline = 'middle';
  if ('letterSpacing' in on) on.letterSpacing = '0px';
  on.font = type(11, 700);
  on.fillText('HELLO, my title is', 0, -19.5);
  on.fillStyle = '#17131a';
  on.font = type(16, 700);
  const wide = on.measureText(text).width;
  if (wide > 122) on.scale(122 / wide, 1);
  on.fillText(text, 0, 5.5);
  on.restore();
}

/** What they think you spent your time on. Its bottom middle at `x`, `y`. */
export function drawEntry(
  on: On,
  x: number,
  y: number,
  entry: { what: string; on: string; time: string; color: string },
  stamped: number
) {
  const [w, h] = [226, 66];
  on.save();
  on.translate(x - w / 2, y - h);
  on.fillStyle = 'rgb(0 0 0 / 0.16)';
  on.beginPath();
  on.roundRect(2, 4, w, h, 9);
  on.fill();
  on.fillStyle = '#fff';
  on.strokeStyle = DARK;
  on.lineWidth = 2;
  on.beginPath();
  on.roundRect(0, 0, w, h, 9);
  on.fill();
  on.stroke();
  on.fillStyle = entry.color;
  on.beginPath();
  on.roundRect(9, 11, 6, h - 22, 3);
  on.fill();
  on.textBaseline = 'alphabetic';
  if ('letterSpacing' in on) on.letterSpacing = '0px';
  const fit = (text: string, left: number, base: number, most: number) => {
    const wide = on.measureText(text).width;
    on.save();
    on.translate(left, base);
    if (wide > most) on.scale(most / wide, 1);
    on.fillText(text, 0, 0);
    on.restore();
  };
  on.textAlign = 'left';
  on.fillStyle = '#17131a';
  on.font = type(15, 700);
  fit(entry.what, 24, 29, 122);
  on.fillStyle = '#6b6b6b';
  on.font = type(12.5, 500);
  fit(entry.on, 24, 48, 122);
  on.fillStyle = '#17131a';
  on.font = type(17, 800);
  on.textAlign = 'right';
  on.fillText(entry.time, w - 13, 38);
  if (stamped) {
    on.translate(w * 0.66, h * 0.98);
    on.rotate(-0.13);
    on.scale(2 - stamped, 2 - stamped);
    on.globalAlpha = stamped;
    on.strokeStyle = on.fillStyle = '#1d9e75';
    on.lineWidth = 2.5;
    on.strokeRect(-53, -14, 106, 28);
    on.textAlign = 'center';
    on.textBaseline = 'middle';
    on.font = type(16, 800);
    on.fillText('APPROVED', 0, 1);
  }
  on.restore();
}
