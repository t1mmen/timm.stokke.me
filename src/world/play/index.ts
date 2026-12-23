/** A visit to jungle1: arriving, moving, hearing, finding, learning and leaving. */
import { openWorld, type Arrival, type World } from '..';
import type { Room } from '../../doors';
import { farewell, type Way } from './arrive';
import { computer } from './computer';
import { credits } from './credits';
import { body } from './feel';
import { lesson } from './lesson';
import { makeSound, type Sound } from './sound';
import { signs, things } from './things';
import { captions } from './captions';

const style = /* css */ `
.help {
  position: absolute;
  left: 1rem;
  right: 1rem;
  width: fit-content;
  max-width: calc(100% - 2rem);
  margin: 0 auto;
  padding: 0.375rem 1rem;
  border-radius: 0.5rem;
  background: #000a;
  text-align: center;
  pointer-events: none;
  bottom: calc(var(--strip) + 2.75rem);
  color: #fff;
  font-size: max(0.9375rem, 1em);
  line-height: 1.4;
  text-wrap: balance;
}
[data-era='1998'] .help {
  background: none;
  font: 400 16px/22px var(--font-2001), monospace;
  text-shadow: 2px 2px 0 #000;
}
.hear {
  position: absolute;
  top: max(0.75rem, env(safe-area-inset-top));
  left: max(0.75rem, env(safe-area-inset-left));
  min-height: 2.75rem;
  padding: 0 0.875rem;
  border: 0;
  border-radius: 0.5rem;
  background: #000a;
  color: #fff;
  font: inherit;
  cursor: pointer;
}
[data-era='1998'] .hear {
  border-radius: 0;
}
/* The years have their own places for this button. In here it stays put while they pass by. */
html[data-room='world'] body .leave {
  inset: max(0.75rem, env(safe-area-inset-top)) max(0.75rem, env(safe-area-inset-right)) auto auto;
  width: auto;
  min-height: 2.75rem;
  height: auto;
  margin: 0;
  padding: 0 1rem;
  white-space: nowrap;
}
.hear:hover {
  text-decoration: underline;
}
.credits {
  position: absolute;
  inset: 0 0 var(--strip);
  overflow: clip;
  pointer-events: none;
  color: #fff;
  text-align: center;
  font-size: clamp(1.125rem, 2.2vw, 1.75rem);
  line-height: 1.5;
  text-shadow: 0 0 3px #000a, 0 2px 14px #000a;
}
.stage .credits h2 {
  margin: 0;
  color: inherit;
  font: inherit;
  font-weight: 800;
  font-size: 2.4em;
  letter-spacing: 0;
}
.credits dl {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.9em 1.25em;
  margin: 4em 0;
}
.credits dt {
  text-align: right;
}
.credits dd {
  margin: 0;
  text-align: left;
  font-weight: 700;
}
.credits p + p {
  margin-top: 0.5em;
}
`;

/**
 * Everyone comes in on the same hill, whatever the year: the greeting on the rim, the hut,
 * and the river below, all the way up to the fall. It is the view that says the most when the marker crosses it.
 */
const hill: Arrival = { at: [1062, 290, 792], yaw: -0.61, pitch: -0.25 };

export async function play(room: Room, way: (room: Room) => Way) {
  const { stage, signal, calm } = room;
  const root = document.documentElement;
  const sheet = document.createElement('style');
  sheet.textContent = style;
  stage.append(sheet);

  // The page below listens for clicks too, and these are not for it.
  stage.addEventListener('click', event => event.stopPropagation());

  // Made here, while the click that opened the door still counts as one.
  let sound: Sound | undefined;
  try {
    sound = makeSound(signal);
  } catch {}

  let world: World | undefined;
  farewell(room, () => world);
  const { wait, open } = way(room);
  const [stuff] = await Promise.all([things(), wait()]);
  signal.throwIfAborted();
  world = await openWorld(room, { ...hill, props: stuff.props });
  signal.throwIfAborted();
  const { moved, player } = world;

  if (sound) {
    const { hear, fadeIn, parrots } = sound;
    fadeIn();
    world.engine.element.addEventListener(
      'startled',
      event => parrots(player, (event as CustomEvent<{ x: number; z: number }>).detail),
      { signal }
    );
    world.onFrame(({ time }) => hear(world!, time, world!.engine.onScreen));
  }
  const { shake } = body(world, sound, calm);
  const tell = reading(room, world);
  computer(room, world, stuff, { sound, shake, tell });
  credits(room, world, stuff);
  captions(room);
  void document.fonts.load(`400 24px ${getComputedStyle(root).getPropertyValue('--font-2001')}`);
  await open(world);
  if (signal.aborted) return;

  if (sound) mute(room, sound);
  void stuff.hang();
  const say = (name: string, text: string) => {
    const p = document.createElement('p');
    p.className = name;
    p.textContent = text;
    stage.append(p);
    return (delay: number) =>
      p
        .animate(
          { opacity: [1, 0] },
          { duration: calm ? 1 : 700, delay, fill: 'both', easing: era98() ? 'steps(4)' : 'ease' }
        )
        .finished.then(
          () => p.remove(),
          () => {}
        );
  };
  const era98 = () => root.dataset.era === '1998';
  const thumbs = matchMedia('(pointer: coarse)').matches;
  const help = say(
    'help',
    thumbs
      ? 'Left thumb walks, right thumb looks, tap to jump'
      : 'WASD to walk, drag to look, space to jump'
  );
  void moved.then(() => {
    if (!signal.aborted) void help(2600);
  });
  lesson(room, world);
}

/** M does it too. */
function mute({ stage, signal }: Room, sound: Sound) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'hear';
  const label = () => (button.textContent = sound.muted ? 'sound is off' : 'sound is on');
  const flip = () => {
    sound.toggle();
    label();
  };
  label();
  button.addEventListener('click', flip);
  addEventListener(
    'keydown',
    event => {
      if (event.code === 'KeyM' && !event.metaKey && !event.ctrlKey && !event.altKey) flip();
    },
    { signal }
  );
  stage.append(button);
}

/** Whoever can't see the signs hears them read out when they stand in front of one. */
function reading({ stage }: Room, { player, onFrame }: World) {
  const voice = document.createElement('p');
  voice.className = 'spoken';
  voice.setAttribute('aria-live', 'polite');
  stage.append(voice);
  let last = -1;
  onFrame(() => {
    const [x, , z] = player.point;
    const near = signs.findIndex(({ at }) => Math.hypot(at[0] - x, at[1] - z) < 150);
    if (near === last) return;
    last = near;
    if (near >= 0) voice.textContent = signs[near].text;
  });
  return (text: string) => (voice.textContent = text);
}
