import type { Room } from '.';
import { control } from '../world/controls';
import { Engine } from '../world/engine';
import { halfAngle } from '../world/lens';
import { Player, TALL } from '../world/player';
import { makeBrain } from './2000/brain';
import { makeFinale, PANEL } from './2000/finale';
import { FLIGHT, fly, shot } from './2000/flight';
import { Follower, RUN, shorter, Trail } from './2000/follow';
import { glows } from './2000/glow';
import { FIRES, makeLook } from './2000/look';
import * as moves from './2000/moves';
import { Crowd, Pose } from './2000/people';
import { ask, START } from './2000/route';
import { makeGlass } from './2000/screen';
import { BEAT, createSound } from './2000/sound';
import { loadDesert } from './2000/unpack';

/** Green smoke marks the way out. */
const EXIT = [70, -240, 2590] as const;
const SAFE = 270;
/** Seconds before the next one may introduce himself. */
const TURNS = 1.7;

/**
 * cs_desert, the map Timm made in 1999, at dusk. Three hostages wait in the bunker.
 * Find them and they come along, in the way hostages do.
 */
export async function enter(room: Room) {
  const { stage, signal, calm } = room;
  const map = await loadDesert(signal);
  signal.throwIfAborted();

  const canvas = document.createElement('canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute(
    'aria-label',
    'cs_desert, a map by Timm. Walk with the arrow keys. Three hostages wait in the bunker.'
  );
  const you = new Player(map);
  you.place(START);
  const crowd = new Crowd();
  const engine = new Engine(
    canvas,
    map,
    you,
    async () =>
      makeLook(kit => [
        crowd.layer(from => kit.texture({ from, mips: true })),
        ...glows(EXIT, kit.small),
      ]),
    { signal, calm, era: '2000' }
  );
  canvas.addEventListener('webglcontextlost', () => signal.aborted || room.leave());

  const followers = map.things
    .filter(({ kind }) => kind === 'hostage_entity')
    .map((_, i) => new Follower(map, i, waiting[i]));
  const trail = new Trail();
  await engine.prepare('2000');
  signal.throwIfAborted();
  stage.append(canvas);
  const glass = makeGlass(room);
  const sound = createSound(signal);
  glass.mute(() => (sound.muted = !sound.muted));
  const brain = makeBrain(followers, you, trail, glass, sound);
  sound.listen(brain.hear);
  const finale = makeFinale(crowd, followers, you, sound, glass);

  let portrait = false;
  const fit = () => {
    portrait = stage.clientHeight > stage.clientWidth;
    const wide = stage.clientWidth / stage.clientHeight;
    brain.edge = Math.cos(Math.atan(Math.tan(halfAngle(wide)) * wide));
    const sharp = Math.min(devicePixelRatio, 2);
    canvas.width = Math.max(1, Math.round(stage.clientWidth * sharp));
    canvas.height = Math.max(1, Math.round(stage.clientHeight * sharp));
  };
  const sizes = new ResizeObserver(fit);
  fit();
  sizes.observe(stage);
  canvas.focus({ preventScroll: true });

  const touch = matchMedia('(pointer: coarse)').matches;
  let state: 'flight' | 'out' | 'back' | 'tank' | 'end' = 'flight';
  let time = 0;
  /** Seconds since this state began. */
  let since = 0;
  let round = 0;
  /** Seconds since somebody last joined. */
  let joined = 9;
  /** Whoever is getting up. You stand still for it, and turn to him unless you look around yourself. */
  let host: Follower | undefined;
  let faced = 0;
  const steer = control(you, canvas, signal, () => {
    if (state === 'flight') return void (since > 0.4 && land());
  });
  const land = () => {
    if (state !== 'flight') return;
    state = 'out';
    since = round = 0;
    glass.title();
    glass.log('');
    glass.hint(
      touch
        ? 'Left thumb walks, right thumb looks around. Tap on the right to jump.'
        : 'Walk with W A S D or the arrows. Click to look with the mouse. Space jumps.'
    );
  };
  addEventListener('pointerdown', () => since > 0.4 && land(), { signal });
  /** Whoever has seen the ending goes straight to the panel. */
  const hurry = () => {
    if (state === 'tank' && since > 1.5) since = Math.max(since, PANEL);
  };
  canvas.addEventListener('pointerdown', hurry, { signal });
  canvas.addEventListener('keydown', event => event.repeat || hurry(), { signal });

  const begin = () => {
    blink();
    glass.clear();
    brain.reset();
    crowd.seeMe = 0;
    trail.count = 0;
    you.place(START);
    for (const f of followers) {
      f.legs.place(waiting[f.number]);
      f.yaw = waiting[f.number].yaw;
      f.start('wait');
      f.crumb = 0;
    }
    you.walked = 0;
    joined = 9;
    host = undefined;
    state = 'out';
    since = round = 0;
    canvas.focus({ preventScroll: true });
  };

  /** A blink, for a change of place. */
  const blink = (time = 700) =>
    void canvas.animate({ opacity: [0, 1] }, { duration: calm ? 1 : time });

  const climb = () => {
    state = 'tank';
    since = 0;
    glass.goal('', 0);
    glass.hint();
    glass.hush();
    if (document.pointerLockElement) document.exitPointerLock();
    crowd.seeMe = 1;
    finale.begin();
    if (!calm) return;
    // No swinging about, just the picture.
    since = PANEL - 2.5;
    blink();
  };

  const finish = () => {
    state = 'end';
    glass.clear();
    sound.chime(true);
    const { walls, hops, stares } = brain.score;
    const clock = `${Math.floor(round / 60)}:${String(Math.floor(round % 60)).padStart(2, '0')}`;
    glass.end(
      {
        heading: 'Everybody is out.',
        story: [
          'This is cs_desert, “The Desert Hit”. I made it in 1999. It was an official Counter-Strike map from Beta 1.1, June 27, 1999, until Beta 3.1.',
          `The rocks, the bunker, the tank and the light in the lamps are the originals: ${map.lights.length} lights, ${map.spawns.length} places to start, 1\u00a0tank. The tank has never moved. The zucchini is new.`,
        ],
        round: [
          ['Your time', clock],
          ['Shots fired', '0'],
          ['Walls walked into', String(walls)],
          ['Jumps for no reason', String(hops)],
          ['Times you were stared at', String(stares)],
        ],
      },
      begin
    );
  };

  /** Nobody can stand inside anybody else. Those in the doorway don't budge at all. */
  const stuck = (f?: Follower) => f?.role === 'jam' && f.there;
  const apart = () => {
    for (let i = 0; i < followers.length; i++) {
      const a = followers[i];
      if (a.act === 'wait') continue;
      for (let k = i + 1; k <= followers.length; k++) {
        const b = followers[k] as Follower | undefined;
        const other = b ? b.legs : you;
        if (b?.act === 'wait') continue;
        // Someone in a hurry slips past you.
        if (!b && state === 'back' && !a.there && !brain.staring) continue;
        const dx = other.point[0] - a.x;
        const dz = other.point[2] - a.z;
        const away = Math.hypot(dx, dz);
        if (away > 27 || away < 0.01 || Math.abs(other.point[1] - a.legs.point[1]) > 50) continue;
        const push = (27 - away) / away;
        const firm = stuck(a) ? (stuck(b) ? 0.5 : 0) : stuck(b) ? 1 : b ? 0.5 : 1;
        a.legs.point[0] -= dx * push * firm;
        a.legs.point[2] -= dz * push * firm;
        other.point[0] += dx * push * (1 - firm);
        other.point[2] += dz * push * (1 - firm);
      }
    }
  };

  const mine = new Pose();
  const wanted = new Pose();
  /** Your own body, for the sake of its shadow. */
  const cast = (lapse: number) => {
    const speed = Math.hypot(you.velocity[0], you.velocity[2]);
    const phase = you.walked * 0.052;
    if (!you.grounded && Math.abs(you.velocity[1]) > 60) moves.jump(wanted, you.velocity[1] > 0);
    else if (speed > 150) moves.run(wanted, phase, 3);
    else if (speed > 18) moves.walk(wanted, phase * 1.4);
    else moves.idle(wanted, time, 3);
    mine.ease(wanted, Math.min(1, lapse * 14));
    crowd.stand(3, you.point[0], you.eye[1] - TALL, you.point[2], you.yaw, mine);
  };

  const steps = new Float32Array(4);
  let runs = 0;
  /** What the flight has said so far. */
  let shown = 0;
  const all = [true, true, true];
  const feet = (who: number, phase: number, x: number, z: number, own: boolean) => {
    const step = Math.floor(phase / Math.PI);
    if (step === steps[who]) return;
    steps[who] = step;
    const { loud, side } = brain.hear(x, z);
    sound.foot(own ? 0.42 : loud * 0.4, own ? 0 : side, inBunker(x, z));
  };

  let beat = 0;
  const carry = [false, false, false];
  let frame = 0;
  let then = 0;
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    // After a pause the evening goes on from where it was.
    const lapse = Math.min(0.05, (now - (then || now)) / 1000);
    then = now;
    if (document.hidden || !lapse) return;
    step(lapse);
    engine.render(time, lapse);
  };
  const step = (lapse: number) => {
    time += lapse;
    since += lapse;
    beat = sound.beat ?? beat + lapse / BEAT;
    steer(lapse);
    glass.tick(lapse);
    const over = state === 'tank' || state === 'end';
    if (over) you.velocity.fill(0);
    else {
      if (state === 'flight' || host) you.wish.ahead = you.wish.side = 0;
      if (host && faced === you.yaw) {
        const to = Math.atan2(host.x - you.point[0], you.point[2] - host.z);
        you.yaw += shorter(to - you.yaw) * Math.min(1, lapse * 4);
        faced = you.yaw;
      }
      you.step(lapse);
      trail.add(you.point[0], you.point[1], you.point[2]);
      if (you.grounded) feet(3, you.walked * 0.052, 0, 0, true);
    }
    if (state === 'out' || state === 'back') play(lapse);

    if (over) {
      // The first step is on the first beat.
      if (finale.muted) beat = 0;
      const aside = state !== 'end' ? 0 : calm ? 1 : Math.min(1, (since - PANEL) / 0.9);
      finale.show(since, lapse, beat, portrait, aside * aside * (3 - 2 * aside), calm);
      sound.update(all, finale.muted, 0.3, 0);
      if (state === 'tank' && since > PANEL) finish();
      return;
    }

    let found = 0;
    for (const f of followers) {
      found += Number(f.following);
      f.think(lapse, you, trail, brain.planFor(f));
      const moves = f.act !== 'wait' && f.role !== 'glide';
      if (moves && f.legs.grounded) feet(f.number, f.phase, f.x, f.z, false);
    }
    apart();
    if (state === 'flight') fly(you, since, portrait);
    // You hear one of them before you see any.
    const pacing = followers[1];
    if (pacing.act === 'wait' && brain.knock(pacing, time * RUN, since < 3 ? 700 : 1900)) {
      if (++runs % 9 === 0 && state === 'out') {
        const { loud, side } = brain.hear(pacing.x, pacing.z, 1500);
        sound.mumble(runs % 2 ? 0 : 2, loud * 0.8, side);
      }
    }
    for (const f of followers) {
      f.draw(crowd, lapse, time, you, brain.staring);
      carry[f.number] = f.following;
    }
    cast(lapse);
    if (state === 'flight') {
      const now = shot(since) + 1;
      if (now !== shown) {
        if (shown) blink(280);
        shown = now;
        if (now === 1) glass.log('Three hostages. They have been in here since 1999.');
        else if (now === 2) glass.log('Here is the way out. It is by the tank.');
        if (now === 2) glass.title('cs_desert', 'The Desert Hit');
      }
      if (since > FLIGHT) land();
    }

    let heat = 0;
    for (const [x, , z] of FIRES)
      heat = Math.max(heat, 1 - Math.hypot(x - you.eye[0], z - you.eye[2]) / 420);
    sound.update(
      carry,
      found === 0 || brain.staring,
      heat,
      Number(inBunker(you.eye[0], you.eye[2]))
    );
  };

  const play = (lapse: number) => {
    round += lapse;
    joined += lapse;
    let found = 0;
    let nearest: Follower | undefined;
    let least = Infinity;
    for (const f of followers) {
      if (f.act === 'wait') {
        const away = Math.hypot(f.x - you.point[0], f.z - you.point[2]);
        if (away < least) [least, nearest] = [away, f];
      } else found++;
    }
    const inside = you.point[2] < -2215 && you.point[0] > 44 && you.point[0] < 344;
    // One at a time. Whoever is left has seen the others go, and comes along by himself.
    if (nearest && inside && joined > TURNS && (least < 105 || found)) {
      joined = 0;
      if (!host) faced = you.yaw;
      host = nearest;
      nearest.start('hello', 1.5);
      sound.chime(false);
      brain.say(nearest, hellos[nearest.number], 'hello');
    }
    if (state === 'out' && followers.every(f => f.following)) {
      state = 'back';
      since = 0;
      host = undefined;
    }
    const out = state === 'back';
    const { way, metres, at } = ask(you.point[0], you.point[2], out);
    brain.think(lapse, at, out, !!host);
    if (round > 9 || (round > 3 && you.walked > 900)) glass.hint();
    let text = `Three hostages are waiting in the bunker. ${metres}\u00a0m`;
    let turn = way;
    if (out) text = `Now walk them out, to the green smoke. ${metres}\u00a0m`;
    else if (nearest && inside) {
      turn = Math.atan2(nearest.x - you.point[0], you.point[2] - nearest.z);
      if (found) text = `Wait for the others. ${3 - found} to go.`;
    } else if (found) text = `${found} of 3 ${found > 1 ? 'are' : 'is'} following you.`;
    if (out && Math.hypot(you.point[0] - EXIT[0], you.point[2] - EXIT[2]) < SAFE) {
      text = 'They must be here somewhere.';
      turn = Math.atan2(-130 - you.point[0], you.point[2] - 2778);
      if (brain.done) return climb();
    }
    if (host) turn = Math.atan2(host.x - you.point[0], you.point[2] - host.z);
    glass.goal(text, turn - you.yaw);
  };

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
  });
  if (calm) land();
  frame = requestAnimationFrame(tick);
  if (import.meta.env.DEV)
    Object.assign(window, {
      desert: {
        engine,
        you,
        map,
        followers,
        trail,
        brain,
        crowd,
        step,
        land,
        climb,
        finish,
        sound,
        state: () => state,
      },
    });
}

/** One sits, one has already found a wall, and one compares himself to the picture. */
const waiting: { at: [number, number, number]; yaw: number }[] = [
  { at: [230, -226, -2462], yaw: Math.PI },
  { at: [322, -226, -2440], yaw: Math.PI / 2 },
  { at: [146, -226, -2432], yaw: 0 },
];
const hellos = [
  'gets up. This is the one with the tie.',
  'is following you. More or less.',
  'was looking at the picture. He has one too.',
];
const inBunker = (x: number, z: number) => x > 44 && x < 344 && z < -2084;
