/**
 * The end, second by second. He sits down on today, the dots go up, and they are
 * somebody. He throws the one off his hat, and she does with it what she always did.
 */
import { marley, STILL, type Dog } from './marley';
import { ballAt, drawLines, farStars, glow, NOSE, ORDER, starAt, STARS } from './sky';
import type { Sound } from './sound';

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const LIFTOFF = 2.1;
const EACH = 0.1;
const FLIGHT = 1.5;
const THROW = 1.2;
/** From here on in seconds after her nose is in place. */
const STANDS = 3;
const SETS_OFF = 3.8;
const LANDS = 6.3;
const RUNS = 7.2;
const LEAP = 2.5;
/** Home again, she looks at him, and lets go. From here in seconds after that leap. */
const DROPS = 1.3;
const FALLS = 1.15;
const THE_END = 1.5;
/** How tall she is down here, from ear to paw. Indy is 42. */
const TALL = 66;
const SMALL = TALL / 84;
/** The furthest she goes, with her whole head still in the window: 1997. */
const END = 80 * SMALL;
/** From the middle of her to the front of her face, which is what gets there first. */
const AHEAD = 36 * SMALL;
/** The figures on the hills have eight steps to a stride, so she has too. */
const STEP = Math.PI / 4;

interface Flyer {
  x: number;
  y: number;
}
interface Stage {
  /** Where the dots hang when he sits down, one by one. */
  tail(place: number): Flyer;
  /** How high the hills are, in page coordinates. */
  ground(x: number): number;
  /** Where he sits. */
  seat: number;
  calm: boolean;
}
interface Events {
  thrown(): void;
  named(): void;
  woof(): void;
  stands(): void;
  met(): void;
  /** She ran from one place to the next. */
  ran(from: number, to: number): void;
  leapt(): void;
  /** He has it back. */
  caught(): void;
  home(): void;
}

export function evening(sound: Sound) {
  let time = -1;
  let night = 0;
  const seat = { x: 0, y: 0, unit: 1 };
  const dog: Dog = { ...STILL };
  let wide = 0;
  let tall = 0;
  let above = 0;
  let fetched = 0;
  let total = 0;
  let stage: Stage | undefined;
  let backdrop: HTMLCanvasElement | undefined;
  const warm = glow('255 226 176');
  const hot = glow('255 90 70');
  const picture = marley();
  /** Her legs, in between the steps that pixels can show. */
  let legs = 0;
  let sharp = 1;
  const from: Flyer[] = [];
  const rest: Flyer[] = [];
  const next: Flyer = { x: 0, y: 0 };
  const xs = new Float32Array(STARS);
  const ys = new Float32Array(STARS);
  const lit = new Float32Array(STARS);
  /** What she leaves behind where she ran. */
  const sparks = Array.from({ length: 40 }, () => ({ x: 0, y: 0, life: 0, size: 0 }));
  let spark = 0;
  let shed = 0;
  let heard = 0;
  const once = new Set<string>();
  const cue = (name: string, at: number, act: () => void) => {
    if (time < at || once.has(name)) return;
    once.add(name);
    act();
  };

  const landing = (place: number) => LIFTOFF + place * EACH + FLIGHT;
  const throwAt = () => landing(Math.max(0, Math.min(fetched, ORDER.length) - 1)) + 0.9;
  const whole = () => throwAt() + THROW;
  /** Next to Indy, then all the way to 1997. */
  const meets = () => stage!.seat - Math.min(118, wide * 0.3);
  const lasts = () => Math.min(4.2, Math.max(2, (meets() - END) / 320));
  const backAt = () => whole() + (stage?.calm ? 0.2 : RUNS + lasts() + LEAP);
  const caughtAt = () => backAt() + (stage?.calm ? 1.6 : DROPS + FALLS);
  const homeAt = () => caughtAt() + (stage?.calm ? 0.4 : THE_END);

  /** Everything she does, from the time alone. */
  function pose(dt: number) {
    const t = time - whole();
    dog.x = seat.x;
    dog.y = seat.y + 55 * seat.unit;
    // Now and then, both eyes.
    dog.blink = t > 1 && (time * 0.31) % 1 < 0.04 ? 1 : 0;
    dog.unit = seat.unit;
    dog.up = dog.pace = 0;
    dog.holds = t > 0 && time < caughtAt() - FALLS;
    dog.facing = 1;
    dog.tilt = smooth((t - 0.7) / 0.5) * (1 - 0.6 * smooth((t - 2.4) / 0.6)) * 0.2;
    if (stage!.calm || t < STANDS) return;
    if (time > backAt()) {
      // Look what I have.
      dog.tilt = -0.17 * smooth((time - backAt() - 0.1) / 0.5);
      dog.tilt *= 1 - 0.75 * smooth((time - caughtAt()) / 0.7);
      return;
    }
    dog.tilt *= 1 - smooth((t - STANDS) / 0.4);
    dog.blink = 0;
    const [x0, y0, x1] = [dog.x, dog.y, meets()];
    const run = lasts();
    const off = RUNS + run;
    dog.up = smooth((t - STANDS) / 0.7) * (1 - smooth((t - off - LEAP + 0.7) / 0.7));
    if (t < LANDS) {
      const p = smooth((t - SETS_OFF) / (LANDS - SETS_OFF));
      dog.x = mix(x0, x1, p);
      dog.y = mix(y0, stage!.ground(x1) - above, p ** 1.4);
      dog.unit = mix(seat.unit, SMALL, p ** 0.7);
      dog.pace = smooth((t - SETS_OFF) / 0.3) * (1 - smooth((t - LANDS + 0.3) / 0.3));
      dog.facing = x1 < x0 ? -1 : 1;
    } else if (t < off) {
      const p = clamp((t - RUNS) / run);
      // Off with a spring, and faster and faster.
      const far = p * p * (1.9 - 0.9 * p);
      dog.x = mix(x1, END, far);
      dog.y = level(dog.x);
      dog.unit = SMALL;
      dog.pace = smooth(p * 6);
      dog.facing = mix(1, -1, smooth((t - LANDS - 0.35) / 0.3));
    } else {
      const p = clamp((t - off) / LEAP);
      const eased = smooth(p);
      dog.x = mix(END, x0, eased);
      dog.y = mix(level(END), y0, 1 - (1 - eased) ** 1.6);
      dog.unit = mix(SMALL, seat.unit, eased);
      dog.pace = 1 - smooth(p * 1.4 - 0.4);
      dog.facing = mix(-1, 1, smooth(p * 5));
    }
    // On a phone there is hardly room for all of her.
    if (dog.facing > 0) dog.x = mix(dog.x, Math.min(dog.x, wide - 77 * dog.unit), dog.up);
    // A sheet of paper has no pixels from the side.
    if (inPixels() && Math.abs(dog.facing) < 0.4) dog.facing = dog.facing < 0 ? -0.4 : 0.4;
    legs += dt * 15;
    dog.stride = inPixels() ? Math.round(legs / STEP) * STEP : legs;
  }
  /** On her way, she is one of them. Sitting up there she is not. */
  const inPixels = () => dog.unit < seat.unit * 0.94;
  /** She runs over the months, not through every one. */
  function level(x: number) {
    let sum = 0;
    for (let k = -2; k <= 2; k++) sum += stage!.ground(x + k * 9);
    return Math.min(sum / 5, stage!.ground(x) + 6) - above;
  }

  return {
    get time() {
      return time;
    },
    get night() {
      return night;
    },
    /** Seconds in which he does something, for whoever draws him. */
    get throwAt() {
      return throwAt();
    },
    /** Seconds since she was whole. */
    get since() {
      return time < 0 ? -1 : time - whole();
    },
    get backAt() {
      return backAt();
    },
    get caughtAt() {
      return caughtAt();
    },
    get homeAt() {
      return homeAt();
    },
    get done() {
      return time > homeAt() + 0.6;
    },
    get missing() {
      return total - fetched;
    },
    /** She is down here, and running, and Indy can't be held back. */
    get running() {
      const t = time - whole();
      return !!stage && !stage.calm && time > 0 && t > RUNS + 0.12 && t < RUNS + lasts() + 0.9;
    },
    dog,

    begin(count: number, all: number, on: Stage) {
      time = 0;
      stage = on;
      fetched = count;
      total = all;
      heard = 0;
      once.clear();
      for (const it of sparks) it.life = 0;
      for (let i = 0; i < count; i++) {
        from[i] = { ...on.tail(i) };
        // They come down around him, on whatever is there.
        const x = on.seat - 20 - i * Math.min(7, (on.seat - 30) / count);
        rest[i] = { x, y: on.ground(x) - 3 };
      }
      sound.dusk();
    },
    end() {
      time = -1;
    },
    /** Where the star that this dot became is now, in the window. */
    star(place: number, into: Flyer) {
      if (place < ORDER.length) {
        into.x = xs[ORDER[place]];
        into.y = ys[ORDER[place]];
      } else spare(place, into);
    },
    fit(width: number, view: number, scale: number) {
      wide = width;
      tall = view;
      seat.unit = Math.min((width * 0.74) / 92, (view * 0.62) / 114, 4.4);
      seat.x = width * (width < 700 ? 0.5 : 0.6);
      seat.y = view * 0.43;
      sharp = scale;
      picture.fit(seat.unit, scale);
      backdrop = farStars(width, view, scale);
    },

    step(dt: number, top: number, events: Events) {
      above = top;
      for (const it of sparks) {
        if (it.life <= 0) continue;
        it.life -= dt * 0.5;
        it.y -= dt * 5;
      }
      if (time < 0) {
        night = Math.max(0, night - dt / 1.4);
        return;
      }
      time += dt;
      night = clamp(Math.max(night, time / 4.6));
      while (heard < fetched && time > landing(heard)) sound.star(heard++);
      const was = dog.x;
      pose(dt);
      const at = whole();
      cue('throw', throwAt(), events.thrown);
      cue('nose', at, () => {
        sound.chord();
        events.named();
      });
      cue('caught', caughtAt(), events.caught);
      cue('woof', at + 1.5, () => sound.woof(0.05));
      cue('answer', at + 2.1, events.woof);
      cue('home', homeAt(), events.home);
      if (stage!.calm) return;
      cue('stands', at + STANDS, events.stands);
      cue('met', at + LANDS, events.met);
      cue('runs', at + RUNS, () => sound.gallop(lasts()));
      cue('leapt', at + RUNS + lasts(), events.leapt);
      const t = time - at;
      if (t > SETS_OFF && time < backAt() - 0.6) {
        shed += Math.hypot(dog.x - was, 60 * dt);
        if (shed > 15) {
          shed = 0;
          const it = sparks[spark++ % sparks.length];
          it.x = dog.x - dog.facing * 30 * dog.unit + (Math.random() - 0.5) * 20;
          it.y = dog.y - Math.random() * 60 * dog.unit;
          it.life = 1;
          it.size = 0.25 + Math.random() * 0.4;
        }
      }
      if (t > RUNS && t < RUNS + lasts()) events.ran(was - AHEAD, dog.x - AHEAD);
    },

    /** Everything above the hills. `top` is how far down the page the window is. */
    draw(ctx: CanvasRenderingContext2D, top: number, width: number, view: number, hand: Flyer) {
      if (!night) return;
      const dark = smooth((night - 0.45) / 0.55);
      ctx.save();
      ctx.translate(0, top);
      ctx.globalAlpha = dark;
      if (backdrop) ctx.drawImage(backdrop, 0, 0, width, view);
      if (time < 0) {
        // She goes with the night, not before it.
        picture.draw(ctx, dog, sharp, dark * 0.86, inPixels());
        return ctx.restore();
      }

      const at = whole();
      const size = Math.min(1, 0.3 + 0.7 * ((dog.unit - 0.7) / Math.max(0.1, seat.unit - 0.7)));
      for (const it of sparks) if (it.life > 0) shine(it.x, it.y, it.size, it.life * 0.8);
      for (let i = 0; i < STARS; i++) {
        starAt(i, dog, next);
        xs[i] = next.x;
        ys[i] = next.y;
        const place = i === NOSE ? -1 : ORDER.indexOf(i);
        lit[i] =
          i === NOSE
            ? smooth((time - at) * 4)
            : place < fetched
              ? smooth((time - landing(place)) * 4)
              : 0;
      }
      const shown = smooth((time - at) / 1.6);
      const near = smooth(dog.up * 3) * (1 - smooth((dog.unit - 1) / 2));
      if (shown) {
        ctx.globalAlpha = dark * shown * 0.2;
        const halo = dog.unit * 190;
        ctx.drawImage(warm, dog.x - halo / 2, dog.y - dog.unit * 62 - halo / 2, halo, halo);
        // Up there the night shows through her. Down here she is as real as he is.
        picture.draw(ctx, dog, sharp, dark * shown * (0.86 + 0.14 * near), inPixels());
      }
      ctx.strokeStyle = '#ffe2b0';
      ctx.lineWidth = 1;
      drawLines(ctx, xs, ys, lit, dark * 0.5 * (1 - shown) * (1 - dog.up));

      const flying = Math.max(fetched, ORDER.length);
      for (let place = 0; place < flying; place++) {
        // More dots than she has stars: the others find a place of their own.
        this.star(place, next);
        if (place >= fetched) {
          const there = shown * 0.45 * (1 - near);
          if (there) shine(next.x, next.y, 0.5 * size, there * dark);
          continue;
        }
        const t = clamp((time - LIFTOFF - place * EACH) / FLIGHT);
        let { x, y } = next;
        if (t < 1) {
          const eased = 1 - (1 - t) ** 3;
          const [a, b] = [from[place], rest[place]];
          // The string goes slack: each drops where it hung, bounces, and lies there.
          const drop = clamp((time - 0.15 - place * 0.012) / 0.85);
          const down =
            drop < 0.6 ? (drop / 0.6) ** 2 : 1 - Math.sin(((drop - 0.6) / 0.4) * Math.PI) * 0.13;
          const stir = time > 1 ? Math.max(0, Math.sin(time * 9 - place * 0.8)) * 3 * (1 - t) : 0;
          x = mix(mix(a.x, b.x, smooth(drop)), next.x, eased);
          x += Math.sin(t * Math.PI) * 40 * (place % 2 ? 1 : -1);
          y = mix(mix(a.y, b.y, down) - stir - top, next.y, eased);
        }
        const flash = 1 + 1.6 * Math.max(0, 1 - Math.abs(time - landing(place)) * 3);
        const twinkle = 1 + 0.18 * Math.sin(time * 2.3 + place * 1.9);
        if (dark < 1) {
          // Still red by daylight.
          ctx.globalAlpha = 1 - dark;
          ctx.fillStyle = '#f00';
          ctx.beginPath();
          ctx.arc(x, y, 2.5, 0, 7);
          ctx.fill();
        }
        const star = ORDER[place];
        const base = star === 26 || star === 27 ? 1.1 : 0.85;
        shine(
          x,
          y,
          base * size * (t < 1 ? 1 : flash * twinkle),
          dark * (1 - near * 0.6) * (base > 1 ? 1 - dog.blink : 1)
        );
      }

      // The one he had all along.
      if (time > throwAt()) {
        const t = clamp((time - throwAt()) / THROW);
        const drop = stage!.calm
          ? smooth((time - caughtAt() + 1) / 1)
          : clamp((time - caughtAt() + FALLS) / FALLS);
        ballAt(dog, smooth((time - at - STANDS) / 0.8), next);
        let { x, y } = next;
        // As large as she is, or she would lose it.
        let r = Math.max(2.9, dog.unit * 2.6);
        if (t < 1) {
          x = mix(hand.x, x, t);
          y = mix(hand.y - top, y, t) - Math.sin(t * Math.PI) * view * 0.12;
          r = mix(2.9, r, t);
        } else if (drop) {
          x = mix(x, hand.x, stage!.calm ? drop : smooth(drop));
          y = mix(y, hand.y - top, stage!.calm ? drop : drop * drop);
          r = mix(r, 2.9, Math.sqrt(drop));
        }
        if (drop < 1) {
          const flash = 1 + 2 * Math.max(0, 1 - Math.abs(time - at) * 1.6);
          const w = r * 9 * flash;
          ctx.globalAlpha = 0.75;
          ctx.drawImage(hot, x - w / 2, y - w / 2, w, w);
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#f00';
          ctx.beginPath();
          ctx.arc(x, y, r, 0, 7);
          ctx.fill();
          ctx.globalAlpha = 0.8;
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.24, 0, 7);
          ctx.fill();
        }
        // She keeps the light of it.
        if (drop) shine(xs[NOSE], ys[NOSE] - dog.unit * 1.5, 0.7 * size, drop);
      }

      // Everyone home. Now and then the sky joins in.
      if (fetched === total) {
        const since = time - homeAt() - 1;
        const nth = Math.floor(since / 2.7);
        const t = (since - nth * 2.7) / 0.7;
        if (since > 0 && t < 1) {
          const x = width * (((nth * 0.618) % 0.7) + 0.05) + t * 190;
          const y = view * (((nth * 0.37) % 0.25) + 0.05) + t * 70;
          ctx.globalAlpha = Math.sin(t * Math.PI) * 0.9;
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - 46, y - 17);
          ctx.stroke();
        }
      }
      ctx.restore();

      function shine(x: number, y: number, size: number, alpha: number) {
        const w = 26 * size;
        ctx.globalAlpha = alpha;
        ctx.drawImage(warm, x - w / 2, y - w / 2, w, w);
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.8, 1.9 * Math.min(1.4, size)), 0, 7);
        ctx.fill();
      }
    },
    /** By her front paws, for her name. On a phone there is only room under them. */
    get label() {
      const under = wide - seat.x < 48 * seat.unit + 110;
      const x = under ? seat.x : seat.x + 50 * seat.unit;
      return { x, y: seat.y + 55 * seat.unit, under };
    },
  };

  function spare(place: number, into: Flyer) {
    into.x = wide * (((place * 0.381966) % 0.8) + 0.1);
    into.y = tall * (0.08 + ((place * 0.27) % 0.35));
  }
}
