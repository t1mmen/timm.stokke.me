/** Once everybody has been found, there is a photo of all of them. */
import { drawWearing, PRINT, type Frame } from '../doors/2003/sprites';
import { clamp, dice, mix, soft } from '../lib/math';
import { comeOver, enlist, inside, over, say, show, type Cue } from './cue';
import { everyday, hats, type HatName } from './hats';
import type { Stage } from './stage';
import { drawHat, drawHorse, drawMonitor, drawZucchini } from './things';

type On = CanvasRenderingContext2D;
const prints = new Map<string, HTMLCanvasElement>();
function stand(on: On, x: number, y: number, frame: Frame, size: number, hat?: HatName, flip = 1) {
  const key = `${frame} ${hat}`;
  let print = prints.get(key);
  if (!print) prints.set(key, (print = drawWearing(frame, hat && hats[hat])));
  on.save();
  on.translate(x, y);
  on.scale(flip * size, size);
  on.drawImage(print, -PRINT.x, -PRINT.y);
  on.restore();
}

const tallFor = (wide: number) => Math.round(clamp(wide * 0.66, 200, 262));
/** Out in the best nature, with the smallest at the back. */
function drawEveryone(on: On, wide: number, tall: number, crew: number) {
  on.imageSmoothingEnabled = false;
  const roll = dice(2026);
  // How they stand, from the front to the back.
  const rows: { y: number; size: number; many: number }[] = [];
  let left = crew - 1;
  let size = 1.3;
  let y = tall - 26;
  while (left > 0) {
    const many = Math.min(left, Math.floor((wide + 10) / (13.5 * size)));
    rows.push({ y, size, many });
    left -= many;
    y -= 14.5 * size;
    size *= 0.935;
  }
  const back = rows.at(-1)!;
  const hill = back.y - 3;

  const sky = on.createLinearGradient(0, 0, 0, hill);
  sky.addColorStop(0, '#5db4e6');
  sky.addColorStop(1, '#d5eef4');
  on.fillStyle = sky;
  on.fillRect(0, 0, wide, hill);
  const px = 3;
  const ridge = (base: number, high: number, ink: string, snow: string, seed: number) => {
    const at = dice(seed);
    const peaks = Array.from({ length: Math.ceil(wide / 110) + 2 }, (_, i) => ({
      x: (i - 0.5 + at() * 0.7) * 110,
      h: high * (0.55 + at() * 0.45),
      steep: 0.62 + at() * 0.5,
    }));
    for (let x = 0; x < wide; x += px) {
      const top = Math.max(0, ...peaks.map(({ x: at, h, steep }) => h - Math.abs(x - at) * steep));
      const rough = Math.round((top + at() * 5) / px) * px;
      on.fillStyle = ink;
      on.fillRect(x, base - rough, px, rough);
      const cap = Math.max(0, rough - high * 0.58 + at() * 7);
      on.fillStyle = snow;
      on.fillRect(x, base - rough, px, Math.round(cap / px) * px);
    }
  };
  ridge(hill - 12, Math.min(hill * 0.62, 84), '#7f8fa8', '#f7fbff', 11);
  ridge(hill - 10, Math.min(hill * 0.36, 46), '#56697f', '#dfe9f2', 5);
  on.fillStyle = '#27bfc7';
  on.fillRect(0, hill - 14, wide, 20);
  on.fillStyle = '#8fe6e6';
  for (let i = 0; i < wide / 14; i++) on.fillRect(roll() * wide, hill - 13 + roll() * 9, 9, 1.5);
  const grass = on.createLinearGradient(0, hill, 0, tall);
  grass.addColorStop(0, '#8cbf6c');
  grass.addColorStop(1, '#4f8142');
  on.fillStyle = grass;
  for (let x = 0; x < wide; x += px) {
    const top = hill + Math.round((Math.sin(x / 90) * 3 + roll() * 2) / 1.5) * 1.5;
    on.fillRect(x, top, px, tall - top);
  }

  // The things they came with, at the back where they don't block the view.
  drawAt(on, wide * 0.86, hill + 8, 0.28, () =>
    drawMonitor(on, 190, { loaded: 1, text: 'since 1997' }, 0)
  );
  const poses: Frame[] = ['idle', 'breathe', 'idle', 'wave', 'idle', 'peer', 'breathe', 'reach'];
  for (const [i, { y, size, many }] of [...rows.entries()].reverse()) {
    const step = wide / many;
    const isFront = i === 0;
    for (let k = 0; k < many; k++) {
      let x = (k + 0.5) * step + (i % 2 ? 0.25 : -0.25) * step + (roll() - 0.5) * 3;
      // Room in the middle of the first row, for two.
      if (isFront)
        x = mix(
          k < many / 2 ? 0 : wide / 2 + 48,
          k < many / 2 ? wide / 2 - 48 : wide,
          ((k % Math.ceil(many / 2)) + 0.5) / Math.ceil(many / 2)
        );
      const hat = roll() < 0.64 ? everyday[Math.floor(roll() * everyday.length)] : undefined;
      const isJudge = i === 2 && k === Math.floor(many * 0.2);
      const pose = roll() < 0.02 ? 'nap' : poses[Math.floor(roll() * poses.length)];
      stand(
        on,
        x,
        y + (roll() - 0.5) * 4,
        pose,
        size,
        isJudge ? 'judge' : hat,
        roll() < 0.5 ? 1 : -1
      );
    }
    // Over their heads, in the third row.
    if (i === 3) drawAt(on, wide * 0.27, y - 27 * size, 1, () => drawZucchini(on, 104));
    if (i === 2) {
      drawAt(on, wide * 0.7, y - 24 * size, 1, () => {
        let up = 0;
        for (const name of ['chef', 'top', 'crown', 'wizard', 'cowboy', 'party'] as const) {
          drawHat(on, name, Math.sin(up / 9) * 2, up);
          up -= hats[name].art.length * 1.35;
        }
      });
    }
  }
  const low = tall - 9;
  const [rear, head] = [0, 34].map(more => ({ x: wide * 0.13 + more, y: low }));
  for (const { x, y } of [rear, head]) stand(on, x, y, 'idle', 1.5);
  drawHorse(on, rear, head, 1, 0.6);
  stand(on, wide / 2 + 21, low, 'wave', 1.9, undefined, -1);
  stand(on, wide / 2 - 24, low, 'dogSit', 1.9);
}
function drawAt(on: On, x: number, y: number, size: number, draw: () => void) {
  on.save();
  on.translate(x, y);
  on.scale(size, size);
  draw();
  on.restore();
}

/** Made once for each width of the wall. */
let print: { wide: number; canvas: HTMLCanvasElement } | undefined;
function develop(crew: number) {
  const wide = document.querySelector('.photos ul')!.clientWidth;
  if (print?.wide !== wide) {
    const canvas = document.createElement('canvas');
    const tall = tallFor(wide);
    canvas.width = wide * 2;
    canvas.height = tall * 2;
    const on = canvas.getContext('2d')!;
    on.scale(2, 2);
    drawEveryone(on, wide, tall, crew);
    print = { wide, canvas };
  }
  return print.canvas;
}

/**
 * On the wall with the others. What is below it moves down, and whoever is reading there shouldn't
 * notice.
 */
export function hang(stage: Stage, crew: number, signal: AbortSignal) {
  if (document.querySelector('.everyone')) return;
  const canvas = develop(crew);
  const wall = document.querySelector('.photos ul')!;
  const next = wall.closest('section')!.nextElementSibling!;
  const figure = document.createElement('figure');
  figure.className = 'everyone';
  const img = new Image(canvas.width / 2, canvas.height / 2);
  // Safari keeps no room for a picture that isn't there yet, and the page would jump.
  img.style.aspectRatio = `${canvas.width} / ${canvas.height}`;
  img.alt = `All ${crew} of me on a hill by a turquoise lake, most of us in a hat, with Indy sitting in front. Drawn in large pixels.`;
  const caption = document.createElement('figcaption');
  const time = document.createElement('time');
  time.textContent = time.dateTime = String(new Date().getFullYear());
  caption.append('All of me, and Indy. ', time);
  figure.append(img, caption);
  let address = '';
  canvas.toBlob(blob => {
    if (signal.aborted || !blob) return;
    img.src = address = URL.createObjectURL(blob);
  });
  const { bottom } = wall.getBoundingClientRect();
  const from = bottom + scrollY;
  const was = next.getBoundingClientRect().top;
  wall.after(figure);
  const by = next.getBoundingClientRect().top - was;
  if (bottom < innerHeight * 0.4) scrollBy({ top: by, behavior: 'instant' });
  for (const timm of stage.everyone) if (timm.y > from) timm.y += by;
  stage.recheck();
  signal.addEventListener('abort', () => {
    figure.remove();
    URL.revokeObjectURL(address);
  });
}

/** Everybody, for once. */
export async function pose(cue: Cue, isDone: () => void) {
  const { stage, scene, lead, crew } = cue;
  const { page, view } = stage;
  const middle = (page.left + page.right) / 2;
  const floor = () => view.bottom - 6;
  await comeOver(cue, inside(stage, middle + 20), floor());
  await say(cue, lead, "that's all we know about him.", 2);
  await say(cue, lead, 'EVERYBODY! PHOTO!', 1.5, true);
  lead.busy = true;
  const wide = Math.min(page.width - 16, page.right - page.left + 40);
  const across = Math.floor(wide / 14.5);
  const room = view.bottom - view.top;
  const rows = Math.ceil((crew - 1) / across);
  const step = Math.min(15, (room * 0.52) / rows);
  // From the back to the front, or they would stand on each other's heads.
  const spots = Array.from({ length: crew - 1 }, (_, i) => {
    const row = rows - 1 - Math.floor(i / across);
    const x = middle + ((i % across) - (across - 1) / 2) * 14.5 + (row % 2) * 6 - 3;
    return { x, up: 20 + row * step };
  });
  let here = 0;
  const team = Promise.all(
    spots.map(async ({ x, up }, i) => {
      const y = floor() - up;
      await scene.wait((i / crew) * 1.9);
      const timm = await enlist(
        cue,
        0,
        { x, y },
        i % 3 ? undefined : everyday[i % everyday.length]
      );
      timm.busy = true;
      timm.speed = 420;
      await stage.go(timm, x, y);
      timm.facing = x < middle ? 1 : -1;
      timm.pose = i % 9 === 4 ? 'wave' : undefined;
      here++;
      return timm;
    })
  );
  // They come in through each other, and stand in rows.
  const sort = scene.each(() => {
    stage.everyone.sort((a, b) => a.y - b.y);
    return here === spots.length;
  });
  const all = await team;
  await sort;
  await scene.wait(0.3);
  await say(cue, lead, 'say zucchini.', 1.4);
  for (const timm of all) timm.pose = 'wave';
  stage.say(all[Math.floor(crew * 0.4)], 'ZUCCHINI', 1.2, true);
  await scene.wait(1);
  await say(cue, lead, 'wait. where is Indy?', 1.6);
  for (const timm of all) timm.pose = 'peer';
  const dog = stage.hire({
    kind: 'dog',
    x: -30,
    y: floor(),
    scene,
    speed: 130,
    busy: true,
  });
  await stage.go(dog, middle - 22, floor());
  dog.pose = 'dogSit';
  for (const timm of all) timm.pose = 'wave';
  lead.pose = 'wave';
  await scene.wait(0.6);
  let flash = 0;
  show(
    cue,
    on => {
      if (!flash) return;
      on.fillStyle = `rgb(255 255 255 / ${flash})`;
      on.fillRect(0, view.top - 300, page.width, innerHeight + 600);
    },
    true
  );
  await over(scene, 0.09, t => (flash = t * 0.9));
  // There it is.
  const canvas = develop(crew);
  const long = Math.min(page.width - 40, 440);
  const tall = (long * canvas.height) / canvas.width;
  const at = { x: page.width / 2, y: 0, size: 0, turn: 0 };
  show(
    cue,
    on => {
      if (!at.size) return;
      on.save();
      on.translate(at.x, view.top + at.y);
      on.rotate(at.turn);
      on.scale(at.size, at.size);
      on.fillStyle = 'rgb(0 0 0 / 0.25)';
      on.fillRect(-long / 2 - 8, -tall / 2 - 6, long + 20, tall + 44);
      on.fillStyle = '#fff';
      on.fillRect(-long / 2 - 10, -tall / 2 - 10, long + 20, tall + 44);
      on.imageSmoothingEnabled = true;
      on.drawImage(canvas, -long / 2, -tall / 2, long, tall);
      on.restore();
    },
    true
  );
  at.y = Math.max(tall / 2 + 20, room * 0.32);
  at.turn = -0.03;
  await over(scene, 0.55, t => {
    flash = 0.9 * (1 - t);
    at.size = 0.4 + 0.6 * soft(t) + Math.sin(t * Math.PI) * 0.06;
  });
  flash = 0;
  for (const timm of all) {
    timm.pose = undefined;
    stage.leave(timm);
  }
  await scene.wait(2);
  await say(cue, lead, 'he looks good in it. all of him.', 2.4);
  lead.pose = undefined;
  // Off to the wall, wherever that is from here.
  const wall = stage.boxOf(document.querySelector('.photos ul')!);
  const goal = wall.bottom + 90 - view.top;
  const [fromY, toY] = [at.y, clamp(goal, -tall, room + tall)];
  await over(scene, 0.8, t => {
    at.y = mix(fromY, toY, soft(t));
    at.size = 1 - soft(t) * 0.25;
    at.turn = mix(-0.03, 0.1, t);
  });
  at.size = 0;
  isDone();
  dog.busy = false;
  stage.leave(dog);
  await say(
    cue,
    lead,
    goal < 0 ? "it's up there, with the others." : "it's on the wall, with the others.",
    3
  );
}
