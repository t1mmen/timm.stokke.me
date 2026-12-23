/**
 * Where is tiny timm? He is the i in "tiny". He climbs out of the word, and from
 * then on the page is ground: every line, heading and photo, just as they lie.
 * All its full stops wake up. He fetches them, and at the bottom there is a use for them.
 */
import type { Room } from '.';
import { company } from './2003/company';
import { evening } from './2003/evening';
import { readHands } from './2003/hands';
import { fling, move, newHero, type Hero } from './2003/hero';
import { looseType } from './2003/letters';
import { readLevel, type Dot, type Ledge, type Picture } from './2003/level';
import { FLIES, sketch } from './2003/sketch';
import { makeSound } from './2003/sound';
import { crown, drawSprite, drawSprites, type Frame } from './2003/sprites';

const root = document.documentElement;
const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const smooth = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));

/** The canvas is this much taller than the window, both ways, so scrolling by hand stays glued. */
const SPARE = 180;
/** He steps out of the word after this, and grows in jerks while in the air. */
const CLIMBS_OUT = 0.95;
const GROWTH = [0.3, 0.55, 0.42, 0.8, 0.62, 1];
const GROW_EVERY = 0.085;
const RED = '#f00';
/** Seconds in which the morning goes up the page. */
const GLIDE = 4;
/** Evening has to be earned. This many are enough for a face. */
const ENOUGH = 20;

export function enter({ stage, signal, calm }: Room) {
  const thumbs = matchMedia('(pointer: coarse)').matches;
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string) => {
    const el = document.createElement(tag);
    el.className = name;
    stage.append(el);
    return el;
  };
  const sunset = make('div', 'sunset');
  const nightfall = make('div', 'nightfall');
  const pad = thumbs ? make('div', 'pad') : undefined;
  const plotted = sketch(make('canvas', 'sketch'), calm);
  const canvas = make('canvas', 'timm');
  const bubble = make('p', 'bubble');
  const fin = make('p', 'fin');
  const mute = make('button', 'mute');
  bubble.setAttribute('role', 'status');
  bubble.hidden = fin.hidden = true;
  canvas.tabIndex = -1;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Tiny Timm, running around on the page');
  const ctx = canvas.getContext('2d')!;

  const art = drawSprites();
  const sound = makeSound(signal);
  let level = readLevel();
  let type = looseType(level);
  const { word, index } = level.letter;
  const origin = { x: word.x + (word.at[index] + word.at[index + 1]) / 2, y: word.baseline };
  const hero = newHero(origin.x, origin.y);
  const hands = readHands(hero, pad, signal);
  const crowd = company(hero);
  const { indy } = crowd;
  const dusk = evening(sound);
  const phone = level.photos.find(({ el }) => /zucchini|courgette/i.test(el.alt))?.el;

  // ── The window ───────────────────────────────────────────────────────────

  let scale = 1;
  let view = 0;
  let canvasTop = -1;
  let canvasTall = 0;
  let eye = scrollY;
  /** Someone scrolled to look around. The page waits for him to move. */
  let looking = false;

  function fit() {
    const strip = document.querySelector('.strip')!.getBoundingClientRect();
    view = strip.top;
    gauge = document.querySelector('.plot')!.getBoundingClientRect();
    canvasTall = Math.min(level.height, innerHeight + SPARE * 2);
    // A big screen gets softer dots, not fewer frames.
    scale = Math.min(devicePixelRatio, 2, Math.sqrt(9e6 / (level.width * canvasTall)));
    canvas.width = Math.round(level.width * scale);
    canvas.height = Math.round(canvasTall * scale);
    canvas.style.width = `${level.width}px`;
    canvas.style.height = `${canvasTall}px`;
    stage.style.height = `${level.height}px`;
    canvasTop = -1;
    dusk.fit(level.width, view, scale);
    plotted.fit();
    if (level.bed && indy.mode === 'bed') {
      indy.x = level.bed.right - 28;
      indy.y = level.bed.top;
    }
    for (const dot of level.dots) type.take(dot.range);
    // And the i, which is him.
    type.take(letterRange);
    level.letter.word.gone |= 1 << index;
    level.letter.word.stops |= 1 << index;
  }

  let settling = 0;
  const later = () => {
    clearTimeout(settling);
    settling = window.setTimeout(remeasure, 120);
  };
  // The numbers by year fold open, and make the page longer.
  const watch = new ResizeObserver(later);
  let measured = `${root.clientWidth} ${innerHeight} ${root.scrollHeight}`;
  function remeasure() {
    const now = `${root.clientWidth} ${innerHeight} ${root.scrollHeight}`;
    if (signal.aborted || now === measured) return;
    measured = now;
    const on = hero.word && level.words.indexOf(hero.word);
    const across = hero.x / level.width;
    type.settle();
    // Let the page be as short as it wants before measuring it.
    stage.style.height = '0';
    level = readLevel(level);
    if (act === 'play')
      for (const dot of level.dots) if (dot.since === Infinity) dot.since = clock + 0.3;
    type = looseType(level);
    fit();
    const same = on === undefined ? undefined : level.words[on];
    hero.x = same ? same.x + same.width / 2 : across * level.width;
    hero.y = same ? same.y - 8 : Math.min(hero.y, level.hills[Math.round(hero.x)] - 4);
    hero.mode = 'air';
    hero.ledge = hero.word = hero.photo = hero.through = undefined;
    crowd.reset();
  }
  watch.observe(document.body);
  addEventListener('resize', later, { signal });

  const letterRange = new StaticRange({
    startContainer: word.range.startContainer,
    startOffset: word.range.startOffset + index,
    endContainer: word.range.startContainer,
    endOffset: word.range.startOffset + index + 1,
  });

  // ── What he says ─────────────────────────────────────────────────────────

  const lines: { text: string; till: () => boolean }[] = [];
  let since = 0;
  function say(text: string, till: () => boolean) {
    lines.push({ text, till });
    if (lines.length === 1) since = clock;
  }
  function talk() {
    const line = lines[0];
    if (line && line.till()) {
      lines.shift();
      since = clock;
    }
    const text = lines[0]?.text ?? '';
    if (bubble.textContent !== text) {
      bubble.textContent = text;
      bubble.hidden = !text;
      bubbleWide = bubble.offsetWidth;
      bubbleTall = bubble.offsetHeight;
    }
    if (!text) return;
    let x = clamp(hero.x - 4, 6, level.width - bubbleWide - 6);
    let y = hero.y - 62 - bubbleTall;
    // No room over his head: next to it, then.
    const beside = y < scrollY + 3;
    if (beside) {
      y = scrollY + 3;
      x = hero.x + 26 + bubbleWide > level.width ? hero.x - 26 - bubbleWide : hero.x + 26;
    }
    bubble.toggleAttribute('data-beside', beside);
    bubble.style.setProperty('--tail', `${clamp(hero.x + 5 - x, 8, bubbleWide - 18).toFixed(1)}px`);
    bubble.style.transform = `translate(${x.toFixed(1)}px, ${(y + aside()).toFixed(1)}px)`;
  }
  let bubbleWide = 0;
  let bubbleTall = 0;

  // ── What happens to him ──────────────────────────────────────────────────

  let clock = 0;
  let act: 'word' | 'leap' | 'play' | 'short' | 'end' = 'word';
  /** When he sat down too early, and when the morning came. */
  let sat = 0;
  let woke = -9;
  let dots = 0;
  let squash = 0;
  let squashing = 0;
  let ran = 0;
  let jumps = 0;
  let stomps = 0;
  let sawHills = false;
  let left = true;
  /** The show is over, and nothing is held down. */
  let ready = false;
  let snoring = 0;
  /** The dot on his hat has a mind of its own. */
  const pom = { x: origin.x, y: origin.y - 9, vx: 0, vy: 0, on: true };

  const dust = Array.from({ length: 28 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, ink: '' }));
  let puff = 0;
  function kick(count: number, vx: number, vy: number, ink: string) {
    if (calm) return;
    for (let i = 0; i < count; i++) {
      const bit = dust[puff++ % dust.length];
      bit.x = hero.x + (Math.random() - 0.5) * 14;
      bit.y = hero.y - 1;
      bit.vx = vx * (0.3 + Math.random()) + (Math.random() - 0.5) * 70;
      bit.vy = -vy * Math.random();
      bit.life = 0.25 + Math.random() * 0.25;
      bit.ink = ink;
    }
  }

  const told = {
    jumped({ x, vx }: Hero) {
      jumps++;
      squashing -= 9;
      sound.jump();
      kick(4, -vx * 0.2, 40, '#bbb');
      if (under && !calm) type.press(under, x, 70);
    },
    /** Nothing is as much fun as going the wrong way through a paragraph. */
    broke({ x, stomp }: Hero, ledge: Ledge) {
      stomps++;
      sound.crunch(stomp);
      squashing += 7;
      const photo = !ledge.words.length && photoAt(ledge, x);
      if (photo) knock(photo, 2.2);
      // What he shakes loose comes along.
      for (const dot of level.dots)
        if (awake(dot) && Math.abs(dot.x - x) < 58 && Math.abs(dot.y - ledge.y - 6) < 12)
          fetch(dot);
      if (calm) return;
      kick(5, 0, 150, '#bbb');
      type.press(ledge, x, 330 + stomp * 25);
      type.tear(ledge, x, stomp);
    },
    landed(hero: Hero, speed: number) {
      const { ledge, word, x, vx } = hero;
      sound.land(speed);
      squashing += speed / 46;
      if (act === 'leap') arrive();
      if (speed > 220) kick(5, 0, 60, '#bbb');
      if (word?.spring && speed > 120) {
        // That one was always going to go off.
        hero.mode = 'air';
        hero.vy = -Math.min(860, Math.max(640, speed * 1.25));
        hero.ledge = hero.word = undefined;
        sound.boing();
        if (calm) return;
        type.press(ledge!, x, 240);
        return type.knock(ledge!, x, 6, vx, 330);
      }
      const photo = !word && ledge && photoAt(ledge, x);
      if (photo) {
        knock(photo, speed / 260);
        if (photo.el === phone) answer();
      }
      if (!ledge || calm) return;
      type.press(ledge, x, speed * 0.3);
      if (speed > 260) type.knock(ledge, x, Math.floor(speed / 130), vx, 60 + speed * 0.35);
    },
    grabbed({ photo }: Hero) {
      sound.grab();
      knock(photo!, 1);
      if (photo!.el === phone) answer();
    },
    slid: () => sound.slide(),
    bonked() {
      squashing += 6;
      sound.bonk();
    },
    bounced() {
      squashing -= 7;
      sound.boing();
    },
  };
  let under = hero.ledge;
  const photoAt = ({ y }: Ledge, x: number) =>
    level.photos.find(({ top, left, right }) => top === y && x > left - 9 && x < right + 9);

  /** Pictures end up hanging a little crooked. They are put straight when he goes. */
  const swings = new Map<HTMLElement, Animation>();
  const leans = new Map<HTMLElement, number>();
  function knock({ el, left, right }: Picture, force: number) {
    if (calm) return;
    const from = leans.get(el) ?? 0;
    const push = clamp((hero.x - (left + right) / 2) / ((right - left) / 2), -1, 1) || 0.3;
    const to = clamp(from + push * force * 0.9, -3.2, 3.2);
    leans.set(el, to);
    if (Math.abs(to - from) > 0.4) sound.knock();
    const rotate = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      return `${(to + ((from - to) * Math.cos(t * 14) + push * force * 2.4 * Math.sin(t * 14)) * (1 - t) ** 2).toFixed(2)}deg`;
    });
    const swing = el.animate(
      { rotate, transformOrigin: ['50% 0', '50% 0'] },
      { duration: 1100, fill: 'forwards' }
    );
    swings.get(el)?.cancel();
    swings.set(el, swing);
  }

  /** What he holds in that photo is not a phone. It rings anyway. */
  let rings = 0;
  let answered = !phone;
  let ringing: Animation | undefined;
  function answer() {
    if (answered) return;
    answered = true;
    ringing?.cancel();
    sound.pickUp();
    say('my line is wide open.', () => clock - since > 2.6);
  }
  function ring() {
    if (answered || act !== 'play' || clock < rings || hero.flung) return;
    const { top, bottom } = level.photos.find(({ el }) => el === phone)!;
    if (top > scrollY + view - 40 || bottom < scrollY + 60) return;
    rings = clock + 2.6;
    sound.ring();
    if (calm) return;
    const shiver = Array.from({ length: 27 }, (_, i) =>
      i % 26 === 0 || (i > 11 && i < 15) ? '0 0' : `${i % 2 ? 2 : -2}px ${i % 4 < 2 ? 1 : -1}px`
    );
    ringing = phone!.animate({ translate: shiver }, { duration: 760 });
  }

  /** The years nod as he runs past them. */
  const years = [...document.querySelectorAll<HTMLElement>('.stops a')];
  function passYears(from: number, to: number) {
    years.forEach((year, i) => {
      const at = Number(year.style.getPropertyValue('--at')) * gauge.width + gauge.left;
      if (from < at === to < at) return;
      sound.year(i);
      if (calm) return;
      year.animate(
        { transform: ['none', 'translateY(-7px) scale(1.25)', 'none'] },
        { duration: 420, easing: 'cubic-bezier(.3,0,.2,1)' }
      );
    });
  }
  let gauge = new DOMRect();

  /** The page notices. */
  function arrive() {
    act = 'play';
    for (const dot of level.dots)
      dot.since = calm ? clock : clock + Math.hypot(dot.x - hero.x, dot.y - hero.y) / 1000;
    say('here.', () => clock - since > 1.2 || ran > 30 || jumps > 0);
    say(
      thumbs
        ? 'hold to run, tap to jump,\nswipe down to stomp.\nfetch the dots.'
        : 'arrows, or hold the mouse.\ndown is a stomp.\nfetch the dots.',
      // Long enough to read, and gone as soon as he can do it.
      () => clock - since > ((ran > 60 && jumps + stomps > 0) || ran > 400 || stomps > 1 ? 2.4 : 14)
    );
  }

  /** Stuck on top of a dot, he looks at it, and says how. Until someone has done it once. */
  let peering = 0;
  let hints = 0;
  function peer(dt: number) {
    if (stomps || hints > 2 || act !== 'play') return void (peering = 0);
    if (hero.mode !== 'ground' || !hero.ledge) return;
    // Or he has been at it for a while, and never got down.
    let under = clock > 18;
    for (const dot of level.dots) {
      const down = dot.y - hero.y;
      if (awake(dot) && Math.abs(dot.x - hero.x) < 40 && down > 13 && down < 190) under = true;
    }
    if (under || peering < 0) peering += dt;
    else peering = 0;
    if (peering < 2 || lines.length) return;
    hints++;
    peering = -6;
    const how = { keys: 'down.', mouse: 'down. hold it below me.', thumbs: 'swipe down.' };
    say(how[hands.kind], () => stomps > 0 || clock - since > 4);
  }

  function fetch(dot: Dot) {
    dot.place = dots++;
    dot.since = clock;
    sound.dot(dot.place);
    plotted.plot(dot.place, clock);
    if (dots === level.dots.length)
      say("that's all of them. now down.", () => clock - since > 3 || !!sawHills);
    else if (dots === ENOUGH) {
      lines.length = 0;
      sound.chord();
      say("that's enough for a face.\nno nose, though.", () => clock - since > 3 || act === 'end');
      if (!sawHills) say('down to now, then.', () => clock - since > 2.4 || !!sawHills);
    }
  }
  const awake = (dot: Dot) => dot.place < 0 && clock >= dot.since + 0.2;

  /** Too few. The sky doesn't fall for it, and `now` won't have him yet. */
  function fallShort() {
    act = 'short';
    sat = clock;
    left = false;
    lines.length = 0;
    say(`needs ${ENOUGH} dots. I have ${dots || 'none'}.`, () => clock - since > 4);
    for (let i = 0; i < Math.min(2, dots); i++) sound.fizzle(i * 2);
  }
  function kickOut() {
    act = 'play';
    left = true;
    const inside = Math.min(level.right - 40, level.summit - 70);
    fling(hero, inside, 1080, 1.15);
    squashing -= 12;
    sound.boing();
    kick(8, 0, 160, '#bbb');
    if (!calm)
      years
        .at(-1)
        ?.animate(
          { transform: ['none', 'translateY(-58px) scale(1.5)', 'translateY(6px)', 'none'] },
          { duration: 560, easing: 'cubic-bezier(.2,0,.2,1)' }
        );
  }

  function finish() {
    act = 'end';
    left = ready = false;
    crowd.seated = true;
    lines.length = 0;
    root.toggleAttribute('data-night', true);
    fin.hidden = true;
    const place = { x: 0, y: 0 };
    dusk.begin(dots, level.dots.length, {
      calm,
      seat: Math.min(level.summit, level.width - 30),
      ground: x => level.hills[Math.round(clamp(x, 0, level.width))],
      tail(i) {
        const spot = crowd.dot(level, i);
        place.x = spot.x;
        place.y = spot.y - 3;
        return place;
      },
    });
    // Never woken up, she comes running anyway.
    if (indy.mode === 'bed') indy.x = -40;
    indy.mode = 'come';
  }
  function morning() {
    act = 'play';
    crowd.seated = false;
    if (!dusk.missing) goHome();
    dusk.end();
    pom.on = true;
    fin.hidden = true;
    root.removeAttribute('data-night');
    if (dusk.missing) say('the rest are further up.', () => clock - since > 2.5);
  }

  /** Where each star was when the sun came up. */
  const stars = new Float32Array(level.dots.length * 2);
  /** Every full stop goes back to the end of its own sentence, and the page is a page again. */
  function goHome() {
    woke = clock;
    const spot = { x: 0, y: 0 };
    for (const dot of level.dots) {
      dusk.star(dot.place, spot);
      const i = level.dots.indexOf(dot) * 2;
      stars[i] = spot.x;
      stars[i + 1] = spot.y;
      dot.place = -1;
      dot.since = Infinity;
    }
    dots = ticks = 0;
    plotted.clear();
  }
  let ticks = 0;
  /** The one at the top of the page has the longest way. */
  const homing = (dot: Dot) => clamp((clock - woke - 0.5 - (1 - dot.y / level.height) * 1.9) / 0.9);

  // ── Every frame ──────────────────────────────────────────────────────────

  function step(dt: number) {
    clock += dt;
    hands.tick(dt);
    if (act === 'word') {
      if (clock > (calm ? 0.1 : CLIMBS_OUT)) {
        act = 'leap';
        hero.vy = -400;
        hero.mode = 'air';
        pom.vy = -300;
      }
      return;
    }
    if (act === 'leap') {
      // Out over the words to come down on "timm".
      hero.x += 42 * dt;
      hero.vx = 0;
      hands.run = 0;
      hands.jump = true;
      hands.pressed = Infinity;
      hands.up = hands.down = false;
      hands.dive = Infinity;
    }
    if (gliding()) hands.still();
    if (act === 'short') {
      hands.still();
      hero.facing = -1;
      hero.vx = 0;
      if (clock - sat > (dots ? 2.9 : 2.2)) kickOut();
    }
    if (act === 'end') {
      const seat = Math.min(level.summit, level.width - 30);
      const asked = hands.run !== 0 || hands.pressed < 0.1;
      // A key still held from the way here doesn't count.
      if (dusk.done && !asked) ready = true;
      if (ready && asked) morning();
      else {
        hands.still();
        hero.vx = 0;
        hero.x += clamp(seat - hero.x, -90 * dt, 90 * dt);
        if (Math.abs(seat - hero.x) < 1) hero.facing = -1;
        else hero.stride += 90 * dt;
      }
    }
    under = hero.ledge;
    const x = hero.x;
    move(hero, hands, level, told, dt);
    if (hero.mode === 'ground') ran += Math.abs(hero.x - x);
    type.step(hero, calm ? 0 : dt);
    crowd.step(level, dt);

    squashing += (-squash * 620 - squashing * 24) * dt;
    squash += squashing * dt;

    if (hero.mode === 'ground' && !hero.ledge && act === 'play') {
      if (!sawHills) {
        sawHills = true;
        say('all the way to now.', () => clock - since > 2.4);
      }
      passYears(x, hero.x);
      if (hero.x < level.summit - 60) left = true;
      if (left && hero.x > Math.min(level.summit, level.width - 30) - 8) {
        if (dots >= Math.min(ENOUGH, level.dots.length)) finish();
        else fallShort();
      }
    }

    if (woke > 0) keepHouse();
    ring();
    if (act === 'play')
      for (const dot of level.dots) {
        if (!awake(dot)) continue;
        const dx = dot.x - hero.x;
        const dy = dot.y - 3 - (hero.y - 18);
        if (dx * dx < 24 * 24 && dy * dy < 30 * 30) fetch(dot);
      }

    peer(dt);
    mindIndy(dt);
    dusk.step(dt, scrollY, story);
    for (const bit of dust) {
      if (bit.life <= 0) continue;
      bit.life -= dt;
      bit.vy += 260 * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
    }
  }

  /** The hills don't scroll. While the page goes by behind them, he stays where he sits. */
  const aside = () => (gliding() ? scrollY - (level.height - innerHeight) : 0);
  const gliding = () => !calm && clock - woke < GLIDE;
  function keepHouse() {
    let back = 0;
    for (const dot of level.dots) if (homing(dot) === 1) back++;
    if (back > ticks) {
      sound.tick();
      if (back === level.dots.length) say('all back where they were.', () => clock - since > 3);
    }
    ticks = back;
    // Back on the page he wakes them again, for whoever wants another evening.
    if (gliding() || clock - woke < 3 || hero.mode !== 'ground' || !hero.ledge) return;
    woke = -9;
    for (const dot of level.dots)
      dot.since = clock + 0.4 + Math.hypot(dot.x - hero.x, dot.y - hero.y) / 1000;
  }

  const story = {
    thrown() {
      pom.on = false;
      sound.jump();
    },
    named() {
      squashing += 5;
      fin.hidden = false;
      fin.toggleAttribute('data-away', false);
      fin.replaceChildren(document.createElement('i'));
      const { x, y, under } = dusk.label;
      const name = fin.firstElementChild as HTMLElement;
      name.textContent = 'Marley';
      name.style.cssText = `left:${x}px;top:${y}px`;
      name.toggleAttribute('data-under', under);
    },
    woof() {
      sound.woof(0.13);
      sound.woof(0.13, 0.19);
      hop = 1;
    },
    /** Up there someone gets to her feet. */
    stands: () => fin.toggleAttribute('data-away', true),
    met() {
      sound.woof(0.06);
      sound.woof(0.13, 0.3);
      hop = 1;
    },
    ran: passYears,
    leapt() {
      sound.boing();
      sound.star(7);
    },
    /** She always brings it back. */
    caught() {
      pom.on = true;
      pom.vy = 260;
      squashing += 9;
      sound.dot(6);
      sound.land(200);
      hop = 1;
    },
    home() {
      fin.toggleAttribute('data-away', false);
      sound.chord();
      const b = document.createElement('b');
      const { missing } = dusk;
      b.textContent = missing
        ? `The end, minus ${missing} ${missing === 1 ? 'dot' : 'dots'}`
        : 'The end';
      fin.append(b);
    },
  };
  /** Indy, on her feet for a moment. */
  let hop = 0;

  function mindIndy(dt: number) {
    hop = Math.max(0, hop - dt * 1.6);
    if (indy.mode === 'bed') {
      if (act !== 'play' || Math.abs(hero.x - indy.x) > 54 || Math.abs(hero.y - indy.y) > 36)
        return;
      crowd.wake();
      sound.woof();
    } else if (indy.mode === 'come') {
      // Right behind her, until she goes where he can't.
      const { running, dog } = dusk;
      const seat = running ? Math.max(dog.x + 52, 40) : hero.x - 44;
      const pace = running || act === 'end' ? 460 : 300;
      const dx = clamp(seat - indy.x, -pace * dt, pace * dt);
      indy.x += dx;
      indy.stride += Math.abs(dx);
      indy.speed = Math.abs(dx) / dt;
      indy.climb = 0;
      indy.facing = Math.sign(dx) || indy.facing;
      indy.y = level.hills[Math.max(0, Math.round(indy.x))];
      // Too fast for every bump.
      if (indy.speed > 200) indy.y -= Math.abs(Math.sin(indy.stride / 26)) * 5;
      if (indy.speed < 5 && act === 'play') crowd.wake();
    }
  }

  function look(dt: number) {
    if (hands.used > last - 200 || act === 'end') looking = false;
    if (gliding()) {
      // Up with the sun, past every sentence as it gets its dot back, and down to him again.
      const t = (clock - woke) / GLIDE;
      const low = level.height - innerHeight;
      eye = low * (1 - smooth((t - 0.08) / 0.6)) + low * smooth((t - 0.78) / 0.22);
      scrollTo(0, Math.round(eye));
    } else if (looking) eye = scrollY;
    else {
      const lowest = level.height - innerHeight;
      const want =
        act === 'end' || (hero.mode === 'ground' && !hero.ledge)
          ? lowest
          : hero.y + clamp(hero.vy * 0.14, -10, 90) - view * 0.5;
      const goal = clamp(want, 0, lowest);
      eye += (goal - eye) * (1 - Math.exp(-dt * 5.5));
      // However fast he falls, he stays in the window.
      eye = clamp(eye, hero.y - view + 24, Math.max(hero.y - 110, 0));
      eye = clamp(eye, 0, lowest);
      const snapped = Math.round(eye * devicePixelRatio) / devicePixelRatio;
      if (Math.abs(snapped - scrollY) > 0.2) scrollTo(0, snapped);
    }
    const top = scrollY;
    if (canvasTop < 0 || top < canvasTop || top + innerHeight > canvasTop + canvasTall) {
      canvasTop = Math.round(clamp(top - SPARE, 0, level.height - canvasTall));
      canvas.style.transform = `translateY(${canvasTop}px)`;
    }
  }

  // ── Drawing ──────────────────────────────────────────────────────────────

  function pose(): Frame {
    if (act === 'short') return 'sit';
    if (act === 'end') {
      const { time, throwAt, since, backAt, caughtAt, homeAt } = dusk;
      if (hero.facing > 0) return `run${(Math.floor(hero.stride / 11) % 8) as 0}`;
      if (time > throwAt - 0.35 && time < throwAt + 0.45) return 'reach';
      if (time > homeAt + 14) return 'nap';
      // Off she goes, home.
      if (!calm && time < backAt && time > backAt - 2.3)
        return Math.floor(clock * 5) % 2 ? 'wave1' : 'wave';
      if (!calm && time > caughtAt - 1.1 && time < caughtAt + 0.1) return 'reach';
      if (!calm && since > 7 && time < backAt) return 'sit';
      return time > 2.2 ? 'gaze' : 'sit';
    }
    if (hero.mode === 'climb') return Math.floor(hero.stride / 13) % 2 ? 'climb1' : 'climb0';
    if (hero.paddling) return `run${(Math.floor(hero.stride / 11) % 8) as 0}`;
    if (hero.diving) return hero.vy < 0 ? 'tuck' : 'stomp';
    if (hero.mode === 'air') return hero.vy < -130 ? 'rise' : hero.vy < 130 ? 'apex' : 'fall';
    if (hero.skidding) return 'skid';
    if (hero.sliding) return 'surf';
    if (Math.abs(hero.vx) > 22) return `run${(Math.floor(hero.stride / 11) % 8) as 0}`;
    if (squash > 0.16) return 'land';
    if (lines[0]?.text === 'here.') return Math.floor(clock * 7) % 2 ? 'wave1' : 'wave';
    if (peering > 1.2 || peering < -3) return 'peer';
    if (hero.still > 9) return 'nap';
    if (hero.still > 5) return 'sit';
    return Math.floor(clock * 1.7) % 2 ? 'breathe' : 'idle';
  }

  function ball(x: number, y: number, r: number, ink = RED, rim = '#fff') {
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(x, y, r + 1, 0, 7);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  }

  /** From where her star was to the end of the sentence. */
  function drawFall(dot: Dot, i: number, t: number, top: number) {
    const eased = t * t * (3 - 2 * t);
    const [x, y] = [stars[i * 2], stars[i * 2 + 1] + top];
    ctx.globalAlpha = smooth((clock - woke) / 0.6);
    ball(x + (dot.x - x) * eased, y + (dot.y - 2 - y) * t * t, 3 - t, RED);
    ctx.globalAlpha = 1;
  }

  function drawDots(top: number, bottom: number, day: number) {
    level.dots.forEach((dot, i) => {
      const age = clock - dot.since;
      if (dot.place < 0) {
        const way = woke > 0 ? homing(dot) : 1;
        if (way < 1) return drawFall(dot, i, way, top);
        if (dot.y < top - 20 || dot.y > bottom + 20) return;
        ctx.globalAlpha = day;
        const small = dot.size * 0.085;
        if (age < 0) {
          ctx.fillStyle = '#000';
          ctx.beginPath();
          ctx.arc(dot.x, dot.y - small, small, 0, 7);
          ctx.fill();
          return;
        }
        // It wakes with a jump, then can't stand still.
        const t = clamp(age / 0.45);
        const up = calm ? 0 : Math.sin(t * Math.PI) * 13 * (1 - t * 0.3);
        const hop = calm ? 0 : t === 1 ? Math.abs(Math.sin(clock * 3.4 + dot.x * 0.03)) * 3.5 : 0;
        ball(dot.x + t, dot.y - 2.2 - up - hop, small + (2.3 - small) * t);
      }
    });
    ctx.globalAlpha = 1;
  }

  /** One goes along behind him, and one to the graph. */
  function drawPlotted(top: number) {
    if (calm) return;
    for (const dot of level.dots) {
      const t = (clock - dot.since) / FLIES;
      if (dot.place < 0 || t > 1) continue;
      const { x, y } = plotted.spot(dot.place);
      const eased = smooth(t);
      ball(
        dot.x + (x - dot.x) * eased,
        dot.y + (y + top - dot.y) * eased - Math.sin(t * Math.PI) * 30,
        2.4 - t * 0.9
      );
    }
  }

  function drawTail() {
    for (const dot of level.dots) {
      if (dot.place < 0) continue;
      const age = clock - dot.since;
      const { x, y } = crowd.dot(level, dot.place);
      const t = smooth(age / 0.4);
      let wave = Math.sin(clock * 5 - dot.place * 0.7) * 1.2;
      // Two of them try. It is not enough to stay up there.
      if (act === 'short' && dot.place < 2)
        wave -= Math.sin(clamp((clock - sat - 0.5 - dot.place * 0.3) / 1.5) * Math.PI) * 170;
      ctx.globalAlpha = 1 - dusk.night;
      ball(
        dot.x + (x - dot.x) * t,
        dot.y + (y - dot.y) * t - 3.4 + wave - Math.sin(t * Math.PI) * 24,
        2.5 + Math.sin(t * Math.PI) * 1.8
      );
    }
    ctx.globalAlpha = 1;
  }

  function drawIndy() {
    if (indy.x < -30) return;
    let frame: Frame;
    let y = indy.y;
    if (indy.mode === 'bed') frame = Math.floor(clock * 1.3) % 2 ? 'dogNap' : 'dogNap1';
    else if (Math.abs(indy.climb) > 150 || (indy.joined < 0.9 && indy.mode === 'heel'))
      frame = 'dogLeap';
    else if (indy.speed > 24) frame = `dog${(Math.floor(indy.stride / 13) % 4) as 0}`;
    else if (hop) {
      frame = 'dog';
      y -= Math.abs(Math.sin(hop * Math.PI * 2)) * 7;
    } else if (act === 'end')
      frame = dusk.time > dusk.homeAt + 11 ? 'dogNap' : dusk.time > 3 ? 'dogGaze' : 'dogSit';
    else frame = hero.still > 9 ? 'dogNap' : 'dogSit';
    const facing = act === 'end' && indy.speed < 24 ? (dusk.running ? 1 : -1) : indy.facing;
    drawSprite(ctx, art[frame], indy.x, y + 1, facing);
    if (indy.mode === 'bed') zed(indy.x + indy.facing * 12, indy.y - 26, 0.4);
  }

  /** Somebody is asleep. */
  function zed(x: number, y: number, offset: number) {
    ctx.fillStyle = dusk.night ? '#fff' : '#000';
    for (let i = 0; i < 3; i++) {
      const t = (clock * 0.45 + offset + i / 3) % 1;
      ctx.globalAlpha = Math.sin(t * Math.PI);
      ctx.font = `700 ${8 + t * 6}px 'Trebuchet MS', Tahoma, sans-serif`;
      ctx.fillText('z', x + t * 12 + Math.sin(t * 7) * 3, y - t * 24);
    }
    ctx.globalAlpha = 1;
  }

  function drawLetterMan() {
    // Still an i, but not for long: the dot goes up to look around first.
    const t = clock;
    const shake = calm ? 0 : clamp((t - 0.3) / 0.6);
    const { font, color, height } = word;
    ctx.save();
    ctx.translate(origin.x, origin.y);
    ctx.rotate(Math.sin(t * 46) * 0.16 * shake);
    ctx.scale(1 + shake * 0.35, 1 + shake * 1.1 + Math.sin(t * 34) * 0.22 * shake);
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText('ı', 0, 0);
    ctx.restore();
    const up = calm ? 0 : Math.abs(Math.sin(clamp(t / 0.85) * Math.PI * 2)) * (7 + t * 11);
    ball(
      origin.x,
      origin.y - height * 0.62 - up - shake * 3,
      1 + shake * 1.4,
      shake > 0.4 ? RED : color,
      '#fff0'
    );
    pom.x = origin.x;
    pom.y = origin.y - height * 0.62 - up - shake * 7;
  }

  function drawHero(dt: number) {
    const frame = pose();
    let size = 1;
    if (act === 'leap' && !calm) {
      const jerk = Math.min(GROWTH.length - 1, Math.floor((clock - CLIMBS_OUT) / GROW_EVERY));
      size = GROWTH[jerk];
      if (jerk !== grown) sound.grow((grown = jerk));
    }
    const dip = hero.word && hero.mode === 'ground' ? hero.word.dip : 0;
    const flat = calm ? 0 : clamp(squash, -0.28, 0.42);
    const stretch = hero.mode === 'air' && !calm ? clamp(Math.abs(hero.vy) / 4200, 0, 0.14) : 0;
    const wide = size * (1 + flat * 0.6 - stretch * 0.6);
    const tall = size * (1 - flat * 0.62 + stretch);
    const y = hero.y + dip + 1;
    drawSprite(ctx, art[frame], hero.x, y, hero.facing, wide, tall);

    if (frame !== lastFrame) {
      if (frame === 'run0' || frame === 'run4') {
        sound.step();
        if (hero.ledge && !calm) {
          type.press(hero.ledge, hero.x, 26);
          if (Math.abs(hero.vx) > 210 && Math.random() < 0.13)
            type.knock(hero.ledge, hero.x - hero.facing * 6, 1, -hero.vx * 0.4, 190);
        }
      }
      if (frame === 'skid') {
        kick(7, hero.vx * 0.5, 70, '#bbb');
        if (hero.ledge && !calm) type.knock(hero.ledge, hero.x, 2, hero.vx * 1.4, 170);
      }
      lastFrame = frame;
    }
    if (hero.sliding) kick(1, -hero.vx * 0.3, 90, '#800000');

    // The dot of the i.
    const [cx, cy] = crown(frame);
    const homeX = hero.x + cx * hero.facing * wide;
    const homeY = y + cy * tall - 1;
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      pom.vx += ((homeX - pom.x) * 900 - pom.vx * 26) * h;
      pom.vy += ((homeY - pom.y) * 900 - pom.vy * 26) * h;
      pom.x += pom.vx * h;
      pom.y += pom.vy * h;
    }
    // It trails, but never comes off.
    const away = Math.hypot(pom.x - homeX, pom.y - homeY);
    if (away > 7) {
      pom.x = homeX + ((pom.x - homeX) * 7) / away;
      pom.y = homeY + ((pom.y - homeY) * 7) / away;
    }
    if (pom.on) ball(pom.x, pom.y, 2.9 * Math.max(0.6, size), RED, '#17131a');
    if (frame === 'nap') {
      zed(hero.x + hero.facing * 14, hero.y - 40, 0);
      if (clock - snoring > 2.2) {
        snoring = clock;
        sound.snore();
      }
    }
  }
  let grown = -1;
  let lastFrame: Frame = 'idle';

  function draw(dt: number) {
    const [top, bottom] = [scrollY, scrollY + innerHeight];
    ctx.setTransform(scale, 0, 0, scale, 0, -canvasTop * scale);
    ctx.clearRect(0, canvasTop, level.width, canvasTall);
    ctx.imageSmoothingEnabled = true;
    const day = 1 - smooth(dusk.night * 3);
    sunset.style.opacity = String(1 - day);
    nightfall.style.opacity = String(smooth((dusk.night - 0.4) / 0.6));
    // The page goes under the graph, so what belongs to the page does too.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, level.width, view);
    ctx.clip();
    if (day) {
      ctx.globalAlpha = day;
      type.draw(ctx, top - 20, bottom);
      drawDots(top, bottom, day);
      ctx.imageSmoothingEnabled = false;
      if (indy.mode === 'bed') drawIndy();
      ctx.imageSmoothingEnabled = true;
    }
    ctx.restore();
    dusk.draw(ctx, top, level.width, view, pom);
    if (act !== 'end') drawTail();
    if (act === 'play') drawPlotted(top);
    plotted.draw(clock);
    ctx.imageSmoothingEnabled = false;
    ctx.translate(0, aside());
    if (indy.mode !== 'bed') drawIndy();
    for (const { x, y, life, ink } of dust) {
      if (life <= 0) continue;
      ctx.fillStyle = ink;
      ctx.globalAlpha = clamp(life * 5);
      ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, 3, 3);
    }
    ctx.globalAlpha = 1;
    if (act === 'word') drawLetterMan();
    else drawHero(dt);
    talk();
  }

  let last = performance.now();
  let frame = 0;
  function tick(now: number) {
    const dt = clamp((now - last) / 1000, 0.001, 0.05);
    last = now;
    const steps = Math.ceil(dt * 120);
    for (let i = 0; i < steps; i++) step(dt / steps);
    look(dt);
    draw(dt);
    frame = requestAnimationFrame(tick);
  }

  // ── Coming and going ─────────────────────────────────────────────────────

  const wording = () => {
    mute.textContent = `sound ${sound.muted ? 'off' : 'on'}`;
    mute.toggleAttribute('data-off', sound.muted);
  };
  mute.type = 'button';
  mute.addEventListener('click', () => {
    sound.toggle();
    wording();
    canvas.focus({ preventScroll: true });
  });
  wording();
  addEventListener('keydown', () => sound.wake(), { signal });
  addEventListener('pointerdown', () => sound.wake(), { signal });
  addEventListener('pointerup', () => sound.wake(), { signal });
  // Opened with a click, he may make a noise at once.
  if (navigator.userActivation?.hasBeenActive) sound.wake();
  document.addEventListener(
    'visibilitychange',
    () => {
      last = performance.now();
      if (document.hidden) sound.hush();
      else sound.wake();
    },
    { signal }
  );
  addEventListener('wheel', () => void (looking = true), { signal, passive: true });

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    clearTimeout(settling);
    watch.disconnect();
    type.settle();
    for (const swing of swings.values()) swing.cancel();
    ringing?.cancel();
    root.removeAttribute('data-night');
    // The morning he leaves in comes at once, not over three seconds.
    const strip = document.querySelector('.strip')!;
    for (const change of strip.getAnimations({ subtree: true })) change.cancel();
  });

  fit();
  canvas.focus({ preventScroll: true });
  frame = requestAnimationFrame(tick);
}
