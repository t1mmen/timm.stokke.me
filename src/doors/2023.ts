import type { Room } from '.';
import { pickUpIn, portrait, type Call } from './2023/elsewhere';
import { handset, HALF, keyAt, WHOLE, WIDTH } from './2023/handset';
import { inkwell } from './2023/ink';
import { jungle, type Jungle } from './2023/jungle';
import { operator } from './2023/operator';
import css from './2023/room.css?inline';
import { KEYS, music, PLAYERS, wire, type Beat } from './2023/sound';
import { switchboard } from './2023/switchboard';

const root = document.documentElement;
const main = document.querySelector('main')!;

/** Seconds of black before the drop, and how long after it keys do nothing: nobody stops hammering in time. */
const HUSH = 1.8;
const DEAF = 1600;

/** The zucchini in the photo, as a part of the frame: where the drawn one comes out. */
const IN_PHOTO = { x: 0.35, y: 0.43, height: 0.46, angle: -0.38 };

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

export function enter({ stage, signal, calm }: Room) {
  const photo = document.querySelector<HTMLElement>('.photos li:nth-child(3) figure')!;
  const others = [...document.querySelectorAll<HTMLElement>('.photos li')].filter(
    item => !item.contains(photo)
  );
  const photos = [photo, ...others];
  const exit = document.querySelector<HTMLElement>('.leave')!;
  exit.textContent = 'hang up';

  const style = make('style', '', css);
  const night = make('canvas', 'jungle');
  night.ariaHidden = 'true';
  night.hidden = true;
  const canvas = make('canvas', 'ink');
  canvas.ariaHidden = 'true';
  const answer = make('button', 'answer', 'pick up');
  answer.type = 'button';
  const captions = make('section', 'captions');
  captions.ariaLabel = 'The call';
  captions.hidden = true;
  const said = make('div', 'said');
  said.ariaHidden = 'true';
  const aloud = make('p', 'spoken');
  aloud.role = 'status';
  const choices = make('div', 'choices');
  const quiet = make('button', 'sound', 'mute');
  quiet.type = 'button';
  captions.append(said, aloud, choices, quiet);
  stage.append(style, night, canvas, captions);

  const timers = new Set<number>();
  function later(ms: number, then: () => void) {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      then();
    }, ms);
    timers.add(timer);
  }
  const wait = (ms: number) => new Promise<void>(done => later(ms, done));

  // --- What moves

  const moves = new Set<Animation>();
  /** Moves something on the page without leaving a mark on it. */
  function move(element: Element, frames: Keyframe[], options: number | KeyframeAnimationOptions) {
    const animation = element.animate(frames, options);
    moves.add(animation);
    animation.onfinish = animation.oncancel = () => moves.delete(animation);
    return animation;
  }

  const ink = inkwell(canvas, calm);
  /** Made when someone is put on hold, so it's ready long before the drop. */
  let scene: Jungle | undefined;
  let dusk: 'out' | 'on' | undefined;
  /** Tells the ink where the photo is now: on the page, or hanging in the jungle. */
  function track() {
    const { offsetWidth: width, offsetHeight: height } = photo;
    if (dusk === 'on' && scene) {
      const { x, y, tilt } = scene.star;
      return ink.follow(x, y, width, height, tilt);
    }
    const box = photo.getBoundingClientRect();
    let tilt = 0;
    let zoom = 1;
    if (moves.size || sways.length || stared.length) {
      const { a, b } = new DOMMatrixReadOnly(getComputedStyle(photo).transform);
      tilt = Math.atan2(b, a);
      zoom = Math.hypot(a, b);
    }
    return ink.follow(box.x + box.width / 2, box.y + box.height / 2, width, height, tilt, zoom);
  }
  const phone = handset(stage, signal, key => press(key));
  const grip = make('i', 'grip');
  phone.canvas.after(grip);
  phone.element.hidden = true;

  /** Where the zucchini is, where it wants to be, and how fast it's going: x, y, angle, size. */
  const place = [0, 0, 0, 1];
  const speed = [0, 0, 0, 0];
  const rest = [0, 0, 0, 1];
  const held = { x: 0, y: 0 };
  let half = false;
  /** Where the time strip starts. */
  let floor = 0;
  let lifted = false;

  function lay() {
    const width = innerWidth;
    const height = innerHeight;
    floor = height - document.querySelector('.strip')!.getBoundingClientRect().height;
    half = width < 930 || floor < 480;
    // A phone on its side: the zucchini stands next to the words instead of under them.
    const beside = half && width > height && floor < 480;
    stage.toggleAttribute('data-half', half);
    stage.toggleAttribute('data-beside', beside);
    root.toggleAttribute('data-lifted', lifted);
    // On a phone it sits next to the keys, across from the way out.
    if (lifted) (half ? stage : captions).append(quiet);
    const build = half ? HALF : WHOLE;
    const shown = HALF.rows + 3 * HALF.gap + HALF.key + 10;
    const unit = half
      ? Math.min(
          0.95,
          (width - 20) / WIDTH,
          (floor * (beside ? 0.98 : floor < 600 ? 0.54 : 0.62)) / shown
        )
      : Math.min(1.12, (floor - 8) / WHOLE.height);
    phone.lay(build, unit);
    stage.style.setProperty('--taken', `${Math.round(beside ? 250 * unit + 80 : shown * unit)}px`);
    const column = main.getBoundingClientRect();
    rest[0] = half
      ? beside
        ? width - 125 * unit - 76
        : width / 2
      : Math.min(
          width - 122 * unit - 14,
          column.right + Math.max(130 * unit, (width - column.right) / 2)
        );
    rest[1] = half ? floor - shown * unit : 4;
    rest[2] = half ? 0.02 : 0.06;
    ink.size(width, floor);
    track();
    canvas.style.height = night.style.height = `${floor}px`;
    if (scene) {
      scene.size(width, floor);
      scene.pad.x = rest[0];
      scene.pad.y = rest[1] + (build.rows + 1.5 * build.gap) * unit;
      if (dusk === 'on') scene.place();
    }
    wake();
  }

  function carry(dt: number) {
    let busy = false;
    for (let i = 0; i < 4; i++) {
      const goal = rest[i] + (i === 0 ? held.x : i === 1 ? held.y : i === 2 ? held.x * 0.0012 : 0);
      if (calm) {
        place[i] = goal;
        continue;
      }
      const stiff = i === 2 ? 70 : 95;
      const loss = i === 2 ? 5.5 : 11;
      speed[i] += ((goal - place[i]) * stiff - speed[i] * loss) * dt;
      place[i] += speed[i] * dt;
      const fine = i < 2 ? 1 : 300;
      if ((Math.abs(goal - place[i]) + Math.abs(speed[i]) * 0.1) * fine > 0.15) busy = true;
    }
    const middle = phone.element.offsetWidth / 2;
    phone.element.style.transform = `translate(${place[0] - middle}px, ${place[1]}px) rotate(${place[2]}rad) scale(${place[3]})`;
    phone.turn(0.4 - place[2] * 2.2, -0.45 - place[2] * 0.8, 0.6);
    return busy;
  }

  const glow = new Float32Array(12);
  const beats: Beat[] = [];
  let mouth = 0;
  let last = 0;
  let frame = 0;
  function wake() {
    if (!frame && !signal.aborted) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function tick(now: number) {
    const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (dusk === 'on') scene?.draw(dt);
    let busy = track();
    if (busy) ink.stir();
    const { x, y, width, height } = ink.frame;
    if (!lifted) {
      const sill = Math.min(y + height, floor - 36);
      answer.style.transform = `translate(calc(${x + width / 2}px - 50%), calc(${sill}px - 50%))`;
      for (const word of shouts) word.style.translate = `${x}px ${y}px`;
    } else {
      busy = carry(dt) || busy;
      if (staring) ink.stir();
      for (let i = 0; i < 12; i++)
        if (glow[i] > 0) {
          glow[i] = Math.max(0, glow[i] - dt * 3.4);
          phone.press(i, Math.min(1, glow[i]));
          busy = true;
        }
      if (mouth > 0) {
        mouth = Math.max(0, mouth - dt * 5);
        phone.speak(mouth);
        busy = true;
      }
      phone.draw();
      const tip = phone.tip.getBoundingClientRect();
      ink.end.x = tip.x;
      ink.end.y = tip.y;
    }
    while (beats.length && beats[0].at <= sound.context.currentTime) dance(beats.shift()!);
    busy = ink.tick(dt) || busy || beats.length > 0 || dusk === 'on' || staring;
    frame = busy ? requestAnimationFrame(tick) : 0;
  }

  // --- What is heard

  const context = new AudioContext();
  const sound = wire(context);
  const band = music(sound, beat => {
    beats.push(beat);
    wake();
  });
  const talk = operator({
    sound,
    caption: said,
    aloud,
    signal,
    onTalk: on => band.duck(on),
    onWord(place) {
      // Turns the page when the words run in under the captions.
      const under = place && place.getBoundingClientRect().bottom - captions.offsetTop + 12;
      if (under && under > 0 && performance.now() > turning) {
        turning = performance.now() + 700;
        scrollBy({ top: under + 90, behavior: calm ? 'auto' : 'smooth' });
      }
      mouth = 1;
      wake();
    },
  });
  let turning = 0;
  const audible = () => context.state === 'running';

  let muted = false;

  function mute(on: boolean) {
    muted = on;
    quiet.textContent = on ? 'unmute' : 'mute';
    sound.mute(on);
    talk.mute(on);
  }
  quiet.addEventListener('click', () => mute(!muted), { signal });

  // --- It rings

  const side = [-1, 1];
  let rings = 0;
  function ringOnce() {
    if (lifted) return;
    const turn = rings++;
    ink.grow(0.34 * rings);
    if (audible()) sound.ring();
    for (const [i, delay] of [0, 620].entries())
      later(delay, () => {
        if (lifted) return;
        ink.shout();
        shout(side[(turn + i) % 2], i);
        wake();
        if (calm) return;
        shake(photo, 1);
        others.forEach(item => shove(item, 1));
      });
    if (rings < 40) later(2700, ringOnce);
  }
  function shake(element: Element, strength: number) {
    move(
      element,
      Array.from({ length: 13 }, (_, i) => {
        const left = Math.sin((i / 12) * Math.PI) * strength * (i % 2 ? 1 : -1);
        return {
          transform: `translate(${left * 3.5}px, ${-Math.abs(left) * 3}px) rotate(${left * 2.6}deg)`,
        };
      }),
      { duration: 480 }
    );
  }
  /** Pushed away from the ringing, and back. */
  function shove(item: Element, strength: number) {
    const box = item.getBoundingClientRect();
    const { x, y, width, height } = ink.frame;
    const dx = box.x + box.width / 2 - x - width / 2;
    const dy = box.y + box.height / 2 - y - height / 2;
    const far = Math.hypot(dx, dy) || 1;
    const push = `translate(${(dx / far) * 9 * strength}px, ${(dy / far) * 9 * strength}px)`;
    move(
      item,
      [
        { transform: 'none' },
        { transform: push, offset: 0.25 },
        { transform: 'translate(0, 0)', offset: 0.6 },
        { transform: 'none' },
      ],
      { duration: 520, delay: far * 0.25, easing: 'ease-out' }
    );
  }
  /** They hang on the photo, which may still be scrolling into view. */
  const shouts = new Set<HTMLElement>();
  function shout(where: number, small: number) {
    const word = make('span', 'rrring', 'ring');
    word.ariaHidden = 'true';
    stage.append(word);
    const { x, y, width, height } = ink.frame;
    const box = word.getBoundingClientRect();
    const size = small ? 0.72 : 1;
    const edge = where < 0 ? x - box.width * 0.62 : x + width - box.width * 0.3;
    const left = Math.max(6, Math.min(innerWidth - box.width - 6, edge));
    // Off the top corner or over his sweater, so never on his face.
    const top = small ? height * 0.52 : box.height * -0.85;
    word.style.translate = `${x}px ${y}px`;
    shouts.add(word);
    const gone = () => {
      shouts.delete(word);
      word.remove();
    };
    const at = (scale: number, angle: number, rise = 0) =>
      `translate(${left - x}px, ${top - rise}px) rotate(${where * angle}deg) scale(${scale * size})`;
    const shiver = Array.from({ length: 8 }, (_, i) => ({
      transform: at(1 + (i % 2) * 0.05, i % 2 ? 13 : 7),
      opacity: 1,
      offset: 0.12 + i * 0.055,
    }));
    move(
      word,
      calm
        ? [
            { transform: at(1, 8), opacity: 0 },
            { transform: at(1, 8), opacity: 1, offset: 0.2 },
            { transform: at(1, 8), opacity: 0 },
          ]
        : [
            { transform: at(0.2, -20), opacity: 0 },
            ...shiver,
            { transform: at(1, 10, 6), opacity: 1, offset: 0.75 },
            { transform: at(1.1, 10, 40), opacity: 0 },
          ],
      { duration: calm ? 1800 : 1050, fill: 'both' }
    ).finished.then(gone, gone);
  }

  // --- You pick up

  async function pickUp() {
    if (lifted) return;
    lifted = true;
    context.resume().catch(() => {});
    talk.prime();
    sound.lift();
    sound.open(true);
    for (const animation of moves) animation.cancel();
    ink.grow(1);
    ink.shout();
    answer.remove();
    lay();
    const { x, y, width, height } = ink.frame;
    phone.element.hidden = false;
    const tall = phone.element.offsetHeight;
    place[3] = (height * IN_PHOTO.height) / (WHOLE.length * (tall / phone.build.height));
    place[0] = x + width * IN_PHOTO.x;
    // The transform turns around a point 40% down.
    place[1] = y + height * IN_PHOTO.y - tall * 0.4;
    place[2] = IN_PHOTO.angle;
    speed[1] = -900;
    speed[2] = 3;
    if (calm) carry(0);
    ink.end.x = place[0];
    ink.end.y = y + height * 0.3;
    ink.attach();
    wake();
    const seated = KEYS.length;
    for (let i = 0; i < seated; i++) phone.seat(i, calm ? 1 : 0);
    phone.pad.focus({ preventScroll: true });
    if (!calm) {
      await wait(520);
      for (let i = 0; i < seated; i++)
        seat(i, i * 45, 60 + [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19][i]);
      await wait(900);
    }
    captions.hidden = false;
    if (half) show(photo);
    desk.greet();
    clock();
  }
  /** Pops one slice into its hole. */
  function seat(i: number, delay: number, note: number) {
    later(delay, () => {
      sound.pop(note);
      const start = performance.now();
      const grow = () => {
        const t = Math.min(1, (performance.now() - start) / 240);
        // Goes past its size once before it settles.
        phone.seat(i, t === 1 ? 1 : 1 - (1 - t) ** 3 * Math.cos(t * 7));
        wake();
        if (t < 1 && !signal.aborted) requestAnimationFrame(grow);
      };
      grow();
    });
  }

  const began = { at: 0 };
  let shownUntil = 0;
  let held_ = false;
  /** The little screen shows how long you have been talking to a zucchini. */
  function clock() {
    began.at ||= performance.now();
    if (performance.now() > shownUntil) {
      const seconds = Math.floor((performance.now() - began.at) / 1000);
      phone.display.textContent = held_
        ? ticker()
        : `${`${Math.floor(seconds / 60)}`.padStart(2, '0')}:${`${seconds % 60}`.padStart(2, '0')}`;
    }
    later(held_ ? 260 : 500, clock);
  }
  const QUEUE = 'ON HOLD    YOU ARE NO. 1    STILL NO. 1    ';
  let turned = 0;
  function ticker() {
    if (calm || dusk) return 'ON HOLD';
    const from = turned++ % QUEUE.length;
    return (QUEUE + QUEUE).slice(from, from + 9);
  }
  function display(text?: string, ms = 2600) {
    phone.display.textContent = text ?? '';
    shownUntil = text ? performance.now() + ms : 0;
  }

  // --- You press things

  const COMMIT = 480;
  let burst = '';
  let trail = '';
  let pressed = 0;
  let quick = 0;
  let decide = 0;
  let deafUntil = 0;
  function press(key: string) {
    if (!lifted) return void pickUp();
    const i = KEYS.indexOf(key);
    const now = performance.now();
    if (i < 0) return;
    const gap = now - pressed;
    pressed = now;
    const enough = key === '*' && gap > 350;
    if (busyHands || (now < deafUntil && !(enough && dusk === 'on'))) return;
    glow[i] = 1.5;
    speed[2] += ((i % 3) - 1) * 0.25;
    speed[1] += 60;
    sound.touch(key);
    wake();
    if (desk.typing) return void desk.choose(key);
    if (staring) stare(false);
    if (!band.playing) talk.hush();
    if (gap > 2500) burst = trail = '';
    burst += key;
    trail = (trail + key).slice(-9);
    quick = gap < 190 ? quick + 1 : 0;
    display(burst.slice(-9));
    clearTimeout(decide);
    if (quick >= 8 && !band.playing) {
      quick = 0;
      burst = trail = '';
      return void desk.mash();
    }
    // Hammering spells years by accident. Dialling one never takes more than a few keys.
    const found = quick < 6 ? desk.find(trail) : undefined;
    if (found) {
      burst = trail = '';
      decide = window.setTimeout(found, 350);
      return;
    }
    if (band.playing) {
      burst = '';
      if (enough) desk.choose(key);
      else desk.improve();
      return;
    }
    const digits = burst;
    decide = window.setTimeout(
      () => {
        burst = '';
        if (digits.length === 1) desk.choose(digits);
        else desk.number(digits);
      },
      digits.length === 1 ? COMMIT : 1500
    );
  }

  let busyHands = false;
  /** Every key comes off and rolls about, then finds its way home. */
  async function scatter() {
    busyHands = true;
    if (calm) {
      for (let i = 0; i < KEYS.length; i++) phone.seat(i, 0);
      wake();
      await wait(2200);
      for (let i = 0; i < KEYS.length; i++) phone.seat(i, 1);
      wake();
      busyHands = false;
      return;
    }
    phone.draw(true);
    const unit = phone.element.offsetWidth / WIDTH;
    const loose = phone.buttons.map((button, i) => {
      const box = button.getBoundingClientRect();
      const size = box.width * 1.06;
      const [x, y] = keyAt(phone.build, i);
      const r = phone.build.key * 1.06;
      const picture = document.createElement('canvas');
      picture.width = picture.height = Math.round(2 * r * phone.dots);
      const pen = picture.getContext('2d')!;
      pen.arc(picture.width / 2, picture.width / 2, picture.width / 2 - 1, 0, 7);
      pen.clip();
      pen.drawImage(phone.canvas, (x - r) * -phone.dots, (y - r) * -phone.dots);
      pen.fillStyle = '#1d3315';
      pen.font = `700 ${26 * phone.dots}px ${getComputedStyle(button).fontFamily}`;
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.fillText(KEYS[i], picture.width / 2, picture.width / 2);
      phone.seat(i, 0);
      return ink.toss(
        picture,
        box.x + box.width / 2,
        box.y + box.height / 2,
        size,
        ((i * 37) % 100) * 8 - 560,
        -500 - ((i * 53) % 100) * 6
      );
    });
    speed[2] += 4;
    speed[1] -= 500;
    sound.pop(48);
    wake();
    await wait(2600);
    for (const [i, slice] of loose.entries()) {
      later(i * 80, () => {
        slice.home = () => {
          const box = phone.element.getBoundingClientRect();
          const [x, y] = keyAt(phone.build, i);
          return { x: box.x + box.width / 2 + (x - WIDTH / 2) * unit, y: place[1] + y * unit };
        };
        wake();
      });
      seat(i, i * 80 + 360, 60 + i);
    }
    await wait(loose.length * 80 + 700);
    busyHands = false;
  }

  // --- The page plays along

  let on: Element | null = null;
  function show(element: Element) {
    const section = element.closest('main > section')!;
    if (section !== on) {
      on?.removeAttribute('data-on-air');
      section.setAttribute('data-on-air', '');
      main.setAttribute('data-on-air', '');
      on = section;
    }
    const box = element.getBoundingClientRect();
    const room = captions.getBoundingClientRect().top;
    const top = box.height < room - 48 ? (room - box.height) / 2 : 24;
    scrollTo({ top: scrollY + box.top - Math.min(top, 96), behavior: calm ? 'auto' : 'smooth' });
    turning = performance.now() + 900;
    wake();
  }
  /** The drums, written out, for whoever has the sound off. */
  function drum(name: string) {
    let bar = said.querySelector<HTMLElement>('.drums');
    if (!bar || bar.childElementCount > 7) said.replaceChildren((bar = make('p', 'drums')));
    bar.querySelector('[data-now]')?.removeAttribute('data-now');
    const word = make('span', '', name);
    word.dataset.said = word.dataset.now = '';
    bar.append(' ', word);
  }
  let counted = 0;
  function dance({ weight, name }: Beat) {
    counted++;
    if (band.dropped) {
      if (dusk === 'on') scene?.hit(name ?? '');
      else if (!scene) ink.sprout(2);
      if (name && !talk.talking) drum(name);
    } else if (counted % 6 === 0) ink.bud();
    if (calm) return;
    speed[1] += 90 * weight;
    ink.nudge(band.dropped ? 1.6 : weight * 1.8);
    mouth = Math.max(mouth, weight * 0.6);
    if (!band.dropped) {
      // It leans with the photos, on the slow beats.
      if (weight === 0.5) speed[2] += counted % 4 === 1 ? 0.75 : -0.75;
      return;
    }
    speed[2] += (Math.random() - 0.5) * 3.4 * weight;
    for (const i of [0, 1]) glow[Math.floor(Math.random() * 12)] = 1.3 - i * 0.4;
    if (name === 'ka' && !scene) ink.shout();
  }

  /** Everybody in the photos is on hold too. */
  let sways: Animation[] = [];
  function sway(on: boolean) {
    for (const [i, old] of sways.entries()) {
      const from = getComputedStyle(photos[i]).transform;
      old.cancel();
      if (!dusk) move(photos[i], [{ transform: from }, { transform: 'none' }], 400);
    }
    sways = [];
    if (!on || calm) return;
    const bar = (60 / 116) * 2000;
    sways = photos.map(item =>
      item.animate(
        [
          { transform: 'translate(-5px, 3px) rotate(-3deg)', easing: 'ease-in' },
          { transform: 'translate(0, -5px) rotate(0deg)', easing: 'ease-out' },
          { transform: 'translate(5px, 3px) rotate(3deg)' },
        ],
        { duration: bar, iterations: Infinity, direction: 'alternate', iterationStart: 0.5 }
      )
    );
  }

  /** Slowly in on him, frame and all, and quickly out again. */
  let staring = false;
  let stared: Animation[] = [];
  function stare(on: boolean) {
    if (on === staring) return;
    staring = on;
    if (!on) {
      for (const old of stared) {
        old.updatePlaybackRate(-7);
        old.onfinish = () => {
          old.cancel();
          stared = stared.filter(one => one !== old);
        };
      }
      return wake();
    }
    const { x, y, width, height } = ink.frame;
    const room = captions.getBoundingClientRect().top - 26;
    const zoom = Math.max(1.1, Math.min(room / (height * (half ? 0.45 : 1)), 1.75));
    const middle = half ? innerWidth / 2 : x + width / 2;
    const top = Math.max(14, (room - height * zoom) / 2);
    const to = `translate(${middle - x - width / 2}px, ${top + (height * zoom) / 2 - y - height / 2}px) scale(${zoom})`;
    const slow = { duration: 7000, fill: 'both', easing: 'cubic-bezier(.45,0,.3,1)' } as const;
    stared = others.map(item => item.animate([{ opacity: 1 }, { opacity: 0.12 }], slow));
    const above = [{ zIndex: 2 }, { zIndex: 2 }];
    stared.push(photo.closest('li')!.animate(above, slow));
    if (!calm) stared.push(photo.animate([{ transform: 'none' }, { transform: to }], slow));
    wake();
  }

  /** Black, one line, and then the other song in another place. */
  function drop() {
    const now = performance.now();
    deafUntil = now + HUSH * 1000 + DEAF;
    prepare();
    held_ = true;
    // The last key gets to ring for a moment.
    later(280, () => {
      band.drop(HUSH - 0.28);
      if (!scene) return;
      night.hidden = false;
      scene.black();
      dusk = 'out';
      root.dataset.dusk = 'out';
      sway(false);
      ink.wither();
    });
    later(HUSH * 1000, () => {
      if (!scene || !dusk) return;
      dusk = 'on';
      root.dataset.dusk = '';
      phone.dusk(true);
      scene.place();
      scene.begin();
      speed[1] -= 700;
      speed[2] += 5;
      wake();
    });
  }
  function prepare() {
    if (scene) return;
    const pictures = photos.map(item => item.querySelector('img')!);
    scene = jungle(night, pictures, calm);
    if (!scene) return;
    lay();
    // Nobody sees this one. It makes the browser do its compiling now.
    scene.place();
    scene.draw(0);
  }
  /** Back to the plain page in one frame. */
  function daylight() {
    if (!dusk) return;
    dusk = undefined;
    delete root.dataset.dusk;
    night.hidden = true;
    phone.dusk(false);
    wake();
  }

  const chosen = new Map<string, HTMLElement>();
  const desk = switchboard({
    voice: talk,
    sound,
    music: band,
    offer(options, note) {
      chosen.clear();
      const list: HTMLElement[] = [];
      for (const [key, label] of options) {
        const button = make('button', '');
        button.type = 'button';
        button.append(make('kbd', '', key), label);
        button.addEventListener('click', () => press(key));
        chosen.set(key, button);
        list.push(button);
      }
      if (note) {
        const hint = make('span', 'hint', note);
        chosen.set('note', hint);
        list.push(hint);
      }
      choices.replaceChildren(...list);
    },
    point(key) {
      for (const [name, element] of chosen)
        element.toggleAttribute('data-now', name === (key === 'year' ? 'note' : key));
      if (key === 'year' && !calm)
        document.querySelectorAll('.stops a').forEach((stop, i) => {
          const hop = [
            { transform: 'none' },
            { transform: 'translateY(-9px)' },
            { transform: 'none' },
          ];
          move(stop, hop, { duration: 380, delay: 500 + i * 110, easing: 'ease-out' });
        });
      const i = key ? KEYS.indexOf(key) : -1;
      if (i >= 0 && key!.length === 1) {
        glow[i] = 2.6;
        wake();
      }
    },
    show,
    display: text => display(text, 9000),
    draft(text) {
      if (text === undefined) return;
      const words = make('p', 'draft', text);
      said.replaceChildren(words);
      display(text.slice(-9) || 'REC', 60000);
    },
    wiggle(figure) {
      if (!calm) shake(figure, 1);
    },
    scatter,
    drop,
    stare,
    improve() {
      if (band.dropped) {
        scene?.hit(Math.random() < 0.5 ? 'ka' : 'boom');
        return PLAYERS.length;
      }
      const players = band.improve();
      ink.sprout(3);
      ink.nudge(4);
      ink.bud();
      for (const one of sways) one.updatePlaybackRate(band.pace);
      speed[2] += players % 2 ? 1.6 : -1.6;
      const list = make('p', 'players');
      for (const [i, [name]] of PLAYERS.slice(0, players).entries()) {
        const word = make('span', '', name);
        word.dataset.said = '';
        if (i === players - 1) word.dataset.now = '';
        list.append(' ', word);
      }
      said.replaceChildren(list);
      display(`MUSIC +${players}`, 5000);
      wake();
      return players;
    },
    hold(on) {
      if (on === held_) return;
      held_ = on;
      shownUntil = 0;
      sway(on);
      if (on) {
        counted = turned = 0;
        later(300, ink.ready);
        later(700, prepare);
        return band.start();
      }
      if (band.playing) band.stop();
      daylight();
      ink.wither();
      wake();
    },
    charge(on) {
      ink.charge(on ? 1 : 0);
      // In time with the tones in `modem`.
      for (const at of [0, 400, 1200, 1850, 2120, 2420, 2680, 2980, 3300, 3560])
        later(at, () => {
          ink.shout();
          wake();
          if (calm) return;
          if (dusk) return scene?.hit(at % 800 ? 'boom' : 'ka');
          shake(photo, 0.7);
          for (const item of others) shove(item, 0.6);
        });
    },
    answers: year => year !== '2023' && !!stopFor(year),
    travel(year) {
      const tall = phone.element.offsetHeight;
      call = {
        year,
        sound,
        over: () => void context.close().catch(() => {}),
        muted,
        calm,
        picture: portrait(phone, year),
        build: phone.build,
        unit: tall / phone.build.height,
        x: place[0],
        y: place[1],
        angle: place[2],
        floor,
      };
      stopFor(year)?.click();
    },
  });
  const stopFor = (year: string) => document.querySelector<HTMLElement>(`[data-stop="${year}"]`);
  /** Set once the other year has been dialled and is on its way. */
  let call: Call | undefined;

  // --- Hands, keys and windows

  answer.addEventListener('click', pickUp, { signal });
  photo.addEventListener('click', () => pickUp(), { signal });
  addEventListener(
    'keydown',
    event => {
      if (event.metaKey || event.ctrlKey || event.altKey || !lifted) return;
      const { key } = event;
      if (KEYS.includes(key) && key.length === 1) {
        if (!event.repeat) press(key);
      } else if (desk.typing && (key === 'Backspace' || (key.length === 1 && key !== ' ')))
        desk.write(key);
      else if (desk.typing && key === ' ' && !(event.target instanceof HTMLButtonElement))
        desk.write(key);
      else return;
      event.preventDefault();
    },
    { signal }
  );

  let from: { id: number; x: number; y: number } | undefined;
  grip.addEventListener(
    'pointerdown',
    event => {
      from = { id: event.pointerId, x: event.clientX, y: event.clientY };
      grip.setPointerCapture(event.pointerId);
    },
    { signal }
  );
  grip.addEventListener(
    'pointermove',
    event => {
      if (event.pointerId !== from?.id) return;
      held.x = event.clientX - from.x;
      held.y = event.clientY - from.y;
      wake();
    },
    { signal }
  );
  for (const type of ['pointerup', 'pointercancel'] as const)
    grip.addEventListener(
      type,
      () => {
        from = undefined;
        held.x = held.y = 0;
        wake();
      },
      { signal }
    );

  addEventListener(
    'scroll',
    () => {
      if (dusk === 'on') scene?.place(false);
      wake();
    },
    { signal, passive: true }
  );
  addEventListener(
    'pointermove',
    event => {
      if (dusk && !calm)
        scene?.lookAt((event.clientX / innerWidth) * 2 - 1, (event.clientY / floor) * 2 - 1);
    },
    { signal, passive: true }
  );
  addEventListener('resize', lay, { signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      talk.sleep(document.hidden);
      if (document.hidden) context.suspend().catch(() => {});
      else {
        context.resume().catch(() => {});
        wake();
      }
    },
    { signal }
  );

  const scrolled = scrollY;
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    clearTimeout(decide);
    for (const timer of timers) clearTimeout(timer);
    for (const animation of [...moves, ...sways, ...stared]) animation.cancel();
    band.stop();
    scene?.end();
    root.removeAttribute('data-lifted');
    delete root.dataset.dusk;
    main.removeAttribute('data-on-air');
    on?.removeAttribute('data-on-air');
    if (!call) {
      context.close().catch(() => {});
      return scrollTo({ top: scrolled, behavior: 'instant' });
    }
    pickUpIn(call);
    // The time machine keeps your place on the page. A call lands at the front door,
    // so this has to run after it, and before the new page is shown.
    queueMicrotask(() => scrollTo({ top: 0, behavior: 'instant' }));
  });

  lay();
  const box = photo.getBoundingClientRect();
  if (box.top < 60 || box.bottom > floor - 40)
    scrollTo({
      top: scrollY + box.top - Math.max(24, (floor - box.height) / 2),
      behavior: calm ? 'auto' : 'smooth',
    });
  stage.insertBefore(answer, captions);
  answer.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  later(calm ? 0 : 150, ringOnce);
}
