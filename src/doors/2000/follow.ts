import { Player } from '../../world/player';
import type { WorldMap } from '../../world/map';
import { Pose, type Crowd } from './people';
import * as moves from './moves';
import { nearest, way } from './route';

/** Where you have been, a point every few steps. */
const STEP = 16;
const ROOM = 4096;
export class Trail {
  /** Points laid down so far, also the ones long overwritten. */
  count = 0;
  private points = new Float32Array(ROOM * 3);
  add(x: number, y: number, z: number) {
    const last = this.count - 1;
    if (last >= 0 && Math.hypot(x - this.x(last), z - this.z(last)) < STEP) return;
    const at = (this.count++ % ROOM) * 3;
    this.points[at] = x;
    this.points[at + 1] = y;
    this.points[at + 2] = z;
  }
  x = (i: number) => this.points[(i % ROOM) * 3];
  y = (i: number) => this.points[(i % ROOM) * 3 + 1];
  z = (i: number) => this.points[(i % ROOM) * 3 + 2];
}

export type Act = 'wait' | 'hello' | 'follow';

/** What they do once they stand where they should. */
export type Role = 'jam' | 'admire' | 'bang' | 'queue' | 'glide' | 'sneak' | 'hide' | 'wave';

/** What they are up to right now. The same object every time. */
export interface Plan {
  /** How many of the others stand between this one and you. */
  order: number;
  /** Where you are on the way out. */
  at: number;
  /** You stopped, so they come and look at you. */
  stare: boolean;
  /** The others are still getting up, so nobody leaves yet. */
  stay: boolean;
}

const RADIUS = 16;
const TURN = Math.PI * 2;
export const shorter = (angle: number) => angle - TURN * Math.round(angle / TURN);

/** One hostage: a player nobody is playing, with a mind of a sort. */
export class Follower {
  readonly legs: Player;
  act: Act = 'wait';
  /** How long they have been at it. */
  since = 0;
  /** How long this act lasts. */
  private until = Infinity;
  /** How long they have been standing right in front of you. */
  close = 0;
  /** Where they have to be, how they stand there, and the nearest point of the way. */
  readonly spot = { x: 0, z: 0, yaw: 0, at: -1 };
  role: Role = 'wave';
  /** They have reached it. */
  there = false;
  crumb = 0;
  /** Where on the way out they are. −1 is not yet. */
  at = -1;
  phase = 0;
  yaw: number;
  /** A hop they owe you, in seconds from now. */
  owed = -1;
  private pushing = 0;
  private pose = new Pose();
  private next = new Pose();
  private headYaw = 0;
  private headPitch = 0;
  private pace = 0;
  /** 1 is a phone, 0 is on the shoulder. */
  private phone = 1;

  constructor(
    map: WorldMap,
    readonly number: number,
    place: { at: [number, number, number]; yaw: number }
  ) {
    this.legs = new Player(map);
    this.legs.place(place);
    this.yaw = place.yaw;
  }

  get x() {
    return this.legs.point[0];
  }
  get z() {
    return this.legs.point[2];
  }
  get following() {
    return this.act === 'follow';
  }

  start(act: Act, seconds = Infinity) {
    this.act = act;
    this.since = 0;
    this.until = seconds;
    this.pushing = 0;
  }

  /** Give them somewhere to be, and something to do there. */
  send(x: number, z: number, yaw: number, role: Role) {
    const { spot } = this;
    if (Math.hypot(spot.x - x, spot.z - z) > 6) {
      this.there = false;
      this.at = -1;
    }
    spot.x = x;
    spot.z = z;
    spot.yaw = yaw;
    spot.at = nearest(x, z).at;
    this.role = role;
  }

  think(lapse: number, you: Player, trail: Trail, plan: Plan) {
    const { legs } = this;
    const { wish } = legs;
    this.since += lapse;
    wish.ahead = wish.side = 0;
    wish.jump = false;
    if (this.act === 'wait') return this.step(lapse);
    if (this.since > this.until) this.start('follow');
    const [dx, dz] = [you.point[0] - this.x, you.point[2] - this.z];
    const away = Math.hypot(dx, dz);
    const toYou = Math.atan2(dx, -dz);
    if (this.act === 'hello') {
      this.yaw += shorter(toYou - this.yaw) * Math.min(1, lapse * 9);
      wish.jump = this.since > 0.25 && this.since < 0.4;
      return this.step(lapse);
    }

    let face = toYou;
    let slow = 7;
    let go = false;
    let keen = 1;
    /** Those legs can go two or three times as fast when they must. */
    let gear = 1;
    /** Following the way, up to this point of it. */
    let rails = false;
    let goal = 0;
    if (plan.stay) {
      this.crumb = trail.count;
      this.there = false;
    } else if (plan.stare && away < 900) {
      // You stopped. They come to see why.
      go = away > 62;
      slow = 5;
      keen = Math.min(1, (away - 30) / 90);
      gear = away > 300 ? 2 : 1;
      this.at = -1;
      this.there = false;
    } else if (this.spot.at >= 0) {
      const { spot } = this;
      if (this.at < 0) this.at = nearest(this.x, this.z).at;
      // Never so far ahead that you would miss the show.
      const aim = Math.max(spot.at, plan.at - 11 - this.number * 2);
      const direct = Math.abs(this.at - spot.at) < 5;
      // Whoever is behind you comes past at a speed nobody can explain.
      const dash = this.at > plan.at - 3 && spot.at < plan.at - 3 ? 5 : 3;
      if (direct) {
        const off = Math.hypot(spot.x - this.x, spot.z - this.z);
        this.there = off < (!this.there ? 15 : this.role === 'sneak' ? 90 : 34);
        if (this.there) this.at = spot.at;
        go = !this.there;
        if (go || (this.role === 'sneak' && off > 34))
          face = Math.atan2(spot.x - this.x, this.z - spot.z);
        else face = spot.yaw;
        keen = this.role === 'sneak' ? 1 : Math.max(0.35, Math.min(1, off / 60));
        slow = 11;
        gear = off > 90 ? dash : 1;
      } else {
        rails = true;
        goal = aim;
        if (this.reach(this.at)) this.at += Math.sign(aim - this.at);
        go = this.at !== aim;
        if (go) face = Math.atan2(way[this.at].x - this.x, this.z - way[this.at].z);
        gear = this.at - aim > 3 ? dash : 2;
      }
      if (this.role === 'sneak' && this.there) {
        go = true;
        keen = 0.68;
        gear = 1;
      } else if (this.role === 'bang' && this.there) {
        go = true;
        gear = 1;
      } else if (this.role === 'glide') gear = Math.min(gear, 2);
      this.crumb = trail.count;
    } else {
      // In your footsteps, nearly.
      const last = trail.count - 1 - Math.ceil((58 + plan.order * 44) / STEP);
      const near = away < 60 + plan.order * 36 && Math.abs(you.point[1] - legs.point[1]) < 60;
      if (near) this.crumb = Math.max(this.crumb, last);
      else this.catchUp(trail, last);
      go = last > this.crumb;
      if (go) face = Math.atan2(trail.x(this.crumb) - this.x, this.z - trail.z(this.crumb));
      gear = last - this.crumb > 26 ? 2 : 1;
    }

    this.yaw += shorter(face - this.yaw) * Math.min(1, lapse * slow * gear);
    legs.yaw = this.yaw;
    if (go) wish.ahead = keen * Math.max(0.2, Math.cos(shorter(face - this.yaw)));
    const speed = Math.hypot(legs.velocity[0], legs.velocity[2]);
    const trying = go && this.role !== 'bang';
    this.pushing = trying && speed < 60 * keen ? this.pushing + lapse : 0;
    if (this.pushing > 0.35) {
      wish.jump = true;
      if (this.pushing > 1.4) {
        if (this.at > 0) this.at += Math.sign(this.spot.at - this.at);
        this.crumb = Math.min(trail.count, this.crumb + 4);
        this.pushing = 0.36;
      }
    }
    if (this.owed >= 0 && (this.owed -= lapse) < 0) wish.jump = true;
    for (let i = 0; i < gear; i++) {
      this.step(lapse);
      if (!rails || !this.reach(this.at) || this.at === goal) continue;
      // Too fast to think once a frame.
      this.at += Math.sign(goal - this.at);
      this.yaw = legs.yaw = Math.atan2(way[this.at].x - this.x, this.z - way[this.at].z);
    }
  }

  /** Close enough to a point on the way to go for the next one. */
  private reach(at: number) {
    return Math.hypot(way[at].x - this.x, way[at].z - this.z) < 44;
  }

  /** Take the next of your footsteps, or a later one that is just as near. */
  private catchUp(trail: Trail, goal: number) {
    const reach = Math.min(goal, this.crumb + 24);
    for (let i = reach; i >= this.crumb && i >= 0; i--) {
      if (Math.hypot(trail.x(i) - this.x, trail.z(i) - this.z) > 22) continue;
      if (Math.abs(trail.y(i) - this.legs.point[1]) > 40) continue;
      this.crumb = i + 1;
      return;
    }
  }

  /** Where they have to be, without going there. */
  skip() {
    const { x, z, yaw, at } = this.spot;
    this.legs.place({ at: [x, way[at].y + 24, z], yaw });
    this.yaw = yaw;
    this.at = at;
  }

  /** Straight onto your trail, when nobody is looking. */
  appear(trail: Trail, back: number) {
    const crumb = Math.max(0, trail.count - 1 - back);
    this.legs.place({ at: [trail.x(crumb), trail.y(crumb) + 4, trail.z(crumb)], yaw: this.yaw });
    this.crumb = crumb;
    this.at = -1;
    this.pushing = 0;
  }

  private step(lapse: number) {
    this.legs.step(lapse);
    const { velocity } = this.legs;
    const speed = Math.hypot(velocity[0], velocity[2]);
    // Legs that push against a wall keep running.
    const trying = Math.max(speed, Math.abs(this.legs.wish.ahead) * 300);
    this.pace += (trying - this.pace) * Math.min(1, lapse * 10);
    this.phase += this.pace * lapse * 0.052;
  }

  /** Work out where the arms and legs are now. */
  draw(crowd: Crowd, lapse: number, time: number, you: Player, stare: boolean) {
    const { legs, next, pose, number: who } = this;
    const { velocity, grounded } = legs;
    const role = this.there && !stare ? this.role : undefined;
    let ease = 14;
    let looks = 0;
    let phone = 0;
    if (this.act === 'wait') {
      if (who === 0) moves.sit(next, time, who);
      else if (who === 1) moves.run(next, time * RUN, who);
      else moves.admire(next, time);
      phone = 1;
      looks = Number(who === 0);
    } else if (this.act === 'hello') {
      moves.wave(next, time, who);
      looks = 1;
    } else if (this.role === 'glide' && !stare) {
      moves.lost(next);
      ease = 60;
    } else if (role === 'jam') moves.jam(next, time * 11, who);
    else if (!grounded && Math.abs(velocity[1]) > 60) moves.jump(next, velocity[1] > 0);
    else if (role === 'sneak') moves.sneak(next, this.phase * 1.25);
    else if (role === 'admire') {
      moves.admire(next, time);
      phone = 1;
    } else if (role === 'hide') moves.hide(next, time, who);
    else if (this.pace > 150) moves.run(next, this.phase, who);
    else if (this.pace > 18) moves.walk(next, this.phase * 1.4);
    else if (role === 'wave') moves.wave(next, time, who);
    else {
      stare ? moves.stare(next, time, who) : moves.idle(next, time, who);
      looks = stare ? 1 : 0.8;
      phone = 1;
    }
    this.phone += (phone - this.phone) * Math.min(1, lapse * 8);
    if (who === 2 && this.role !== 'glide' && this.act !== 'hello') moves.hold(next, this.phone);
    pose.ease(next, Math.min(1, lapse * ease));

    // Whatever the body does, the eyes are on you.
    const [dx, dy, dz] = [you.eye[0] - this.x, you.eye[1] - legs.eye[1] - 5, you.eye[2] - this.z];
    const turned = shorter(Math.atan2(dx, -dz) - this.yaw);
    // The one on the floor takes his time.
    const slowly = this.act === 'wait';
    const able = Math.abs(turned) < 2 && !(slowly && time < 1.2) ? looks : 0;
    const part = Math.min(1, lapse * (slowly ? 2.2 : 7));
    const lift = dy + (slowly ? 22 : 0);
    this.headYaw += (Math.max(-1.3, Math.min(1.3, turned)) * able - this.headYaw) * part;
    this.headPitch += (Math.atan2(lift, Math.hypot(dx, dz)) * able - this.headPitch) * part;
    const head = 2 * 3;
    const { angles } = pose;
    const [nod, side] = [angles[head], angles[head + 1]];
    angles[head] = nod * (1 - able) + this.headPitch;
    angles[head + 1] = side * (1 - able) + this.headYaw;
    crowd.stand(who, this.x, legs.eye[1] - 34 - RADIUS, this.z, this.yaw, pose);
    angles[head] = nod;
    angles[head + 1] = side;
    if (who === 2) crowd.hold(who, this.phone);
  }
}
/** How fast the one at the wall runs, in steps of π a second. */
export const RUN = 7;
