import type { Frame, Kit } from '../../../look';
import type { Texture } from '../../../gl';
import { TALL } from '../../../player';
import { LOW, river } from './course';

/** The patch of water around you that is really simulated. */
const CELLS = 128;
const CELL = 6;
export const BURSTS = 6;

/**
 * Water that answers: waves that spread, meet and come back from the banks, and drops
 * where someone lands. A square of it travels with the eye, a whole cell at a time.
 */
export class Ripples {
  readonly texture: Texture;
  /** Where the square starts, x and z, and one over its size. */
  readonly place = new Float32Array(4);
  /** x, z, when and how hard, for each splash. */
  readonly bursts = new Float32Array(BURSTS * 4).fill(-99);
  private high = new Float32Array(CELLS * CELLS);
  private before = new Float32Array(CELLS * CELLS);
  private foam = new Float32Array(CELLS * CELLS);
  private wet = new Float32Array(CELLS * CELLS);
  private lean = new Float32Array(CELLS * CELLS * 4);
  private col = NaN;
  private row = NaN;
  private then = -1;
  private owed = 0;
  private last = new Float64Array(3);
  private stride = 0;
  private turn = 0;
  private wasIn = false;

  constructor(private kit: Kit) {
    this.texture = kit.texture({
      from: this.lean,
      width: CELLS,
      height: CELLS,
      format: 'rgba16f',
      clamp: true,
    });
  }

  /** Once a frame, before the water is drawn. */
  step({ time, eye }: Frame) {
    if (time === this.then) return;
    const lapse = Math.min(0.05, time - this.then);
    const fresh = this.then < 0 || time - this.then > 0.5;
    this.then = time;
    const [x, y, z] = eye;
    const [vx, vy, vz] = [0, 1, 2].map(k => (eye[k] - this.last[k]) / (lapse || 1));
    this.last.set(eye);
    this.travel(Math.floor(x / CELL) - CELLS / 2, Math.floor(z / CELL) - CELLS / 2);

    const pace = fresh ? 0 : Math.min(500, Math.hypot(vx, vz));
    const wading = y - TALL < LOW - 1 && river().edge(x, z) < 4;
    if (wading && !fresh) {
      if (!this.wasIn && vy < -60) this.splash(x, z, Math.min(1.6, -vy / 220), time);
      if (pace > 20) {
        // Two legs, one after the other, and the water they push ahead.
        this.stride += pace * lapse;
        const side = Math.sign(Math.sin(this.stride / 24)) * 7;
        const [fx, fz] = [vx / pace, vz / pace];
        const hard = Math.min(1, pace / 200);
        this.press(x + fx * 14 - fz * side, z + fz * 14 + fx * side, 11, -42 * hard * lapse);
        this.press(x - fx * 12, z - fz * 12, 11, 26 * hard * lapse);
        this.froth(x - fx * 4, z - fz * 4, 17, hard * lapse * 4);
        if (Math.floor(this.stride / 75) !== this.turn) {
          this.turn = Math.floor(this.stride / 75);
          if (hard > 0.5)
            this.splash(x + fx * 10 - fz * side, z + fz * 10 + fx * side, 0.42 * hard, time);
        }
      } else this.press(x, z, 9, Math.sin(time * 2.2) * 5 * lapse);
    }
    this.wasIn = wading;

    this.owed = Math.min(3, this.owed + lapse * 60);
    let changed = false;
    while (this.owed >= 1) {
      this.owed -= 1;
      this.spread();
      changed = true;
    }
    if (changed) this.show();
  }

  splash(x: number, z: number, hard: number, time: number) {
    this.press(x, z, 12, -9 * hard);
    this.froth(x, z, 24, hard);
    this.bursts.copyWithin(4, 0, (BURSTS - 1) * 4);
    this.bursts.set([x, z, time, hard], 0);
  }

  private each(x: number, z: number, size: number, call: (cell: number, amount: number) => void) {
    const [u, v] = [x / CELL - this.col, z / CELL - this.row];
    const reach = size / CELL;
    for (let j = Math.ceil(v - reach); j <= v + reach; j++)
      for (let i = Math.ceil(u - reach); i <= u + reach; i++) {
        if (i < 1 || j < 1 || i >= CELLS - 1 || j >= CELLS - 1) continue;
        const off = Math.hypot(i - u, j - v) / reach;
        if (off < 1) call(j * CELLS + i, (1 - off * off) ** 2);
      }
  }
  /** Push the water down, or up. */
  press(x: number, z: number, size: number, by: number) {
    this.each(x, z, size, (cell, amount) => (this.high[cell] += by * amount * this.wet[cell]));
  }
  private froth(x: number, z: number, size: number, by: number) {
    this.each(x, z, size, (cell, amount) => {
      this.foam[cell] = Math.min(1.2, this.foam[cell] + by * amount);
    });
  }

  /** Move the square, and everything on the water stays where it was. */
  private travel(col: number, row: number) {
    if (col === this.col && row === this.row) return;
    const [dx, dz] = [col - this.col, row - this.row];
    this.col = col;
    this.row = row;
    this.place.set([col * CELL, row * CELL, 1 / (CELLS * CELL), 0]);
    for (const field of [this.high, this.before, this.foam]) {
      if (!(Math.abs(dx) < CELLS && Math.abs(dz) < CELLS)) {
        field.fill(0);
        continue;
      }
      const down = dz > 0 || (dz === 0 && dx > 0);
      for (let n = 0; n < field.length; n++) {
        const cell = down ? n : field.length - 1 - n;
        const [i, j] = [(cell % CELLS) + dx, Math.floor(cell / CELLS) + dz];
        field[cell] = i < 0 || j < 0 || i >= CELLS || j >= CELLS ? 0 : field[j * CELLS + i];
      }
    }
    const map = river();
    for (let j = 0; j < CELLS; j++)
      for (let i = 0; i < CELLS; i++) {
        // Waves die out at the rim of the square instead of coming back from it.
        const rim = Math.min(i, j, CELLS - 1 - i, CELLS - 1 - j);
        const edge = map.edge((col + i) * CELL, (row + j) * CELL);
        this.wet[j * CELLS + i] = edge > 3 ? 0 : 0.988 * Math.min(1, 0.7 + rim * 0.03);
      }
  }

  private spread() {
    const { high, before, wet, foam } = this;
    for (let j = 1; j < CELLS - 1; j++)
      for (let cell = j * CELLS + 1; cell < (j + 1) * CELLS - 1; cell++) {
        const here = high[cell];
        const around = high[cell - 1] + high[cell + 1] + high[cell - CELLS] + high[cell + CELLS];
        // `before` becomes what comes after.
        before[cell] = (here * 2 - before[cell] + (around - here * 4) * 0.22) * wet[cell];
        foam[cell] *= 0.982;
      }
    [this.high, this.before] = [before, high];
  }

  private show() {
    const { high, lean, foam, kit } = this;
    for (let j = 1; j < CELLS - 1; j++)
      for (let cell = j * CELLS + 1; cell < (j + 1) * CELLS - 1; cell++) {
        lean[cell * 4] = (high[cell + 1] - high[cell - 1]) / (2 * CELL);
        lean[cell * 4 + 1] = (high[cell + CELLS] - high[cell - CELLS]) / (2 * CELL);
        lean[cell * 4 + 2] = high[cell];
        lean[cell * 4 + 3] = foam[cell];
      }
    const { gl } = kit;
    gl.activeTexture(gl.TEXTURE0 + 15);
    gl.bindTexture(gl.TEXTURE_2D, this.texture.id);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, CELLS, CELLS, gl.RGBA, gl.FLOAT, lean);
  }
}
