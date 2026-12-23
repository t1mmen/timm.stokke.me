import type { Player } from '../../world/player';
import type { Follower, Plan, Role, Trail } from './follow';
import { nearest } from './route';
import type { Glass } from './screen';
import type { Sound } from './sound';

/**
 * The way out is a play in six scenes. Each has its place on the route, always in front
 * of you, and begins when you look. The machine that writes things down only speaks of
 * what is in the picture.
 */
type Mark = readonly [x: number, z: number];
interface Scene {
  marks: readonly [Mark, Mark, Mark];
  /** Which way they face there. */
  yaw: number;
  role: Role;
  /** How long it lasts from the moment you see it. */
  hold: number;
  /** From how far away it can be seen. */
  reach: number;
  /** From how many steps before it, if not all of them are there yet. */
  early: number;
  /** What is written down, and when. */
  lines: readonly (readonly [at: number, who: number, text: string])[];
}
const [SOUTH, EAST] = [Math.PI, Math.PI / 2];
const ALL = -1;
const scenes: readonly Scene[] = [
  {
    // The bunker's only door is two people wide.
    marks: [
      [252, -2092],
      [278, -2096],
      [304, -2092],
    ],
    yaw: SOUTH,
    role: 'jam',
    hold: 2.8,
    reach: 230,
    early: 0,
    lines: [
      [0.1, ALL, 'All three got to the door first.'],
      [1.7, ALL, 'Nobody can get past. Nobody asks.'],
    ],
  },
  {
    marks: [
      [396, -1735],
      [396, -1685],
      [396, -1635],
    ],
    yaw: EAST,
    role: 'admire',
    hold: 3.2,
    reach: 700,
    early: 18,
    lines: [[0.1, ALL, 'They have stopped to admire a large flat piece of concrete.']],
  },
  {
    marks: [
      [58, -412],
      [58, -362],
      [58, -458],
    ],
    yaw: SOUTH,
    role: 'queue',
    hold: 6,
    reach: 620,
    early: 18,
    lines: [
      [0.1, 1, 'is walking into a rock.'],
      [1.7, ALL, 'The others are waiting for their turn.'],
    ],
  },
  {
    // The first of them comes from behind for this one.
    marks: [
      [236, 860],
      [60, 804],
      [132, 812],
    ],
    yaw: SOUTH,
    role: 'glide',
    hold: 5,
    reach: 460,
    early: 0,
    lines: [[0.9, 0, 'has lost his animations.']],
  },
  {
    marks: [
      [470, 1690],
      [470, 1755],
      [470, 1820],
    ],
    yaw: SOUTH,
    role: 'sneak',
    hold: 3.1,
    reach: 460,
    early: 6,
    lines: [
      [0.3, ALL, 'They are being sneaky.'],
      [2.1, 2, 'is now invisible, he thinks.'],
    ],
  },
  {
    marks: [
      [-172, 2778],
      [-130, 2778],
      [-88, 2778],
    ],
    yaw: 0,
    role: 'hide',
    hold: 2.4,
    reach: 460,
    early: 6,
    lines: [[0.1, ALL, 'They are hiding. You will never find them.']],
  },
];
/** Where on the way each scene is, seen from the tank. */
const places = scenes.map(({ marks }) => nearest(marks[1][0], marks[1][1]).at);
const QUEUE = 2;
const HIDE = 5;

const returns = ['has caught up. Nobody saw how.', 'was here all along, apparently.', 'is back.'];
const stares = [
  'is standing very close.',
  'is also standing very close.',
  'has come to look at you too.',
];
/** Seconds before that joke may be made again. */
const PAUSE = 15;

export interface Score {
  walls: number;
  hops: number;
  stares: number;
}

export function makeBrain(
  followers: Follower[],
  you: Player,
  trail: Trail,
  glass: Glass,
  sound: Sound
) {
  let still = 0;
  let gathering = false;
  let stared = false;
  let yourHops = 0;
  let returned = 0;
  let quiet = PAUSE;
  let wasUp = false;
  let scene = 0;
  /** Seconds since you saw this scene. Below 0 you haven't yet. */
  let seen = -1;
  /** Lines of this scene already spoken. */
  let told = 0;
  /** How far to the side the picture goes, as a cosine. */
  let edge = 0.6;
  let turn = 0;
  let at = 0;
  let clock = 0;
  let bumped = 0;
  const crew: Follower[] = [];
  const score: Score = { walls: 0, hops: 0, stares: 0 };

  /** How loud and from where, for a sound someone makes. The camera has the ears. */
  const ear = { loud: 0, side: 0 };
  const hear = (x: number, z: number, reach = 900) => {
    const { eye, ahead } = you;
    const [dx, dz] = [x - eye[0], z - eye[2]];
    const away = Math.hypot(dx, dz);
    const flat = Math.hypot(ahead[0], ahead[2]) || 1;
    ear.loud = Math.max(0, 1 - away / reach) ** 2;
    ear.side = away < 1 ? 0 : (-ahead[2] * dx + ahead[0] * dz) / flat / away / 1.4;
    return ear;
  };
  const say = (f: Follower, text: string, mood: 'hello' | 'hm' | 'oh' = 'hm') => {
    glass.log(`Hostage ${f.number + 1} ${text}`);
    const { loud, side } = hear(f.x, f.z);
    sound.mumble(f.number, 0.25 + loud * 0.6, side, mood);
  };
  /** Near enough to laugh at, and in front of you. */
  const inView = ({ x, z }: { x: number; z: number }, reach: number, side = 0.6) => {
    const [dx, dz] = [x - you.point[0], z - you.point[2]];
    const away = Math.hypot(dx, dz);
    return away < reach && dx * Math.sin(you.yaw) - dz * Math.cos(you.yaw) > away * side;
  };

  const inPicture = (f: Follower) => inView(f, 760, edge);

  const plan: Plan = { order: 0, at: 0, stare: false, stay: false };
  const planFor = (f: Follower): Plan => {
    plan.order = 0;
    for (const other of followers) if (other.following && other.number < f.number) plan.order++;
    plan.at = at;
    plan.stare = stared;
    plan.stay = gathering;
    return plan;
  };

  /** Everybody to their places. */
  const direct = () => {
    const { marks, yaw, role } = scenes[scene];
    for (const f of followers) {
      if (role === 'queue') {
        // Who has had his turn goes to the back.
        const place = ([1, 0, 2][f.number] - turn + 3) % 3;
        const [x, z] = marks[[1, 0, 2][place]];
        f.send(x, z, yaw, place ? 'queue' : 'bang');
      } else if (role === 'glide' && f.number) {
        f.send(marks[f.number][0], marks[f.number][1], yaw, 'wave');
      } else if (role === 'glide' && seen < 0 && at > places[QUEUE] - 6) {
        // He was not finished with that rock.
        f.send(scenes[QUEUE].marks[1][0], scenes[QUEUE].marks[1][1], yaw, 'bang');
      } else if (role === 'sneak') {
        // On tiptoe, one behind the other, at the speed of someone on tiptoe.
        const z = marks[f.number][1] + Math.max(0, seen) * 205;
        f.send(470 - Math.max(0, z - 1960) * 0.5, z, yaw, role);
      } else if (role === 'hide' && f.z < 2764) {
        // Round the end of the sandbags. They did think of that.
        f.send(-224, f.x > -206 ? 2696 : 2792, yaw, 'wave');
      } else f.send(marks[f.number][0], marks[f.number][1], yaw, role);
    }
  };
  const next = () => {
    if (scenes[scene].role === 'jam') {
      // Out like a cork.
      for (const [i, f] of followers.entries()) f.owed = 0.05 + i * 0.16;
      const { loud, side } = hear(278, -2090);
      sound.pop(0.3 + loud, side);
    }
    scene = Math.min(scene + 1, scenes.length - 1);
    seen = -1;
    turn = told = 0;
    glass.hush();
  };

  /** Feet that run into something make a sound at every step. */
  const knocks = new Float32Array(3);
  const knock = (f: Follower, phase: number, reach: number) => {
    const step = Math.floor(phase / Math.PI);
    if (step === knocks[f.number]) return false;
    knocks[f.number] = step;
    const { loud, side } = hear(f.x, f.z, reach);
    sound.bump(loud * 0.75, side);
    return true;
  };

  return {
    score,
    hear,
    say,
    knock,
    planFor,
    /** They stand around you and look at you. */
    get staring() {
      return stared;
    },
    /** The last scene has been seen, or you walked right past it. */
    get done() {
      return scene === HIDE && seen > (at < 3 ? 1.5 : scenes[HIDE].hold);
    },
    get scene() {
      return scene;
    },
    /** The shape of the picture has changed. */
    set edge(cosine: number) {
      edge = cosine;
    },
    reset() {
      Object.assign(score, { walls: 0, hops: 0, stares: 0 });
      stared = false;
      scene = returned = turn = told = 0;
      seen = -1;
      quiet = PAUSE;
      for (const f of followers) f.spot.at = f.at = f.owed = -1;
    },
    /** `here` is where you are on the way, `out` is whether all three are with you. */
    think(lapse: number, here: number, out: boolean, gather: boolean) {
      at = here;
      gathering = gather;
      clock += lapse;
      quiet += lapse;
      crew.length = 0;
      for (const f of followers) if (f.following) crew.push(f);
      const moving = Math.hypot(you.velocity[0], you.velocity[2]) > 40;
      still = moving || gather ? 0 : still + lapse;
      const busy = out && seen >= 0;
      stared = crew.length > 0 && !busy && still > (out ? 1.6 : 2.6);

      // They have seen you jump. They take it as an order, and it goes down the line.
      const up = !you.grounded && you.velocity[1] > 120;
      if (up && !wasUp && crew.length) {
        for (const [i, f] of crew.entries()) f.owed = 0.28 + i * 0.22;
        if (++yourHops === 3) glass.log('They think jumping is important now.');
        score.hops += crew.length;
      }
      wasUp = up;

      for (const f of crew) {
        const away = Math.hypot(f.x - you.point[0], f.z - you.point[2]);
        // Too close, for too long.
        const before = f.close;
        f.close = stared && away < 90 ? f.close + lapse : 0;
        if (before < 0.5 && f.close >= 0.5) {
          score.stares++;
          let others = 0;
          for (const o of crew) others += Number(o !== f && o.close > 0.5);
          say(f, stares[others]);
        }
        // Too far behind to be funny.
        if (away < 700 || inView(f, 5000) || (out && f.at < at)) continue;
        f.appear(trail, 9 + f.number * 3);
        if (!out || quiet < PAUSE || returned === returns.length) continue;
        quiet = 0;
        say(f, returns[returned++]);
      }
      if (!out) return;

      const { role, hold, reach, early, lines } = scenes[scene];
      const place = places[scene];
      direct();
      if (seen < 0) {
        // On a stage they would run round behind the curtain.
        const behind = role === 'jam' && you.point[2] < -2235;
        for (const f of followers)
          if (!f.there && !inView(f, 5000) && (behind || !inView(f.spot, 5000)) && at - place < 24)
            f.skip();
        const there = followers.filter(
          f => f.there && inView(f, reach) && (role !== 'hide' || f.role === role)
        ).length;
        const lead = followers[0];
        if (role === 'glide') {
          // He sets off once you have turned your back on him.
          if (at < places[QUEUE] - 14) {
            if (Math.hypot(lead.x - you.point[0], lead.z - you.point[2]) > 330)
              lead.appear(trail, 10);
            seen = 0;
          }
        } else if (there === 3 || (there && at - place < early)) seen = 0;
        else if (at < place - 5 && scene < HIDE) next();
        return;
      }
      const before = seen;
      seen += lapse;
      const line = lines[told];
      if (line && seen >= line[0]) {
        const [, who, text] = line;
        if (who < 0 ? followers.some(inPicture) : inPicture(followers[who])) {
          told++;
          if (who < 0) glass.log(text);
          else say(followers[who], text, 'oh');
        }
      }
      if (told && !followers.some(inPicture)) glass.hush();
      if (role === 'queue') {
        turn = Math.floor(seen / 2) % 3;
        for (const f of followers)
          if (f.role === 'bang' && f.there && knock(f, f.phase, 700) && clock - bumped > 1.8) {
            bumped = clock;
            score.walls++;
          }
      } else if (role === 'jam' && Math.floor(seen * 5) !== Math.floor(before * 5)) {
        const { loud, side } = hear(278, -2090);
        sound.bump(loud * 0.4, side);
        if (Math.floor(seen * 1.6) !== Math.floor(before * 1.6))
          sound.mumble(Math.floor(seen * 1.6) % 3, 0.3 + loud * 0.3, side, 'oh');
      }
      const past = at < place - (role === 'sneak' ? 7 + seen * 5 : 7);
      if (scene < HIDE && (seen > hold || past)) next();
    },
  };
}
