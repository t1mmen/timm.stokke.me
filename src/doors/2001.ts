import type { Room } from '.';
import { cutout, PHOTO } from './2001/cutout';
import { deck } from './2001/deck';
import { studio } from './2001/gl';
import { inkwell } from './2001/ink';
import { typesetter } from './2001/letters';
import { BEAT, CUE } from './2001/score';
import { LANDINGS, show } from './2001/show';
import { skip } from './2001/skip';

/** The intro a 2001 homepage promised. The page it was hiding is the one you came from. */
export async function enter({ stage, signal, calm, leave }: Room) {
  // Ask for sound while the click still counts.
  const tape = deck(signal);

  const solid = document.createElement('canvas');
  const flat = document.createElement('canvas');
  solid.style.visibility = 'hidden';
  stage.append(solid, flat);

  const [{ photo, boast, sticker }, { set, family }] = await Promise.all([cutout(), typesetter()]);
  if (signal.aborted) return;
  const gl = studio(solid);
  signal.addEventListener('abort', gl.close);
  gl.pictures(boast, sticker);
  const ink = inkwell(flat, family);
  const page = document.querySelector('.page')!;
  const brand = page.querySelector('.brand')!;
  const strip = document.querySelector<HTMLElement>('.strip')!;
  const marker = document.querySelector('.marker')!;
  const place = { x: 0, y: 0, w: 1, mark: 0 };
  const film = show({ gl, ink, set, photo, boast, sticker, home: () => place, calm });

  function fit() {
    const w = innerWidth;
    // Its real height, also while something is standing on it.
    const h = innerHeight - strip.offsetHeight;
    stage.style.setProperty('--strip', `${strip.offsetHeight}px`);
    const density = Math.min(devicePixelRatio, w < 700 ? 2 : 1.75);
    ink.fit(w, h, density);
    solid.width = flat.width;
    solid.height = flat.height;
    for (const canvas of [solid, flat]) {
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    }
    const { x, y } = brand.getBoundingClientRect();
    const { left, right } = marker.getBoundingClientRect();
    // Where the page starts, or the top of the screen if that is out of view.
    place.x = x;
    place.y = Math.max(y, 12);
    place.w = Math.min(PHOTO.wide, page.clientWidth);
    place.mark = (left + right) / 2;
  }
  fit();
  addEventListener('resize', fit, { signal });

  const shoot = (x: number, y: number) => {
    const beat = tape.beat();
    if (beat >= CUE.hush) return beat;
    const at = tape.shoot(beat);
    film.shoot(x, y, at);
    return at;
  };
  flat.addEventListener('pointerdown', event => shoot(event.clientX, event.clientY), { signal });

  const link = skip(stage, signal, ({ x, y, width, height }) =>
    shoot(x + width / 2, y + height / 2)
  );
  const sound = document.createElement('button');
  sound.type = 'button';
  sound.className = 'sound';
  sound.addEventListener('click', tape.toggle, { signal });
  stage.append(sound);

  // Graphics drivers put off work until the first time a thing is drawn. Get that over with
  // while the page is still standing there, a scene to a frame so that nothing stalls.
  stage.style.visibility = 'hidden';
  for (const beat of [16.5, 19, 30, 33, 41, 55, 60.5, 62.3, 76]) {
    film.draw(beat, solid);
    await new Promise(requestAnimationFrame);
    if (signal.aborted) return;
  }
  await tape.start();
  if (signal.aborted) return;
  film.draw(0, solid);
  stage.style.visibility = '';
  // The letters land hard enough to be felt outside the intro.
  const graph = strip.querySelectorAll('svg, .stops');
  const hops: Animation[] = [];
  function thump() {
    for (const thing of [...graph, link.link, sound])
      hops.push(
        thing.animate(
          { translate: ['0 0', `0 ${thing.tagName === 'BUTTON' ? -26 : -12}px`, '0 0'] },
          { duration: BEAT * 600, easing: 'ease-out' }
        )
      );
  }
  signal.addEventListener('abort', () => hops.forEach(hop => hop.cancel()));
  let landed = 0;

  // Then they outgrow the page, and the time strip is what gives. A paused animation
  // bends it without touching its styles, so letting go puts everything back.
  const TALLEST = 1.5;
  const soft = [strip, document.querySelector('.cursor .axis')!];
  let squash: Animation[] = [];
  const release = () => {
    for (const bent of squash) bent.cancel();
    squash = [];
  };
  signal.addEventListener('abort', release);
  function press(beat: number) {
    const weight = calm ? 0 : film.weight(beat);
    if (!weight && !squash.length) return;
    const height = strip.offsetHeight;
    const h = innerHeight - height;
    stage.style.setProperty('--strip', `${height * (1 - weight)}px`);
    film.stretch = 1 + (height * weight) / h;
    solid.style.transform = flat.style.transform = weight ? `scaleY(${film.stretch})` : '';
    if (!weight) return release();
    if (!squash.length)
      squash = soft.map(thing =>
        thing.animate(
          {
            transform: [`scaleY(${TALLEST})`, 'scaleY(0)'],
            transformOrigin: ['bottom', 'bottom'],
          },
          { duration: 1000, fill: 'both' }
        )
      );
    for (const bent of squash) {
      bent.pause();
      bent.currentTime = (1 - (1 - weight) / TALLEST) * 1000;
    }
  }

  let frame = requestAnimationFrame(tick);
  signal.addEventListener('abort', () => cancelAnimationFrame(frame));
  let aimed = false;
  let heard: boolean | undefined;
  function tick() {
    const beat = tape.beat();
    if (beat >= CUE.end) return leave();
    if (heard !== tape.audible)
      sound.textContent = (heard = tape.audible) ? 'sound: on' : 'sound: off';
    press(beat);
    film.draw(beat, solid);
    if (beat >= CUE.ego - 2 && beat < CUE.ego && link.standing) {
      film.lockOn(link.link, beat);
      if (beat > CUE.ego - 0.3 && !aimed) {
        const { x, y, width, height } = link.link.getBoundingClientRect();
        film.shoot(x + width / 2, y + height / 2, CUE.ego);
        aimed = true;
      }
    }
    if (landed < LANDINGS.length && beat >= LANDINGS[landed]) {
      if (beat < LANDINGS[landed++] + 0.5 && !calm) thump();
    }
    link.draw(beat, calm);
    sound.style.visibility = beat < CUE.hush ? '' : 'hidden';
    frame = requestAnimationFrame(tick);
  }
}
