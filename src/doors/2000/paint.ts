import { materials, type Material } from '../../world/materials';

/**
 * Textures as they were made in 1999: 256 pixels square, a handful of colours, and
 * every scratch put there by hand. Here the hand is a small program. They repeat
 * without a seam, because everything painted near an edge is painted on both sides.
 */
const SIZE = 256;
type Rgb = [number, number, number];

/** The same "random" numbers on every visit. */
function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Sheet {
  readonly canvas = document.createElement('canvas');
  readonly ink: CanvasRenderingContext2D;
  readonly roll: () => number;
  constructor(seed: number, color: Rgb) {
    this.canvas.width = this.canvas.height = SIZE;
    this.ink = this.canvas.getContext('2d', { willReadFrequently: true })!;
    this.roll = dice(seed);
    this.ink.fillStyle = `rgb(${color.join(' ')})`;
    this.ink.fillRect(0, 0, SIZE, SIZE);
  }
  /** Draw something at a random spot, and again wherever it sticks out. */
  scatter(times: number, reach: number, draw: (ink: CanvasRenderingContext2D) => void) {
    const { ink, roll } = this;
    for (let i = 0; i < times; i++) {
      const [x, y] = [roll() * SIZE, roll() * SIZE];
      const state = roll() * 1e9;
      for (const ox of [-SIZE, 0, SIZE])
        for (const oy of [-SIZE, 0, SIZE]) {
          if (x + ox < -reach || y + oy < -reach || x + ox > SIZE + reach || y + oy > SIZE + reach)
            continue;
          ink.save();
          ink.translate(x + ox, y + oy);
          this.once = dice(state);
          draw(ink);
          ink.restore();
        }
    }
    return this;
  }
  /** Random numbers for one thing being scattered, the same in all its copies. */
  once = () => 0;
  blobs(times: number, size: number, color: Rgb, alpha: number, flat = 1) {
    return this.scatter(times, size, ink => {
      const r = size * (0.4 + this.once() * 0.6);
      ink.rotate((this.once() - 0.5) * (flat < 1 ? 0.5 : 6));
      ink.scale(1, flat);
      const soft = ink.createRadialGradient(0, 0, 0, 0, 0, r);
      soft.addColorStop(0, `rgb(${color.join(' ')} / ${alpha})`);
      soft.addColorStop(1, `rgb(${color.join(' ')} / 0)`);
      ink.fillStyle = soft;
      ink.fillRect(-r, -r, r * 2, r * 2);
    });
  }
  cracks(times: number, length: number, color: Rgb, alpha: number, lean = 6.3) {
    return this.scatter(times, length, ink => {
      ink.rotate((this.once() - 0.5) * lean);
      ink.strokeStyle = `rgb(${color.join(' ')} / ${alpha * (0.5 + this.once() / 2)})`;
      ink.lineWidth = 0.7 + this.once() * 1.4;
      ink.beginPath();
      let [x, y] = [0, 0];
      ink.moveTo(0, 0);
      while (x < length * 0.8) {
        x += 5 + this.once() * 12;
        y += (this.once() - 0.5) * 12;
        ink.lineTo(x, y);
      }
      ink.stroke();
    });
  }
  /** Every pixel a little off, as when 256 colours had to do. */
  grain(amount: number, warm = 1) {
    const { ink, roll } = this;
    const image = ink.getImageData(0, 0, SIZE, SIZE);
    for (let i = 0; i < image.data.length; i += 4) {
      const off = (roll() + roll() - 1) * amount;
      image.data[i] += off * warm;
      image.data[i + 1] += off;
      image.data[i + 2] += off * 0.8;
    }
    ink.putImageData(image, 0, 0);
    return this;
  }
  box(x: number, y: number, w: number, h: number, color: Rgb, alpha = 1) {
    this.ink.fillStyle = `rgb(${color.join(' ')} / ${alpha})`;
    this.ink.fillRect(x, y, w, h);
    return this;
  }
  /** A raised edge: light from above left, shade below right. */
  bevel(x: number, y: number, w: number, h: number, thick = 2, strength = 0.35) {
    const [l, d]: Rgb[] = [
      [255, 240, 210],
      [20, 12, 10],
    ];
    return this.box(x, y, w, thick, l, strength)
      .box(x, y, thick, h, l, strength * 0.7)
      .box(x, y + h - thick, w, thick, d, strength * 1.4)
      .box(x + w - thick, y, thick, h, d, strength * 1.2);
  }
}

const paints: Partial<Record<Material, () => Sheet>> = {
  sand() {
    const s = new Sheet(1, [196, 160, 112]);
    s.blobs(60, 70, [222, 188, 136], 0.35).blobs(50, 60, [150, 112, 74], 0.3);
    // Ripples, the way the wind leaves them.
    s.scatter(170, 60, ink => {
      const w = 24 + s.once() * 40;
      ink.lineWidth = 2.5;
      for (const [y, c] of [
        [0, '236 206 156 / .34'],
        [2.6, '118 84 56 / .3'],
      ] as const) {
        ink.strokeStyle = `rgb(${c})`;
        ink.beginPath();
        ink.moveTo(-w, y);
        ink.bezierCurveTo(-w / 3, y - 7, w / 3, y + 6, w, y - 1);
        ink.stroke();
      }
    });
    s.scatter(60, 4, ink => {
      const r = 0.8 + s.once() * 2;
      ink.fillStyle = 'rgb(84 60 44 / .7)';
      ink.fillRect(-r, -r + 1, r * 2, r * 2);
      ink.fillStyle = 'rgb(216 186 146)';
      ink.fillRect(-r, -r, r * 2 - 1, r * 2 - 1);
    });
    return s.grain(26);
  },
  cliff() {
    const s = new Sheet(2, [156, 116, 86]);
    // Layers, one on top of the other. They line up on every wall, as if the hill was cut.
    for (let y = 0; y < SIZE;) {
      const h = 4 + s.roll() * 18;
      const tone = s.roll();
      s.box(0, y, SIZE, h, tone < 0.5 ? [112, 78, 62] : [196, 150, 110], 0.1 + tone * 0.2);
      y += h;
    }
    s.blobs(70, 56, [104, 72, 58], 0.4, 0.5).blobs(60, 50, [206, 164, 120], 0.32, 0.45);
    // Broken faces: a lit top, a dark underside.
    s.scatter(64, 70, ink => {
      const w = 8 + s.once() * s.once() * 62;
      const h = 4 + w * (0.15 + s.once() * 0.3);
      const tip = (s.once() - 0.5) * w;
      const drop = s.once() * 6 - 3;
      for (const [color, y] of [
        ['rgb(54 34 30 / .38)', 2.5],
        ['rgb(218 174 130 / .3)', -1.5],
        ['rgb(150 108 80 / .5)', 0],
      ] as const) {
        ink.fillStyle = color;
        ink.beginPath();
        ink.moveTo(-w, y + drop);
        ink.lineTo(tip, y - h);
        ink.lineTo(w, y - drop);
        ink.lineTo(tip * 0.4, y + h);
        ink.fill();
      }
    });
    s.cracks(34, 60, [58, 36, 32], 0.55, 1.1);
    return s.grain(30);
  },
  stone() {
    const s = new Sheet(3, [134, 112, 92]);
    for (let y = 0; y < 8; y++)
      for (let x = -1; x < 4; x++) {
        const at = x * 64 + (y % 2) * 32;
        const tone = 96 + s.roll() * 62;
        s.box(at + 1, y * 32 + 1, 62, 30, [tone + 22, tone, tone - 22]);
        s.bevel(at + 1, y * 32 + 1, 62, 30, 2, 0.24);
      }
    return s.blobs(40, 40, [60, 40, 34], 0.25).cracks(16, 40, [40, 28, 24], 0.5).grain(24);
  },
  concrete() {
    const s = new Sheet(4, [158, 146, 130]);
    s.blobs(50, 60, [190, 176, 152], 0.3).blobs(40, 46, [104, 92, 84], 0.3);
    for (const at of [0, 128]) {
      s.box(0, at, SIZE, 2, [66, 56, 50], 0.75).box(0, at + 2, SIZE, 1, [214, 200, 176], 0.5);
      s.box(at, 0, 2, SIZE, [66, 56, 50], 0.6).box(at + 2, 0, 1, SIZE, [214, 200, 176], 0.4);
      // The holes where the planks were bolted together.
      for (const x of [20, 104, 148, 232])
        for (const y of [24, 104]) s.box(x, at + y, 4, 4, [56, 46, 42], 0.8);
    }
    // Rust and rain.
    s.scatter(22, 70, ink => {
      const h = 20 + s.once() * 60;
      const run = ink.createLinearGradient(0, 0, 0, h);
      run.addColorStop(0, 'rgb(98 62 40 / .42)');
      run.addColorStop(1, 'rgb(98 62 40 / 0)');
      ink.fillStyle = run;
      ink.fillRect(0, 0, 2 + s.once() * 7, h);
    });
    return s.cracks(5, 46, [78, 66, 58], 0.5).grain(20);
  },
  metal() {
    const s = new Sheet(5, [112, 104, 96]);
    s.blobs(60, 50, [150, 88, 48], 0.4).blobs(40, 40, [66, 62, 64], 0.4);
    for (let at = 0; at < SIZE; at += 64) {
      s.box(0, at, SIZE, 3, [40, 34, 32], 0.8).box(0, at + 3, SIZE, 2, [196, 180, 156], 0.45);
      for (let x = 8; x < SIZE; x += 32)
        s.box(x, at + 10, 4, 4, [206, 190, 164], 0.7).box(x + 1, at + 12, 4, 3, [30, 24, 22], 0.7);
    }
    return s.cracks(30, 34, [206, 178, 140], 0.35).grain(22);
  },
  tank() {
    const s = new Sheet(6, [142, 124, 82]);
    const blot = (color: string, times: number) =>
      s.scatter(times, 70, ink => {
        ink.fillStyle = color;
        ink.beginPath();
        for (let a = 0; a < 6.28; a += 0.5) {
          const r = 16 + s.once() * 30;
          ink.lineTo(Math.cos(a) * r * 1.5, Math.sin(a) * r);
        }
        ink.fill();
      });
    blot('rgb(92 92 56)', 9);
    blot('rgb(74 56 40)', 7);
    for (const at of [0, 128]) {
      s.box(0, at, SIZE, 2, [30, 26, 20], 0.7).box(0, at + 2, SIZE, 1, [220, 206, 160], 0.4);
      s.box(at, 0, 2, SIZE, [30, 26, 20], 0.6);
      for (let x = 12; x < SIZE; x += 32) s.box(x, at + 8, 3, 3, [214, 200, 150], 0.5);
    }
    return s.blobs(50, 40, [190, 160, 112], 0.28).cracks(26, 26, [206, 186, 146], 0.4).grain(22);
  },
  planks() {
    const s = new Sheet(7, [128, 86, 52]);
    for (let y = 0; y < SIZE; y += 32) {
      const tone = s.roll() * 34 - 17;
      s.box(0, y, SIZE, 32, [134 + tone, 90 + tone, 54 + tone * 0.7]);
      for (let i = 0; i < 12; i++)
        s.box(0, y + s.roll() * 31, SIZE, 1, s.roll() < 0.6 ? [70, 42, 26] : [182, 132, 84], 0.3);
      s.box(0, y, SIZE, 2, [30, 18, 14], 0.85).box(0, y + 2, SIZE, 1, [200, 152, 102], 0.5);
      const joint = Math.floor(s.roll() * 8) * 32;
      s.box(joint, y, 2, 32, [30, 18, 14], 0.8);
      for (const x of [6, -8]) s.box((joint + x + SIZE) % SIZE, y + 14, 3, 3, [36, 26, 22], 0.9);
    }
    return s.grain(18);
  },
  /** Sandbags. */
  cloth() {
    const s = new Sheet(8, [70, 50, 38]);
    for (let y = 0; y < 8; y++)
      for (let x = -1; x < 4; x++) {
        const { ink } = s;
        const [cx, cy] = [x * 64 + (y % 2) * 32 + 32, y * 32 + 16];
        const bag = ink.createRadialGradient(cx - 6, cy - 7, 2, cx, cy, 36);
        const tone = s.roll() * 24;
        bag.addColorStop(0, `rgb(${206 + tone} ${176 + tone} ${128 + tone})`);
        bag.addColorStop(0.7, `rgb(${146 + tone} ${114 + tone} ${76 + tone})`);
        bag.addColorStop(1, 'rgb(74 52 38)');
        ink.fillStyle = bag;
        ink.beginPath();
        ink.roundRect(cx - 31, cy - 15, 62, 30, 13);
        ink.fill();
        for (let k = -26; k < 27; k += 4) s.box(cx + k, cy + 1, 2, 1, [88, 64, 44], 0.7);
      }
    return s.grain(22);
  },
  crate() {
    const s = new Sheet(9, [156, 108, 60]);
    for (const x of [0, 64, 128, 192])
      for (const y of [0, 64, 128, 192]) {
        for (let k = 0; k < 4; k++) {
          const tone = s.roll() * 26 - 13;
          s.box(x, y + k * 16, 64, 16, [156 + tone, 108 + tone, 62 + tone]);
          s.box(x, y + k * 16, 64, 1, [48, 28, 18], 0.7);
        }
        const { ink } = s;
        ink.strokeStyle = 'rgb(182 132 78)';
        ink.lineWidth = 9;
        ink.beginPath();
        ink.moveTo(x + 6, y + 58);
        ink.lineTo(x + 58, y + 6);
        ink.stroke();
        ink.strokeStyle = 'rgb(60 36 22 / .8)';
        ink.lineWidth = 1;
        ink.stroke();
        for (const [bx, by, w, h] of [
          [0, 0, 64, 9],
          [0, 55, 64, 9],
          [0, 0, 9, 64],
          [55, 0, 9, 64],
        ])
          s.box(x + bx, y + by, w, h, [186, 136, 82]).bevel(x + bx, y + by, w, h, 1, 0.4);
        for (const bx of [3, 58])
          for (const by of [3, 58]) s.box(x + bx, y + by, 3, 3, [40, 28, 24]);
      }
    return s.grain(20);
  },
  grate() {
    const s = new Sheet(10, [24, 20, 20]);
    for (let at = 0; at < SIZE; at += 16)
      s.box(at, 0, 5, SIZE, [140, 124, 104]).box(0, at, SIZE, 5, [120, 106, 90]);
    return s.grain(18);
  },
  paper() {
    return new Sheet(11, [214, 196, 156]).blobs(20, 60, [150, 116, 76], 0.3).grain(12);
  },
  /** Nobody sees the sky brushes, so their place holds the grain that everything gets up close. */
  sky() {
    const s = new Sheet(12, [128, 128, 128]);
    s.blobs(260, 16, [70, 70, 70], 0.5).blobs(260, 14, [196, 196, 196], 0.5);
    return s.cracks(50, 26, [60, 60, 60], 0.5).grain(70);
  },
};

/** One picture per material, in the order of their numbers. */
export function paintAll() {
  const plain = new Sheet(13, [128, 100, 76]).grain(20).canvas;
  return materials.map(name => paints[name]?.().canvas ?? plain);
}
