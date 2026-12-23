/**
 * Two ways in without a cut. In 1998 the letters of the logo turn out to be windows, and you
 * fly through one. In 2026 a picture of the place grows until you are in it, and when that
 * isn't on the screen the page was written on the sky all along: look down, and there you
 * are. On the way out the place becomes a picture again and makes room for the page.
 */
import type { World } from '..';
import type { Room } from '../../doors';
import { clamp, inOut } from '../../lib/math';
import { halfAngle } from '../lens';
import { backThroughThePicture } from '../../doors/2026/through';
import logo from '../../assets/eras/1998/logo.jpg?url';

const page = document.querySelector<HTMLElement>('.page')!;

export interface Way {
  /** Before anything has loaded. The page is still all there is. */
  wait(): void | Promise<void>;
  /** The world is ready, one frame before it is seen. Settles when they have arrived. */
  open(world: World): Promise<void>;
}

/** Shows the page a little longer, above or below the world. Returns how to put it back. */
function keepPage(room: Room, above: boolean) {
  const mine: Record<string, string> = { visibility: 'visible', 'will-change': 'transform' };
  if (above) Object.assign(mine, { position: 'relative', 'z-index': '6', background: 'none' });
  const before = Object.keys(mine).map(name => [name, page.style.getPropertyValue(name)]);
  for (const name in mine) page.style.setProperty(name, mine[name]);
  room.stage.style.background = 'none';
  let done = false;
  const restore = () => {
    if (done) return;
    done = true;
    for (const [name, value] of before) page.style.setProperty(name, value);
    for (const name of ['transform', 'transform-origin', 'opacity'])
      page.style.removeProperty(name);
    if (!page.getAttribute('style')) page.removeAttribute('style');
    room.stage.style.background = '';
  };
  room.signal.addEventListener('abort', restore);
  return restore;
}

/** Runs `step` with 0…1 over `ms`, once per drawn frame. */
export const over = (world: World, ms: number, step: (t: number) => void) =>
  new Promise<void>(done => {
    let gone = 0;
    let running = true;
    world.onFrame(({ lapse }) => {
      if (!running) return;
      gone += lapse * 1000;
      const t = clamp(gone / ms);
      step(t);
      if (t < 1) return;
      running = false;
      done();
    });
  });

const fade = (room: Room): Way => {
  const restore = keepPage(room, false);
  room.stage.style.opacity = '0';
  return {
    wait() {},
    async open(world) {
      await over(world, 300, t => (room.stage.style.opacity = String(t)));
      room.stage.style.opacity = '';
      restore();
    },
  };
};

export function throughTheLogo(room: Room): Way {
  const brand = document.querySelector('.brand')?.getBoundingClientRect();
  if (room.calm || !brand?.width || brand.bottom < 0) return fade(room);
  const { stage } = room;
  const restore = keepPage(room, false);
  // The picture sits in the middle of its box, 336 by 77.
  const wide = Math.min(brand.width, (brand.height * 336) / 77);
  const high = (wide * 77) / 336;
  const box = { x: brand.x + (brand.width - wide) / 2, y: brand.y + (brand.height - high) / 2 };
  // The I of TIMM is the straightest way through.
  const eye = { x: box.x + wide * 0.1195, y: box.y + high * 0.47 };
  stage.style.clipPath = 'inset(100%)';
  let cover: HTMLCanvasElement;
  let paint: HTMLImageElement;
  const nudge = page.animate(
    { transform: ['none', 'scale(1.16)'] },
    { duration: 2400, easing: 'cubic-bezier(.3,.4,.4,1)', fill: 'forwards' }
  );
  page.style.transformOrigin = `${eye.x - page.getBoundingClientRect().x}px ${eye.y - page.getBoundingClientRect().y}px`;
  // Around the black page the browser is white. Up close that would be a glaring frame.
  const dark = document.createElement('div');
  dark.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none';
  document.body.prepend(dark);
  // Without this a phone zooms out to fit the growing page.
  document.body.style.overflow = 'clip';
  const settle = () => {
    nudge.cancel();
    dark.remove();
    document.body.style.overflow = '';
    if (!document.body.getAttribute('style')) document.body.removeAttribute('style');
  };
  room.signal.addEventListener('abort', settle);

  return {
    async wait() {
      paint = new Image();
      paint.src = logo;
      await paint.decode();
      cover = document.createElement('canvas');
      cover.width = 336 * 4;
      cover.height = 77 * 4;
      const pen = cover.getContext('2d', { willReadFrequently: true })!;
      pen.drawImage(paint, 0, 0, cover.width, cover.height);
      // Wherever the logo has light, the black in front of the jungle gets a hole.
      const picture = pen.getImageData(0, 0, cover.width, cover.height);
      const { data } = picture;
      for (let i = 0; i < data.length; i += 4) {
        const light = Math.max(data[i], data[i + 1], data[i + 2]);
        data[i] = data[i + 1] = data[i + 2] = 0;
        data[i + 3] = 255 - clamp((light - 26) / 44) * 255;
      }
      pen.putImageData(picture, 0, 0);
      for (const el of [cover, paint])
        el.style.cssText = `position:absolute;left:0;top:0;width:${wide}px;height:${high}px;max-width:none;transform-origin:0 0;will-change:transform;pointer-events:none`;
    },
    async open(world) {
      stage.append(cover, paint);
      const [W, H] = [stage.clientWidth, stage.clientHeight];
      const most = Math.max(W / (wide * 0.03), H / (high * 0.8)) * 2.4;
      // Go on from wherever the slow push has got to.
      const start = new DOMMatrix(getComputedStyle(page).transform).a || 1;
      nudge.cancel();
      await over(world, 850, t => {
        const e = t ** 1.4;
        const scale = start * (most / start) ** e;
        // The letter drifts to the middle of the view as it comes closer.
        const drift = clamp(e * 2.2);
        const at = {
          x: eye.x + (W / 2 - eye.x) * drift - (eye.x - box.x) * scale,
          y: eye.y + (H / 2 - eye.y) * drift - (eye.y - box.y) * scale,
        };
        const move = `translate(${at.x}px,${at.y}px) scale(${scale})`;
        cover.style.transform = paint.style.transform = move;
        paint.style.opacity = String(1 - clamp(t * 3.2));
        dark.style.opacity = String(clamp(t * 4));
        // A little inside the letters' box, or its edge shows as a line.
        const [left, top] = [Math.max(0, at.x + scale), Math.max(0, at.y + scale)];
        const right = Math.max(0, W - at.x - (wide - 1) * scale);
        const bottom = Math.max(0, H - at.y - (high - 1) * scale);
        stage.style.clipPath = `inset(${top}px ${right}px ${bottom}px ${left}px)`;
        if (scale < 14)
          page.style.transform = `translate(${(W / 2 - eye.x) * drift}px,${(H / 2 - eye.y) * drift}px) scale(${scale})`;
        else page.style.visibility = 'hidden';
      });
      cover.remove();
      paint.remove();
      settle();
      stage.style.clipPath = '';
      restore();
    },
  };
}

/** How far up they look at first. */
const UP = 1.12;

export function fromTheSky(room: Room): Way {
  if (room.calm) return fade(room);
  const { stage } = room;
  const restore = keepPage(room, true);
  // The paper turns into sky at once, light enough to go on reading. The real one comes in over it.
  const paper = document.createElement('div');
  const cloud = (x: number, y: number, w: number, h: number) =>
    `radial-gradient(${w}% ${h}% at ${x}% ${y}%,#f3e4d6b0,#f3e4d600)`;
  paper.style.cssText = `position:absolute;inset:-6% -20%;will-change:transform,opacity;background:${[
    cloud(24, 30, 15, 8),
    cloud(33, 36, 22, 10),
    cloud(70, 18, 18, 7),
    cloud(62, 66, 26, 12),
    cloud(78, 72, 16, 9),
  ]},linear-gradient(#5f95d6,#b3cbe6)`;
  stage.append(paper);
  paper.animate({ opacity: [0, 1] }, { duration: 600, easing: 'ease-out' });
  // The browser moves this by itself, also while the jungle is being built.
  paper.animate({ transform: ['none', 'translate(5%,-3%)'] }, { duration: 6000, fill: 'both' });
  return {
    wait() {},
    async open(world) {
      const { player } = world;
      const view = world.engine.element;
      const down = player.pitch;
      const half = stage.clientHeight / 2;
      // Same lens as the engine: a point of the sky moves this many pixels when the head does.
      const lens = half / Math.tan(halfAngle(stage.clientWidth / stage.clientHeight));
      player.pitch = UP;
      view.style.cssText = 'position:absolute;inset:0;opacity:0';
      await over(world, 240, t => {
        player.pitch = UP;
        view.style.opacity = String(t);
      });
      view.removeAttribute('style');
      paper.remove();
      let before = UP;
      await over(world, 950, t => {
        // What they do with their own hand meanwhile is added, not undone.
        const goal = UP + (down - UP) * inOut(t);
        const tilt = UP - before;
        page.style.transform = `translateY(${-lens * Math.tan(Math.min(1.5, tilt))}px)`;
        if (tilt > 1.05) page.style.visibility = 'hidden';
        player.turn(0, goal - before);
        before = goal;
      });
      restore();
    },
  };
}

/** Call before the world opens, so that its last picture can be taken while it still has one. */
export function farewell(room: Room, world: () => World | undefined) {
  const root = document.documentElement;
  room.signal.addEventListener('abort', () => {
    const last = world();
    if (!last || last.engine.gl.isContextLost()) return;
    const { element } = last.engine;
    last.engine.render(performance.now() / 1000, 0);
    const still = document.createElement('canvas');
    still.width = element.width / 2;
    still.height = element.height / 2;
    still.getContext('2d')!.drawImage(element, 0, 0, still.width, still.height);
    still.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;z-index:5;pointer-events:none;transform-origin:0 0;will-change:transform,clip-path';
    still.setAttribute('aria-hidden', 'true');
    document.body.append(still);
    if (!room.calm && backThroughThePicture(still)) return;
    const logo = document.querySelector('.brand')?.getBoundingClientRect();
    const old = root.dataset.era === '1998' && logo && logo.bottom > 0;
    const out = room.calm
      ? still.animate({ opacity: [1, 0] }, 200)
      : old
        ? // The way Quake's window shrinks: in steps.
          still.animate(
            {
              clipPath: [
                'inset(0)',
                `inset(${logo.top}px ${innerWidth - logo.right}px ${innerHeight - logo.bottom}px ${logo.left}px)`,
              ],
            },
            { duration: 420, easing: 'steps(9)' }
          )
        : still.animate(
            { transform: ['none', 'translateY(100%)'], opacity: [1, 1, 0.6] },
            { duration: 520, easing: 'cubic-bezier(.6,0,.25,1)' }
          );
    if (!old && !room.calm)
      page.animate(
        { transform: ['translateY(-34vh)', 'none'], opacity: [0, 1] },
        { duration: 520, easing: 'cubic-bezier(.6,0,.25,1)' }
      );
    const gone = () => still.remove();
    out.finished.then(gone, gone);
  });
}
