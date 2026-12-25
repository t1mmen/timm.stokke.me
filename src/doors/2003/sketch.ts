/**
 * Every dot he fetches is also plotted on the graph, in the flat years, joined up
 * like a puzzle for children. By the tenth it has ears.
 */
import { clamp } from '../../lib/math';
import { STILL, type Dog } from './marley';
import { drawLines, FACE, NOSE, ORDER, starAt, STARS } from './sky';

/** How long a dot is on its way here. */
export const FLIES = 0.55;

export function sketch(canvas: HTMLCanvasElement, calm: boolean) {
  const ctx = canvas.getContext('2d')!;
  const dog: Dog = { ...STILL };
  const spot = { x: 0, y: 0 };
  const xs = new Float32Array(STARS);
  const ys = new Float32Array(STARS);
  const lit = new Float32Array(STARS);
  let [left, top, wide, tall, scale] = [0, 0, 0, 0, 1];
  /** When each came, and until when there is something to see. */
  const came = new Float32Array(STARS).fill(Infinity);
  let busy = 0;
  let nod = -9;

  return {
    /** Between the last hill and the marker, where nothing happened. */
    fit() {
      const svg = document.querySelector('.plot svg')!.getBoundingClientRect();
      const strip = document.querySelector('.strip')!.getBoundingClientRect();
      const plot = document.querySelector('.plot')!.getBoundingClientRect();
      const flat = document.querySelector<HTMLElement>('.stops [data-stop="2002"]')!;
      canvas.hidden = svg.height < 20;
      if (canvas.hidden) return;
      dog.unit = (svg.bottom - strip.top - 9) / 118;
      wide = dog.unit * 120;
      tall = svg.bottom - strip.top;
      left = plot.left + plot.width * Number(flat.style.getPropertyValue('--at')) - wide / 2;
      top = strip.top;
      dog.x = wide / 2;
      dog.y = tall - 3;
      scale = Math.min(devicePixelRatio, 3);
      canvas.width = Math.ceil(wide * scale);
      canvas.height = Math.ceil(tall * scale);
      canvas.style.cssText = `left:${left}px;top:${top}px;width:${wide}px;height:${tall}px`;
      busy = Infinity;
    },
    /** Where in the window the next one goes. */
    spot(place: number) {
      // Every star is out by then, so the rest go to her nose.
      starAt(ORDER[place] ?? NOSE, dog, spot);
      spot.x += left;
      spot.y += top;
      return spot;
    },
    plot(place: number, clock: number) {
      came[ORDER[place]] = clock + (calm ? 0 : FLIES);
      if (place === FACE - 1) nod = clock + FLIES;
      busy = clock + 3;
    },
    clear() {
      came.fill(Infinity);
      busy = Infinity;
    },
    draw(clock: number) {
      if (canvas.hidden || clock > busy) return;
      if (busy === Infinity) busy = clock + 3;
      const since = clock - nod;
      dog.tilt = calm || since < 0 ? 0 : Math.sin(since * 9) * 0.28 * Math.exp(-since * 1.7);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, wide, tall);
      for (let i = 0; i < STARS; i++) {
        starAt(i, dog, spot);
        xs[i] = spot.x;
        ys[i] = spot.y;
        lit[i] = clamp((clock - came[i]) * 6);
      }
      ctx.strokeStyle = '#800000';
      ctx.lineWidth = 0.9;
      drawLines(ctx, xs, ys, lit, 0.75, false);
      ctx.fillStyle = '#f00';
      ctx.globalAlpha = 1;
      for (let i = 0; i < STARS; i++) {
        if (!lit[i] || i === NOSE) continue;
        const pop = calm ? 0 : 2.6 * Math.max(0, 1 - (clock - came[i]) * 3);
        ctx.beginPath();
        ctx.arc(xs[i], ys[i], 1.5 + pop, 0, 7);
        ctx.fill();
      }
    },
  };
}
