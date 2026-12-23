import type { Place, WorldMap } from './map';
import { materials } from './materials';

export const RADIUS = 16;
/** Two balls stacked, about a person. The eye sits above the lower one. */
const UPPER = 26;
const EYE = 34;
/** From the ground to the eye. */
export const TALL = EYE + RADIUS;
export const SPEED = 300;
const GRAVITY = 800;
export const JUMP = 290;
const CELL = 128;
/** The steepest ground that holds a foot: how much of its normal points up. */
const WALKABLE = 0.6;
/** What a view turns away from. Not huts: those have pictures on their walls. */
const WILD = ['grass', 'cliff', 'trunk'].map(name => materials.indexOf(name as 'grass'));

/** Someone walking around in a map. `point` is the middle of the lower ball. */
export class Player {
  readonly point = new Float64Array(3);
  readonly velocity = new Float64Array(3);
  readonly eye = new Float32Array(3);
  readonly ahead = new Float32Array(3);
  /** 0 is north, −z, and it turns clockwise. */
  yaw = 0;
  /** Up is positive. */
  pitch = 0;
  grounded = false;
  /** How far under the ground of 1998 the feet go here, in the look on screen. The engine sets it. */
  dug = 0;
  /** How far down they are by now. */
  sunk = 0;
  /** How far they have walked, for footsteps and swaying. */
  walked = 0;
  /** Where they want to go, −1…1: to the side, and ahead. */
  readonly wish = { side: 0, ahead: 0, jump: false };

  private corners: Float32Array;
  private planes: Float32Array;
  private starts: Uint32Array;
  private lists: Uint16Array;
  private across: number;
  private deep: number;
  private level = 0;
  /** The fastest that feet on the ground may be pulled into a low edge. */
  private pull = -Infinity;
  private near = new Float64Array(3);
  private wild: Uint8Array;
  /** The way out of the rock beside them. */
  private away = { x: 0, z: 0 };
  /** Which way round they are going, 1 is right, and for how long nothing has been in the way. */
  private round = { side: 0, free: 0, speed: 0 };

  /**
   * `shy` is how much further than their own size they stay from rock. Someone who walks into
   * it anyway is turned along it, or all they would see is stone.
   */
  constructor(
    private map: WorldMap,
    private shy = 0
  ) {
    const { position, index, low, high } = map;
    const count = index.length / 3;
    this.corners = new Float32Array(count * 9);
    this.planes = new Float32Array(count * 4);
    this.wild = new Uint8Array(count);
    const t = this.corners;
    for (let i = 0; i < index.length; i++)
      for (let k = 0; k < 3; k++) t[i * 3 + k] = position[index[i] * 4 + k] / 8;

    // Which triangles are near each column of the map, so a step only looks at a few.
    const reach = RADIUS + shy;
    this.across = Math.ceil((high[0] - low[0]) / CELL) + 1;
    this.deep = Math.ceil((high[2] - low[2]) / CELL) + 1;
    const cells: number[][] = Array.from({ length: this.across * this.deep }, () => []);
    for (let n = 0; n < count; n++) {
      const o = n * 9;
      const [ux, uy, uz] = [t[o + 3] - t[o], t[o + 4] - t[o + 1], t[o + 5] - t[o + 2]];
      const [vx, vy, vz] = [t[o + 6] - t[o], t[o + 7] - t[o + 1], t[o + 8] - t[o + 2]];
      const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const size = Math.hypot(...normal);
      this.wild[n] = Number(WILD.includes(position[index[n * 3] * 4 + 3]));
      if (size < 1e-3) continue;
      for (let k = 0; k < 3; k++) this.planes[n * 4 + k] = normal[k] / size;
      this.planes[n * 4 + 3] =
        (normal[0] * t[o] + normal[1] * t[o + 1] + normal[2] * t[o + 2]) / size;
      const range = (k: number, most: number) => [
        Math.max(
          0,
          Math.floor((Math.min(t[o + k], t[o + 3 + k], t[o + 6 + k]) - reach - low[k]) / CELL)
        ),
        Math.min(
          most - 1,
          Math.floor((Math.max(t[o + k], t[o + 3 + k], t[o + 6 + k]) + reach - low[k]) / CELL)
        ),
      ];
      const [x0, x1] = range(0, this.across);
      const [z0, z1] = range(2, this.deep);
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) cells[z * this.across + x].push(n);
    }
    this.starts = new Uint32Array(cells.length + 1);
    cells.forEach((list, i) => (this.starts[i + 1] = this.starts[i] + list.length));
    this.lists = new Uint16Array(cells.flat());
    this.place(map.spawns[0]);
  }

  /** Put them somewhere, standing still. */
  place({ at, yaw, pitch = 0 }: Place & { pitch?: number }) {
    this.point.set(at);
    this.velocity.fill(0);
    this.yaw = yaw;
    this.pitch = pitch;
    this.grounded = false;
    // Spawn points float a little above the grass.
    for (let i = 0; i < 90 && !this.grounded; i++) this.move(1 / 60);
    this.level = this.point[1];
    this.look(0);
  }

  turn(yaw: number, pitch: number) {
    this.yaw += yaw;
    this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch + pitch));
  }

  step(lapse: number) {
    this.move(lapse);
    if (this.shy) this.shun(lapse);
    this.look(lapse);
  }

  private look(lapse: number) {
    const { point, eye, ahead, yaw, pitch } = this;
    // The ground has steps. The eye glides over them, but keeps up in a fall.
    const gap = point[1] - this.level;
    this.level += !lapse || Math.abs(gap) > 40 ? gap : gap * (1 - Math.exp(-lapse * 18));
    eye[0] = point[0];
    // A jump out of the river starts from its bed, and one into it falls all the way down.
    if (!lapse) this.sunk = this.dug;
    else if (this.grounded || this.dug < this.sunk)
      this.sunk += (this.dug - this.sunk) * (1 - Math.exp(-lapse * 11));
    eye[1] = this.level + EYE - this.sunk;
    eye[2] = point[2];
    ahead[0] = Math.sin(yaw) * Math.cos(pitch);
    ahead[1] = Math.sin(pitch);
    ahead[2] = -Math.cos(yaw) * Math.cos(pitch);
  }

  private move(lapse: number) {
    const { point, velocity, wish, map } = this;
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    // Water to the knees is work.
    const slow = 1 + Math.max(0, this.sunk - 10) * 0.028;
    const scale = SPEED / slow / Math.max(1, Math.hypot(wish.side, wish.ahead));
    const grip = Math.min(1, lapse * (this.grounded ? 10 : 4));
    velocity[0] += ((sin * wish.ahead + cos * wish.side) * scale - velocity[0]) * grip;
    velocity[2] += ((-cos * wish.ahead + sin * wish.side) * scale - velocity[2]) * grip;
    const walking = this.grounded && !wish.jump;
    // Feet follow the ground down a slope instead of hopping off it.
    // On the way up a step they are left alone.
    const clinging = walking && velocity[1] <= 0;
    if (clinging) velocity[1] = -Math.hypot(velocity[0], velocity[2]) - GRAVITY * lapse;
    else if (this.grounded && wish.jump) velocity[1] = JUMP;
    else velocity[1] -= GRAVITY * lapse;
    this.pull = clinging ? -GRAVITY * lapse : -Infinity;
    this.grounded = false;

    const speed = Math.hypot(velocity[0], velocity[1], velocity[2]);
    const steps = Math.max(1, Math.ceil((speed * lapse) / (RADIUS / 2)));
    const [x, z] = [point[0], point[2]];
    for (let i = 0; i < steps; i++) {
      for (let k = 0; k < 3; k++) point[k] += (velocity[k] * lapse) / steps;
      for (let pass = 0; pass < 3; pass++) if (!this.push()) break;
    }
    // Over an edge. The fall begins here.
    if (walking && !this.grounded) velocity[1] = Math.max(velocity[1], -GRAVITY * lapse);
    if (this.grounded) this.walked += Math.hypot(point[0] - x, point[2] - z);
    if (point[1] < map.low[1] - 200) this.place(map.spawns[0]);
  }

  /** Keeps their nose out of the rock, and shows them the way round it. */
  private shun(lapse: number) {
    const { point, planes, near, map, starts, lists, away, round, wish } = this;
    const column = Math.floor((point[0] - map.low[0]) / CELL);
    const row = Math.floor((point[2] - map.low[2]) / CELL);
    if (column < 0 || row < 0 || column >= this.across || row >= this.deep) return;
    const cell = row * this.across + column;
    const reach = RADIUS + this.shy;
    const soft = 1 - Math.exp(-lapse * 12);
    const y = point[1] + UPPER;
    away.x = away.z = 0;
    for (let i = starts[cell]; i < starts[cell + 1]; i++) {
      const n = lists[i];
      const p = n * 4;
      if (!this.wild[n] || planes[p + 1] > WALKABLE) continue;
      const off =
        planes[p] * point[0] + planes[p + 1] * y + planes[p + 2] * point[2] - planes[p + 3];
      if (off >= reach || off <= 0) continue;
      this.closest(n * 9, point[0], y, point[2]);
      const [dx, dz] = [point[0] - near[0], point[2] - near[2]];
      const flat = Math.hypot(dx, dz);
      const out = reach - Math.hypot(flat, y - near[1]);
      if (out <= 0 || flat < 1) continue;
      point[0] += (dx / flat) * out * soft;
      point[2] += (dz / flat) * out * soft;
      away.x += (dx / flat) * out;
      away.z += (dz / flat) * out;
    }
    const size = Math.hypot(away.x, away.z);
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const into = size > 0.5 ? (cos * away.z - sin * away.x) / size : 0;
    let goal = 0;
    if (into > 0.12 && wish.ahead > 0.3) {
      if (!round.side) {
        const right = (cos * away.x + sin * away.z) / size;
        // Head on, both ways are as good. Take the one where they can see further.
        round.side = Math.abs(right) > 0.3 ? Math.sign(right) : this.clearer();
      }
      round.free = 0;
      goal = round.side * wish.ahead * Math.min(1, into * 1.6) * 1.6;
    } else if ((round.free += lapse) > 0.7) round.side = 0;
    round.speed += (goal - round.speed) * Math.min(1, lapse * 7);
    if (Math.abs(round.speed) > 0.01) this.yaw += round.speed * lapse;
  }

  /** Is there more to see on the right, 1, or on the left, −1? */
  private clearer() {
    const { point, map, yaw } = this;
    let more = 0;
    for (let side = -1; side <= 1; side += 2)
      for (let turn = 0.7; turn < 1.8; turn += 0.35)
        for (let far = 60; far <= 600; far += 60) {
          const [x, z] = [Math.sin(yaw + side * turn) * far, Math.cos(yaw + side * turn) * -far];
          if (map.ground.at(point[0] + x, point[2] + z) > point[1] + EYE + far * 0.1) break;
          more += side;
        }
    return more < 0 ? -1 : 1;
  }

  /** Out of every triangle they touch. */
  private push() {
    const { point, planes, near, map, starts, lists } = this;
    const column = Math.floor((point[0] - map.low[0]) / CELL);
    const row = Math.floor((point[2] - map.low[2]) / CELL);
    if (column < 0 || row < 0 || column >= this.across || row >= this.deep) return false;
    const cell = row * this.across + column;
    let touched = false;
    for (let i = starts[cell]; i < starts[cell + 1]; i++) {
      const n = lists[i];
      for (let up = 0; up <= UPPER; up += UPPER) {
        const p = n * 4;
        const y = point[1] + up;
        const off =
          planes[p] * point[0] + planes[p + 1] * y + planes[p + 2] * point[2] - planes[p + 3];
        if (off >= RADIUS || off <= -RADIUS) continue;
        this.closest(n * 9, point[0], y, point[2]);
        const dx = point[0] - near[0];
        const dy = y - near[1];
        const dz = point[2] - near[2];
        const distance = Math.hypot(dx, dy, dz);
        if (distance >= RADIUS || distance < 1e-4) continue;
        this.slide(dx / distance, dy / distance, dz / distance, RADIUS - distance);
        touched = true;
      }
    }
    return touched;
  }

  private slide(x: number, y: number, z: number, out: number) {
    const { point, velocity } = this;
    if (y > WALKABLE) {
      // Straight up: whoever stands on a hill stays where they are.
      point[1] += out / y;
      velocity[1] = Math.max(velocity[1], 0);
      this.grounded = true;
      return;
    }
    point[0] += x * out;
    point[1] += y * out;
    point[2] += z * out;
    // What holds feet to a slope must not hold them back at a step.
    if (y > 0) velocity[1] = Math.max(velocity[1], this.pull);
    const into = velocity[0] * x + velocity[1] * y + velocity[2] * z;
    if (into < 0) {
      velocity[0] -= x * into;
      velocity[1] -= y * into;
      velocity[2] -= z * into;
    }
  }

  /** The point of a triangle closest to p, into `near`. From Ericson, Real-Time Collision Detection, 5.1.5. */
  private closest(o: number, px: number, py: number, pz: number) {
    const t = this.corners;
    const ax = t[o], ay = t[o + 1], az = t[o + 2]; // prettier-ignore
    const ux = t[o + 3] - ax, uy = t[o + 4] - ay, uz = t[o + 5] - az; // prettier-ignore
    const vx = t[o + 6] - ax, vy = t[o + 7] - ay, vz = t[o + 8] - az; // prettier-ignore
    const wx = px - ax, wy = py - ay, wz = pz - az; // prettier-ignore
    const uu = ux * ux + uy * uy + uz * uz;
    const uv = ux * vx + uy * vy + uz * vz;
    const vv = vx * vx + vy * vy + vz * vz;
    const d1 = ux * wx + uy * wy + uz * wz;
    const d2 = vx * wx + vy * wy + vz * wz;
    const d3 = d1 - uu;
    const d4 = d2 - uv;
    const d5 = d1 - uv;
    const d6 = d2 - vv;
    const va = d3 * d6 - d5 * d4;
    const vb = d5 * d2 - d1 * d6;
    const vc = d1 * d4 - d3 * d2;
    let b = 0;
    let c = 0;
    if (d1 <= 0 && d2 <= 0) b = c = 0;
    else if (d3 >= 0 && d4 <= d3) b = 1;
    else if (d6 >= 0 && d5 <= d6) c = 1;
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) b = d1 / (d1 - d3);
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) c = d2 / (d2 - d6);
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      c = (d4 - d3) / (d4 - d3 + d5 - d6);
      b = 1 - c;
    } else {
      b = vb / (va + vb + vc);
      c = vc / (va + vb + vc);
    }
    this.near[0] = ax + ux * b + vx * c;
    this.near[1] = ay + uy * b + vy * c;
    this.near[2] = az + uz * b + vz * c;
  }
}
