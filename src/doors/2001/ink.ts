import { PHOTO } from './cutout';

/** The flat layer on top: hairlines, small type, bangs and flares. Sizes are in CSS pixels. */
export type Ink = ReturnType<typeof inkwell>;

export function inkwell(canvas: HTMLCanvasElement, family: string) {
  const ctx = canvas.getContext('2d')!;
  const size = { w: 0, h: 0 };

  const soft = (stops: [number, string][]) => {
    const spot = document.createElement('canvas');
    spot.width = spot.height = 256;
    const brush = spot.getContext('2d')!;
    const fade = brush.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [at, color] of stops) fade.addColorStop(at, color);
    brush.fillStyle = fade;
    brush.fillRect(0, 0, 256, 256);
    return spot;
  };
  const glow = soft([
    [0, '#fff'],
    [0.08, '#fffc'],
    [0.25, '#fff4'],
    [0.6, '#fff1'],
    [1, '#fff0'],
  ]);
  const halo = soft([
    [0.7, '#f000'],
    [0.86, '#f003'],
    [0.93, '#fa03'],
    [0.97, '#08f2'],
    [1, '#08f0'],
  ]);

  const fonts = new Map<number, string>();
  function text(
    words: string,
    x: number,
    y: number,
    px: number,
    color: string,
    align: CanvasTextAlign = 'left'
  ) {
    if (!fonts.has(px)) fonts.set(px, `${px}px ${family}`);
    ctx.font = fonts.get(px)!;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(words, Math.round(x), Math.round(y));
  }
  function measure(words: string, px: number) {
    text('', 0, 0, px, '#000');
    return ctx.measureText(words).width;
  }
  /** Type on a strip of white, so it can be read over anything. */
  function chip(
    words: string,
    x: number,
    y: number,
    px: number,
    align: 'center' | 'right' = 'center'
  ) {
    const wide = measure(words, px) + px;
    ctx.fillStyle = '#fff';
    const middle = align === 'right' ? x - wide / 2 : x;
    const left = Math.round(middle - wide / 2);
    ctx.fillRect(left, Math.round(y - px * 0.95), Math.round(wide), px * 1.4);
    text(words, middle, y, px, '#000', 'center');
  }
  /** Hollow capitals, taller than they are wide, like the name in the photo. */
  function outlined(words: string, x: number, y: number, px: number) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(1, 1.7);
    text('', 0, 0, px, '#000');
    for (let i = 0; i < 9; i++) {
      const [dx, dy] = [(i % 3) - 1, Math.floor(i / 3) - 1];
      ctx.fillText(words, dx * 2, dy * 1.2);
    }
    text(words, 0, 0, px, '#fff');
    ctx.restore();
  }
  function line(x: number, y: number, x2: number, y2: number, color: string, width = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.round(Math.min(x, x2)),
      Math.round(Math.min(y, y2)),
      Math.max(width, Math.round(Math.abs(x2 - x))),
      Math.max(width, Math.round(Math.abs(y2 - y)))
    );
  }
  function star(x: number, y: number, r: number, points: number, spin: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const angle = spin + (i / points) * Math.PI;
      const reach = i % 2 ? r * 0.36 : r * (i % 4 ? 0.72 : 1);
      ctx.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    }
    ctx.fill();
  }

  return {
    ctx,
    size,
    text,
    measure,
    chip,
    outlined,
    line,
    fit(w: number, h: number, density: number) {
      size.w = w;
      size.h = h;
      canvas.width = Math.round(w * density);
      canvas.height = Math.round(h * density);
      ctx.setTransform(density, 0, 0, density, 0, 0);
    },
    clear() {
      ctx.clearRect(-50, -50, size.w + 100, size.h + 100);
    },
    /** Four corners round something, and hairlines that run off the screen. */
    sight(x: number, y: number, w: number, h: number, hair: string, mark: string) {
      const midX = x + w / 2;
      const midY = y + h / 2;
      line(0, midY, x, midY, hair);
      line(x + w, midY, size.w, midY, hair);
      line(midX, 0, midX, y, hair);
      line(midX, y + h, midX, size.h, hair);
      const arm = Math.min(14, w / 3, h / 3);
      for (let i = 0; i < 4; i++) {
        const cx = i % 2 ? x + w : x;
        const cy = i > 1 ? y + h : y;
        line(cx, cy, cx + (i % 2 ? -arm : arm), cy, mark, 2);
        line(cx, cy, cx, cy + (i > 1 ? -arm : arm), mark, 2);
      }
    },
    /** `age` runs from 0 to 1. */
    bang(x: number, y: number, r: number, age: number, spin: number) {
      if (age < 0 || age >= 1) return;
      const now = r * (1 - age * age);
      star(x, y, now, 9, spin, '#000');
      star(x, y, now * 0.93, 9, spin, '#f00');
      star(x, y, now * 0.62, 9, spin + 0.1, '#fff');
    },
    /** What a pistol leaves in grid paper. */
    hole(x: number, y: number, spin: number) {
      star(x, y, 21, 7, spin * 3, '#000');
      star(x, y, 19, 7, spin * 3, '#fff');
      star(x, y, 13, 5, spin, '#000');
    },
    /** Every 2001 homepage had one, and none had a lens. */
    flare(x: number, y: number, power: number) {
      if (power <= 0.01) return;
      const r = Math.max(size.w, size.h) * 0.3 * (0.6 + 0.4 * power);
      ctx.save();
      ctx.globalAlpha = Math.min(1, power);
      ctx.drawImage(glow, x - r, y - r, r * 2, r * 2);
      ctx.drawImage(glow, x - r * 4, y - r * 0.05, r * 8, r * 0.1);
      ctx.drawImage(glow, x - r * 0.02, y - r * 1.3, r * 0.04, r * 2.6);
      ctx.globalAlpha *= 0.6;
      ctx.drawImage(halo, x - r, y - r, r * 2, r * 2);
      const dx = size.w / 2 - x;
      const dy = size.h / 2 - y;
      for (let i = 0; i < 6; i++) {
        const far = [0.45, 0.8, 1.25, 1.5, 1.9, 2.3][i];
        const wide = r * [0.06, 0.12, 0.05, 0.2, 0.09, 0.3][i];
        ctx.globalAlpha = Math.min(1, power) * [0.35, 0.16, 0.4, 0.12, 0.25, 0.1][i];
        ctx.fillStyle = ['#fff', '#f44', '#fff', '#69f', '#fa4', '#f44'][i];
        ctx.beginPath();
        for (let k = 0; k < 6; k++)
          ctx.lineTo(
            x + dx * far + Math.cos((k * Math.PI) / 3) * wide,
            y + dy * far + Math.sin((k * Math.PI) / 3) * wide
          );
        ctx.fill();
      }
      ctx.restore();
    },
    /** Him, cut out, with his feet on `y`. `lean` tips him back when a pistol kicks. */
    him(sticker: CanvasImageSource, x: number, y: number, tall: number, lean: number, stretch = 1) {
      const wide = (tall * PHOTO.him.w) / PHOTO.him.h;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 1 / stretch);
      ctx.rotate(lean);
      ctx.drawImage(sticker, -wide / 2, -tall, wide, tall);
      ctx.restore();
    },
  };
}
