/**
 * Everything drawn around the photo and across the page: the vine on the frame,
 * the flower that rings, the coiled tendril to the handset, and loose slices.
 * The photo itself is only ever looked at.
 */

import { BANANA, FERN, greens, MONSTERA, paint, PALM, REEDS } from './leaves';

const GREEN = '#2f6b2b';
const TURN = Math.PI * 2;

type Point = { x: number; y: number };

/** Draws once into its own little canvas, so a frame only has to copy it. */
function sprite(size: number, paint: (ink: CanvasRenderingContext2D) => void, dots = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size * dots;
  const ink = canvas.getContext('2d')!;
  ink.scale(dots, dots);
  ink.translate(size / 2, size / 2);
  paint(ink);
  return canvas;
}

const blossom = () =>
  sprite(120, ink => {
    for (const back of [true, false])
      for (let i = 0; i < 5; i++) {
        ink.save();
        ink.rotate((i / 5) * TURN + (back ? TURN / 10 : 0));
        const fill = ink.createLinearGradient(0, 0, 0, -56);
        fill.addColorStop(0, back ? '#d98200' : '#ef9a06');
        fill.addColorStop(0.5, back ? '#f0a512' : '#ffc526');
        fill.addColorStop(1, back ? '#f6bd38' : '#ffe07a');
        ink.fillStyle = fill;
        const reach = back ? 44 : 55;
        ink.beginPath();
        ink.moveTo(0, 4);
        ink.bezierCurveTo(-26, -8, -25, -reach * 0.62, -7, -reach * 0.86);
        ink.quadraticCurveTo(-3, -reach * 0.92, 0, -reach);
        ink.quadraticCurveTo(3, -reach * 0.92, 7, -reach * 0.86);
        ink.bezierCurveTo(25, -reach * 0.62, 26, -8, 0, 4);
        ink.fill();
        ink.strokeStyle = 'rgb(190 105 0 / .45)';
        ink.lineWidth = 0.9;
        ink.beginPath();
        ink.moveTo(0, 0);
        ink.lineTo(0, -reach * 0.88);
        ink.moveTo(-3, -4);
        ink.quadraticCurveTo(-14, -reach * 0.4, -10, -reach * 0.7);
        ink.moveTo(3, -4);
        ink.quadraticCurveTo(14, -reach * 0.4, 10, -reach * 0.7);
        ink.stroke();
        ink.restore();
      }
    const throat = ink.createRadialGradient(0, 0, 1, 0, 0, 17);
    throat.addColorStop(0, '#8a4b00');
    throat.addColorStop(0.5, 'rgb(200 105 0 / .75)');
    throat.addColorStop(1, 'rgb(230 140 0 / 0)');
    ink.fillStyle = throat;
    ink.beginPath();
    ink.arc(0, 0, 17, 0, TURN);
    ink.fill();
    ink.fillStyle = '#ffdf6b';
    for (const [x, y, r] of [
      [0, -2, 4.2],
      [-3.4, 2.2, 3.4],
      [3.4, 2.2, 3.4],
    ]) {
      ink.beginPath();
      ink.arc(x, y, r, 0, TURN);
      ink.fill();
    }
  });

/** Points up from its stalk at the middle of the sprite. */
const leaf = (dots = 2) =>
  sprite(
    120,
    ink => {
      const fill = ink.createLinearGradient(-30, -50, 30, 0);
      fill.addColorStop(0, '#5d9a3c');
      fill.addColorStop(0.55, '#3c7a2f');
      fill.addColorStop(1, '#275a26');
      ink.fillStyle = fill;
      ink.beginPath();
      ink.moveTo(0, -6);
      for (const [cx, cy, x, y] of [
        [-10, 6, -24, 0],
        [-34, -8, -28, -18],
        [-38, -26, -30, -36],
        [-22, -34, -19, -38],
        [-16, -50, 0, -58],
        [16, -50, 19, -38],
        [22, -34, 30, -36],
        [38, -26, 28, -18],
        [34, -8, 24, 0],
        [10, 6, 0, -6],
      ])
        ink.quadraticCurveTo(cx, cy, x, y);
      ink.fill();
      ink.strokeStyle = 'rgb(205 225 150 / .6)';
      ink.lineWidth = 1.1;
      ink.beginPath();
      for (const [x, y] of [
        [0, -52],
        [-24, -32],
        [24, -32],
        [-21, -6],
        [21, -6],
      ]) {
        ink.moveTo(0, -7);
        ink.quadraticCurveTo(x * 0.3, y * 0.7, x, y);
      }
      ink.stroke();
    },
    dots
  );

/** A leaf off the page's edge, with the shadow it throws on the page. */
function overhang(kind: number, dark: [number, number, number], bright: [number, number, number]) {
  const picture = paint(kind, 640, greens(dark, bright));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 700;
  const ink = canvas.getContext('2d')!;
  ink.shadowColor = 'rgb(8 30 16 / .38)';
  ink.shadowBlur = 22;
  ink.shadowOffsetY = 12;
  ink.drawImage(picture, 30, 40);
  return canvas;
}

/** Where leaves sit along each half of the vine, and which way they lean. */
const LEAVES: [half: number, along: number, lean: number, size: number][] = [
  [0, 0.16, 0.5, 0.62],
  [0, 0.36, -0.7, 0.5],
  [0, 0.58, 0.6, 0.72],
  [0, 0.8, -0.4, 0.46],
  [0, 0.95, 0.4, 0.6],
  [1, 0.2, -0.6, 0.55],
  [1, 0.44, 0.5, 0.7],
  [1, 0.68, -0.5, 0.48],
  [1, 0.92, -0.2, 0.62],
];

/** Flowers that open the longer you wait. */
const BUDS: [half: number, along: number, size: number][] = [
  [0, 0.27, 0.34],
  [1, 0.56, 0.3],
  [0, 0.7, 0.4],
  [1, 0.8, 0.36],
  [0, 0.47, 0.28],
  [0, 0.88, 0.33],
  [1, 0.33, 0.27],
  [0, 0.1, 0.25],
  [1, 0.97, 0.38],
  [0, 0.99, 0.3],
];

const LINKS = 26;
const COILS = 46;
const SAMPLES = COILS * 12;

export function inkwell(canvas: HTMLCanvasElement, calm: boolean) {
  const ink = canvas.getContext('2d')!;
  const petals = blossom();
  const foliage = leaf();
  let scale = 1;
  let wide = 0;
  let tall = 0;

  /** Where the photo is before it leans or grows, and how much it does. */
  const frame = { x: 0, y: 0, width: 0, height: 0, tilt: 0, zoom: 1 };
  function onto() {
    ink.translate(frame.x + frame.width / 2, frame.y + frame.height / 2);
    ink.rotate(frame.tilt);
    ink.scale(frame.zoom, frame.zoom);
    ink.translate(-frame.width / 2, -frame.height / 2);
  }
  const opened = new Float32Array(BUDS.length);
  let buds = 0;
  /** The vine, both ways round from the flower, relative to the frame. */
  const halves: Point[][] = [[], []];
  let grown = 0;
  let growth = 0;
  let bloom = 0;
  let sway = 0;
  let swaying = 0;

  const waves = Array.from({ length: 6 }, () => ({ age: 9 }));
  let wave = 0;

  const px = new Float32Array(LINKS);
  const py = new Float32Array(LINKS);
  const ox = new Float32Array(LINKS);
  const oy = new Float32Array(LINKS);
  const start = { x: 0, y: 0 };
  const end = { x: 0, y: 0 };
  let attached = false;
  let restless = 0;
  /** Light running along the cord, 0 to 1, while two computers talk. */
  let charge = 0;
  let clock = 0;

  /** What grows in from the edges while the music improves. */
  const canopy: {
    picture: HTMLCanvasElement;
    size: number;
    /** 0 to 1 along the edges: up the left, over the top, down the right, back along the bottom. */
    where: number;
    lean: number;
    open: number;
    to: number;
  }[] = [];
  let kick = 0;
  let pictures: HTMLCanvasElement[] | undefined;
  /** Painting the leaves takes longer than a frame, so it's done before they are needed. */
  const ready = () =>
    (pictures ??= [
      overhang(PALM, [8, 52, 30], [70, 150, 62]),
      overhang(MONSTERA, [10, 60, 36], [62, 158, 74]),
      overhang(BANANA, [16, 70, 30], [128, 190, 74]),
      overhang(FERN, [12, 62, 34], [92, 168, 70]),
      overhang(REEDS, [18, 74, 40], [104, 176, 84]),
    ]);
  function sow() {
    const pictures = ready();
    const many = wide < 700 ? 26 : 44;
    for (let i = 0; i < many; i++) {
      const reach = Math.min(wide * 1.1, tall) * (0.4 + ((i * 29) % 11) * 0.025);
      canopy.push({
        picture: pictures[i % pictures.length],
        size: reach,
        where: (0.09 + i * 0.618034) % 1,
        lean: (((i * 47) % 100) / 100 - 0.5) * 0.9,
        open: 0,
        to: 0,
      });
    }
  }
  function drawCanopy(dt: number) {
    let left = false;
    const round = 2 * (tall + wide);
    canopy.forEach((plant, i) => {
      plant.open += (plant.to - plant.open) * Math.min(1, dt * (plant.to ? 13 : 5));
      if (!plant.to && plant.open < 0.01) return;
      left = true;
      let d = plant.where * round;
      let x = 0;
      let y = 0;
      let angle = 0;
      if (d < tall) [x, y, angle] = [0, tall - d, Math.PI / 2];
      else if ((d -= tall) < wide) [x, y, angle] = [d, 0, Math.PI];
      else if ((d -= wide) < tall) [x, y, angle] = [wide, d, -Math.PI / 2];
      else [x, y, angle] = [wide - (d - tall), tall, 0];
      const breathe = Math.sin(clock * 2.1 + i * 1.7) * 0.04 + (i % 2 ? 1 : -1) * kick * 0.12;
      // Nothing grows over his face.
      const dx = Math.max(frame.x - x, 0, x - frame.x - frame.width);
      const dy = Math.max(frame.y - y, 0, y - frame.y - frame.height);
      const s = Math.min(plant.size, Math.hypot(dx, dy) * 0.95) * plant.open * (1 + kick * 0.06);
      if (s < 40) return;
      ink.save();
      ink.translate(x, y);
      ink.rotate(angle + plant.lean + breathe);
      ink.drawImage(plant.picture, s * -0.55, s * -0.98, s * 1.1, s * 1.1);
      ink.restore();
    });
    if (!left) canopy.length = 0;
    kick = Math.max(0, kick - dt * 5);
  }

  const slices: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    angle: number;
    spin: number;
    picture: HTMLCanvasElement;
    size: number;
    home?: () => Point;
    back: number;
  }[] = [];

  function plant() {
    const { width: w, height: h } = frame;
    const gap = 7;
    const corner = 14;
    // From the right edge, over the top, and down the left. The other way goes under.
    const over: Point[] = [
      { x: w + gap, y: h * 0.3 },
      { x: w + gap, y: corner - gap },
      { x: w - corner + gap, y: -gap },
      { x: corner - gap, y: -gap },
      { x: -gap, y: corner - gap },
      { x: -gap, y: h * 0.42 },
    ];
    const under: Point[] = [
      { x: w + gap, y: h * 0.3 },
      { x: w + gap, y: h - corner + gap },
      { x: w - corner + gap, y: h + gap },
      { x: w * 0.12, y: h + gap },
    ];
    [over, under].forEach((path, half) => {
      halves[half].length = 0;
      let run = 0;
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1];
        const b = path[i];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        for (let d = 0; d < length; d += 6) {
          const wobble = Math.sin((run + d) * 0.055 + half * 2) * 4.5 * Math.min(1, (run + d) / 40);
          halves[half].push({
            x: a.x + ((b.x - a.x) * d) / length + ((b.y - a.y) / length) * wobble,
            y: a.y + ((b.y - a.y) * d) / length - ((b.x - a.x) / length) * wobble,
          });
        }
        run += length;
      }
    });
  }

  function drawVine() {
    ink.save();
    onto();
    ink.lineCap = ink.lineJoin = 'round';
    for (const pass of [0, 1])
      halves.forEach(points => {
        const count = Math.floor(points.length * growth);
        if (count < 2) return;
        ink.beginPath();
        points.forEach(({ x, y }, i) => {
          if (i < count) ink.lineTo(x - pass, y - pass);
        });
        ink.lineWidth = pass ? 1.4 : 4.6;
        ink.strokeStyle = pass ? '#86b558' : GREEN;
        ink.stroke();
        if (!pass) return;
        // The growing tip curls.
        const tip = points[count - 1];
        const before = points[Math.max(0, count - 3)];
        const heading = Math.atan2(tip.y - before.y, tip.x - before.x);
        ink.beginPath();
        for (let i = 0; i < 26; i++) {
          const a = heading - Math.PI / 2 + i * 0.36;
          const r = 9 * (1 - i / 30);
          ink.lineTo(
            tip.x + Math.cos(heading + Math.PI / 2) * 9 + Math.cos(a) * r,
            tip.y + Math.sin(heading + Math.PI / 2) * 9 + Math.sin(a) * r
          );
        }
        ink.lineWidth = 1.8;
        ink.strokeStyle = '#4f8b36';
        ink.stroke();
      });
    for (const [half, along, lean, size] of LEAVES) {
      const points = halves[half];
      const open = Math.min(1, Math.max(0, (growth - along) * 7));
      if (!open) continue;
      const i = Math.min(points.length - 2, Math.floor(points.length * along));
      const a = points[i];
      const b = points[i + 1];
      const out = Math.atan2(b.y - a.y, b.x - a.x) + (half ? Math.PI : 0);
      ink.save();
      ink.translate(a.x, a.y);
      ink.rotate(out + lean + Math.sin(sway * 1.3 + i) * swaying * 0.22);
      const s = size * open * (1.1 - 0.1 * open);
      ink.scale(s, s);
      ink.drawImage(foliage, -60, -60, 120, 120);
      ink.restore();
    }
    for (let i = 0; i < BUDS.length; i++) {
      if (opened[i] < 0.01) continue;
      const [half, along, size] = BUDS[i];
      const at = halves[half][Math.floor((halves[half].length - 1) * along)];
      // Goes past its size before it settles, like the slices do.
      const s = size * (1 - (1 - opened[i]) ** 3 * Math.cos(opened[i] * 7));
      ink.save();
      ink.translate(at.x, at.y);
      ink.rotate(i * 1.3 + Math.sin(clock * 1.8 + i) * 0.12);
      ink.scale(s, s);
      ink.drawImage(petals, -60, -60, 120, 120);
      ink.restore();
    }
    if (bloom > 0.01) {
      ink.translate(frame.width + 7, frame.height * 0.3);
      ink.rotate(0.35 + Math.sin(sway * 2.1) * swaying * 0.45);
      ink.scale(bloom * 0.62, bloom * 0.62);
      ink.drawImage(petals, -60, -60, 120, 120);
    }
    ink.restore();
  }

  function drawWaves() {
    ink.save();
    onto();
    for (const { age } of waves) {
      if (age >= 1) continue;
      const out = 10 + (1 - (1 - age) ** 2.2) * 110;
      ink.globalAlpha = (1 - age) ** 1.5 * 0.9;
      ink.lineWidth = 7 * (1 - age) + 1;
      ink.strokeStyle = '#ffc526';
      ink.beginPath();
      ink.roundRect(-out, -out, frame.width + out * 2, frame.height + out * 2, 8 + out);
      ink.stroke();
    }
    ink.restore();
  }

  /** A point on the smooth line through the links. Writes to `spot` so a frame allocates nothing. */
  const spot = { x: 0, y: 0 };
  function on(t: number) {
    const f = Math.min(t, 0.99999) * (LINKS - 1);
    const i = Math.floor(f);
    const u = f - i;
    const a = Math.max(0, i - 1);
    const d = Math.min(LINKS - 1, i + 2);
    const w0 = ((-u + 2) * u - 1) * u * 0.5;
    const w1 = ((3 * u - 5) * u * u + 2) * 0.5;
    const w2 = ((-3 * u + 4) * u + 1) * u * 0.5;
    const w3 = (u - 1) * u * u * 0.5;
    spot.x = px[a] * w0 + px[i] * w1 + px[i + 1] * w2 + px[d] * w3;
    spot.y = py[a] * w0 + py[i] * w1 + py[i + 1] * w2 + py[d] * w3;
  }
  const cx = new Float32Array(SAMPLES + 1);
  const cy = new Float32Array(SAMPLES + 1);
  const depth = new Float32Array(SAMPLES + 1);
  function drawCord() {
    if (!attached) return;
    let lastX = px[0];
    let lastY = py[0];
    let tx = 0;
    let ty = 1;
    for (let i = 0; i <= SAMPLES; i++) {
      const t = i / SAMPLES;
      on(t);
      const dx = spot.x - lastX;
      const dy = spot.y - lastY;
      const length = Math.hypot(dx, dy);
      if (length > 0.01) {
        tx = dx / length;
        ty = dy / length;
      }
      lastX = spot.x;
      lastY = spot.y;
      const a = t * COILS * TURN;
      // Straight where it leaves the vine and where it meets the stem.
      const r = 8.5 * Math.min(1, t * 9, (1 - t) * 9);
      const side = Math.sin(a) * r;
      const along = Math.cos(a) * r * 0.5;
      cx[i] = spot.x - ty * side + tx * along;
      cy[i] = spot.y + tx * side + ty * along;
      depth[i] = Math.cos(a);
    }
    ink.lineCap = ink.lineJoin = 'round';
    for (const [near, width, colour] of [
      [false, 4.4, '#1d4a1f'],
      [true, 5.2, '#1f5321'],
      [true, 3.4, '#4d8f38'],
      [true, 1.1, '#a9d074'],
    ] as const) {
      ink.beginPath();
      let down = false;
      for (let i = 0; i <= SAMPLES; i++) {
        const shows = near ? depth[i] > -0.12 : depth[i] < 0.12;
        if (shows && down) ink.lineTo(cx[i], cy[i]);
        else if (shows) ink.moveTo(cx[i], cy[i]);
        down = shows;
      }
      ink.lineWidth = width;
      ink.strokeStyle = colour;
      ink.stroke();
    }
    if (!charge) return;
    ink.lineWidth = 4;
    ink.strokeStyle = '#ffe07a';
    ink.beginPath();
    for (let i = 0; i < SAMPLES; i++) {
      // Packets, not a glow: short runs of cord light up and travel to the photo.
      const phase = (i / SAMPLES) * 9 + clock * 5.5;
      const lit = (phase % 1) * charge > 0.72 && ((phase | 0) * 7) % 5 !== 0;
      if (!lit || depth[i] < -0.12) continue;
      ink.moveTo(cx[i], cy[i]);
      ink.lineTo(cx[i + 1], cy[i + 1]);
    }
    ink.stroke();
  }

  function drawSlices(dt: number) {
    const ground = tall;
    for (let i = slices.length - 1; i >= 0; i--) {
      const slice = slices[i];
      if (slice.home) {
        const { x, y } = slice.home();
        slice.back = Math.min(1, slice.back + dt * 2.6);
        const pull = slice.back ** 3;
        slice.x += (x - slice.x) * pull;
        slice.y += (y - slice.y) * pull;
        slice.angle *= 1 - pull;
        if (slice.back === 1) {
          slices.splice(i, 1);
          continue;
        }
      } else {
        slice.vy += 2600 * dt;
        slice.x += slice.vx * dt;
        slice.y += slice.vy * dt;
        slice.angle += slice.spin * dt;
        const r = slice.size / 2;
        if (slice.y > ground - r) {
          slice.y = ground - r;
          slice.vy *= -0.46;
          if (Math.abs(slice.vy) < 60) slice.vy = 0;
          slice.vx *= 0.985;
          slice.spin = slice.vx / r;
        }
        if (slice.x < r || slice.x > wide - r) {
          slice.x = Math.min(wide - r, Math.max(r, slice.x));
          slice.vx *= -0.6;
        }
      }
      ink.save();
      ink.translate(slice.x, slice.y);
      ink.rotate(slice.angle);
      ink.drawImage(slice.picture, -slice.size / 2, -slice.size / 2, slice.size, slice.size);
      ink.restore();
    }
  }

  /** The cord moves in steps of its own, so it hangs the same on every screen. */
  const STEP = 1 / 120;
  let owed = 0;
  function swing(dt: number) {
    if (!attached) return;
    owed = Math.min(owed + dt, 0.05);
    while (owed >= STEP) {
      step();
      owed -= STEP;
    }
    restless = moved > 2 ? 0.4 : Math.max(0, restless - dt);
  }
  let moved = 0;
  function step() {
    const span = Math.hypot(end.x - start.x, end.y - start.y);
    const rest = Math.max(span * 1.015, 120) / (LINKS - 1);
    const drag = calm ? 0.85 : 0.987;
    const fall = 1500 * STEP * STEP;
    moved = 0;
    for (let i = 1; i < LINKS - 1; i++) {
      const vx = (px[i] - ox[i]) * drag;
      const vy = (py[i] - oy[i]) * drag;
      ox[i] = px[i];
      oy[i] = py[i];
      px[i] += vx;
      py[i] += vy + fall;
      moved += Math.abs(vx) + Math.abs(vy);
    }
    for (let pass = 0; pass < 10; pass++) {
      px[0] = start.x;
      py[0] = start.y;
      px[LINKS - 1] = end.x;
      py[LINKS - 1] = end.y;
      for (let i = 1; i < LINKS; i++) {
        const dx = px[i] - px[i - 1];
        const dy = py[i] - py[i - 1];
        const length = Math.hypot(dx, dy) || 1;
        const off = (length - rest) / length / 2;
        px[i - 1] += dx * off;
        py[i - 1] += dy * off;
        px[i] -= dx * off;
        py[i] -= dy * off;
      }
    }
  }

  return {
    frame,
    end,
    size(width: number, height: number) {
      wide = width;
      tall = height;
      scale = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
    },
    /** Follows the photo, wherever its middle is and however it leans. Returns whether it moved. */
    follow(midX: number, midY: number, width: number, height: number, tilt = 0, zoom = 1) {
      if (width !== frame.width || height !== frame.height) {
        frame.width = width;
        frame.height = height;
        plant();
      }
      const x = midX - width / 2;
      const y = midY - height / 2;
      const moved = x !== frame.x || y !== frame.y || tilt !== frame.tilt || zoom !== frame.zoom;
      frame.x = x;
      frame.y = y;
      frame.tilt = tilt;
      frame.zoom = zoom;
      const out = (width / 2 + 9) * zoom;
      const up = height * -0.2 * zoom;
      start.x = midX + out * Math.cos(tilt) - up * Math.sin(tilt);
      // Off the top of the window the cord is only a direction.
      const flower = midY + out * Math.sin(tilt) + up * Math.cos(tilt);
      start.y = Math.min(tall + 40, Math.max(-70, flower));
      // On a phone that would cross the words, so there it slips out at the side.
      const aside = wide < 700 && attached ? Math.min(1, Math.max(0, -flower / 160)) : 0;
      start.x += (wide + 30 - start.x) * aside;
      start.y += (end.y - 50 - start.y) * aside;
      return moved;
    },
    grow(to: number) {
      grown = Math.min(1, Math.max(grown, to));
      if (calm) growth = grown;
    },
    shout() {
      waves[wave++ % waves.length].age = calm ? 0.45 : 0;
      swaying = 1;
    },
    attach() {
      attached = true;
      for (let i = 0; i < LINKS; i++) {
        const t = i / (LINKS - 1);
        px[i] = ox[i] = start.x + (end.x - start.x) * t;
        py[i] = oy[i] = start.y + (end.y - start.y) * t;
      }
    },
    charge(to: number) {
      charge = to;
    },
    /** The cord jumps, a little more in the middle. */
    nudge(force: number) {
      for (let i = 1; i < LINKS - 1; i++) oy[i] += force * Math.sin((i / LINKS) * Math.PI);
      restless = 0.4;
    },
    /** Opens one more flower. */
    bud() {
      buds = Math.min(BUDS.length, buds + 1);
    },
    ready,
    /** Some more leaves, all at once. */
    sprout(count: number) {
      if (!canopy.length) sow();
      kick = calm ? 0 : 1;
      for (const plant of canopy) {
        if (plant.to) continue;
        if (count-- <= 0) break;
        plant.to = 1;
        if (calm) plant.open = 1;
      }
    },
    wither() {
      for (const plant of canopy) plant.to = 0;
      buds = 0;
    },
    toss(picture: HTMLCanvasElement, x: number, y: number, size: number, vx: number, vy: number) {
      slices.push({ x, y, vx, vy, angle: 0, spin: vx / 30, picture, size, back: 0 });
      return slices.at(-1)!;
    },
    /** Draws a frame. Returns whether there is any reason for another. */
    tick(dt: number) {
      clock += dt;
      sway += dt * 17;
      swaying = calm ? 0 : Math.max(0, swaying - dt * 1.1);
      growth += (grown - growth) * Math.min(1, dt * 3.2);
      if (grown - growth < 0.001) growth = grown;
      const open = Math.min(1, grown * 4);
      bloom += (open - bloom) * Math.min(1, dt * 5);
      swing(dt);
      ink.setTransform(scale, 0, 0, scale, 0, 0);
      ink.clearRect(0, 0, wide, tall);
      let busy = false;
      for (let i = 0; i < BUDS.length; i++) {
        const gap = (i < buds ? 1 : 0) - opened[i];
        if (!gap) continue;
        busy = true;
        opened[i] = calm
          ? opened[i] + gap
          : opened[i] + Math.sign(gap) * Math.min(Math.abs(gap), dt * 2.2);
      }
      const seen = frame.y < tall + 80 + frame.height && frame.y + frame.height * 2 > -80;
      if (seen) drawWaves();
      for (const w of waves)
        if (w.age < 1) {
          w.age += dt / (calm ? 2 : 0.95);
          busy = true;
        }
      if (canopy.length) drawCanopy(dt);
      if (seen) drawVine();
      drawCord();
      if (slices.length) drawSlices(dt);
      return (
        busy ||
        growth !== grown ||
        open - bloom > 0.002 ||
        swaying > 0 ||
        charge > 0 ||
        slices.length > 0 ||
        canopy.length > 0 ||
        (attached && restless > 0)
      );
    },
    stir() {
      restless = 0.4;
    },
  };
}
export type Inkwell = ReturnType<typeof inkwell>;
