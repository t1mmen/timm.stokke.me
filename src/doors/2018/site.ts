/**
 * The page getting done: boxes, words, colour, pictures. Each part is painted
 * whole at every stage, and the next stage is let in through a growing hole.
 */
import portraitUrl from '../../assets/eras/2015/timm.jpg?url';
import { block, button, wash, write } from './art';

export interface Part {
  x: number;
  y: number;
  w: number;
  h: number;
  /** 0 nothing, 1 a box, 2 words, 3 colour, 4 pictures. Fractions are on the way. */
  done: number;
  shown: number;
  paint(stage: number): void;
}

const INK = '#1f1d3d';
const GREY = '#77758f';
const WIRE = '#b9b9c6';

async function picture(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** Fill a box with a picture, holding on to the part of it that matters. */
function cover(
  c: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  focus = 0.3,
  across = 0.5
) {
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
  const [sw, sh] = [w / scale, h / scale];
  c.drawImage(
    image,
    (image.naturalWidth - sw) * across,
    (image.naturalHeight - sh) * focus,
    sw,
    sh,
    x,
    y,
    w,
    h
  );
}

/** The part of the page a `1` would be stuck to. */
export interface Face {
  x: number;
  y: number;
  r: number;
}

export function createSite(canvas: HTMLCanvasElement, wide: number, tall: number, ratio: number) {
  const c = canvas.getContext('2d')!;
  canvas.width = Math.round(wide * ratio);
  canvas.height = Math.round(tall * ratio);
  const small = wide < 700;
  const pictures: Record<string, HTMLImageElement | undefined> = {};
  const fetchPicture = (name: string, url?: string) =>
    url &&
    picture(url).then(
      image => {
        pictures[name] = image;
        // It may have arrived after its turn.
        for (const part of parts) if (part.done === 4) part.shown = -1;
      },
      () => {}
    );
  /** The page's own photos, in a size that is probably already here. */
  const onPage = (name: string) => {
    const image = document.querySelector<HTMLImageElement>(`.photos img[src*="${name}"]`);
    const sizes = image?.srcset.split(', ').map(size => size.split(' ')[0]);
    return image?.currentSrc || sizes?.[1] || image?.src;
  };
  fetchPicture('timm', portraitUrl);
  fetchPicture('fruit', onPage('talk-on-the-fruit'));
  fetchPicture('indy', onPage('d-o-double-g.'));
  fetchPicture('horses', onPage('ride-horses'));

  const wire = (x: number, y: number, w: number, h: number, crossed = false) => {
    c.strokeStyle = WIRE;
    c.lineWidth = 1.5;
    c.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
    if (!crossed) return;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + w, y + h);
    c.moveTo(x + w, y);
    c.lineTo(x, y + h);
    c.stroke();
  };
  const bars = (x: number, y: number, ...widths: number[]) =>
    widths.forEach((w, i) => block(c, x, y + i * 22, w, 10, 2, '#e4e4ea'));

  const nav: Part = {
    x: 0,
    y: 0,
    w: wide,
    h: small ? 60 : 68,
    done: 0,
    shown: 0,
    paint(stage) {
      const mid = this.h / 2;
      const pad = small ? 20 : 40;
      if (stage < 2) {
        wire(0, 0, this.w, this.h);
        wire(pad, mid - 14, 120, 28, true);
        if (!small) (bars(300, mid - 5, 60), bars(384, mid - 5, 60), bars(468, mid - 5, 60));
        return;
      }
      write(c, 'timm.stokke.me', pad, mid - 9, { size: 20, bold: true });
      if (small) return;
      ['home', 'blog', 'more', 'even more'].forEach((word, i) =>
        write(c, word, 300 + i * 84, mid - 7, { size: 16, colour: GREY })
      );
    },
  };

  const heroHeight = Math.round((tall - nav.h) * (small ? 0.5 : 0.54));
  const face = small ? 104 : Math.min(230, heroHeight - 70);
  const [fx, fy] = small
    ? [wide - 20 - face / 2, 32 + face / 2]
    : [wide - Math.max(40, (wide - 1200) / 2) - face / 2 - 90, heroHeight / 2];
  const hero: Part = {
    x: 0,
    y: nav.h,
    w: wide,
    h: heroHeight,
    done: 0,
    shown: 0,
    paint(stage) {
      const pad = small ? 20 : Math.max(40, (wide - 1200) / 2);
      const room = small ? wide - 40 : wide - pad * 2 - face - 180;
      const ink = stage < 3 ? INK : '#fff';
      if (stage < 2) {
        wire(0, 0, this.w, this.h);
        bars(pad, small ? 60 : 90, room * 0.6);
        bars(pad, small ? 170 : 160, room * 0.8, room * 0.7);
        wire(pad, this.h - 84, 130, 44);
        c.beginPath();
        c.arc(fx, fy, face / 2, 0, 7);
        c.stroke();
        return;
      }
      if (stage > 2) {
        c.fillStyle = wash(c, this.w, this.h, '#4a3aff', '#a63df0', '#ff5a7a');
        c.fillRect(0, 0, this.w, this.h);
        c.fillStyle = '#ffffff14';
        for (const [x, y, r] of [
          [0.62, 0.1, 0.5],
          [0.95, 0.95, 0.7],
          [0.1, 1.1, 0.4],
        ]) {
          c.beginPath();
          c.arc(this.w * x, this.h * y, this.h * r, 0, 7);
          c.fill();
        }
      }
      const size = small ? 38 : Math.min(72, wide / 17);
      const top = small ? 40 : this.h / 2 - size * 1.45;
      write(c, "Hi, I'm Timm", pad, top, {
        size,
        bold: true,
        colour: ink,
        max: small ? 190 : 1e4,
        lead: size * 1.1,
      });
      write(
        c,
        "I've been passionately building apps, services and websites since 1997.",
        pad,
        top + (small ? 104 : size * 1.35),
        {
          size: small ? 17 : 21,
          colour: ink,
          max: Math.min(room, 560),
          lead: small ? 24 : 30,
        }
      );
      const y = small ? this.h - 62 : top + size * 1.35 + 82;
      if (stage > 2) {
        button(c, 'Get started', pad, y, 130, '#fff', '#4a3aff');
        button(c, 'Learn more', pad + 142, y, 130, '#ffffff33');
      } else {
        wire(pad, y, 130, 40);
        wire(pad + 142, y, 130, 40);
        write(c, 'Get started', pad + 65, y + 14, { bold: true, align: 'center' });
        write(c, 'Learn more', pad + 207, y + 14, { bold: true, align: 'center' });
      }
      c.save();
      c.beginPath();
      c.arc(fx, fy, face / 2, 0, 7);
      if (stage > 3 && pictures.timm) {
        c.clip();
        cover(c, pictures.timm, fx - face / 2, fy - face / 2, face, face, 0.5);
        c.restore();
        c.beginPath();
        c.arc(fx, fy, face / 2 + 3, 0, 7);
        c.lineWidth = 6;
        c.strokeStyle = '#fff';
        c.stroke();
      } else {
        c.fillStyle = stage > 2 ? '#ffffff33' : '#f0f0f5';
        c.fill();
        c.restore();
      }
    },
  };

  const things: [string, string, string, string, number][] = [
    ['Leadership', "Just don't call me a manager.", 'horses', '#12b89a', 0.4],
    ['UX & Design', 'Designing exceptional user experiences is my jam.', 'fruit', '#ff5470', 0.22],
    [
      'Frontend',
      'Bringing ideas to life is where I spend most of my time.',
      'indy',
      '#2f9bff',
      0.5,
    ],
  ];
  const below = nav.h + hero.h;
  const cards = things.map(([name, words, photo, colour, focus], i): Part => {
    // The first one keeps clear of the list.
    const clear = small ? 0 : 260;
    const indent = i ? 0 : clear;
    const each = (wide - clear) / 3;
    const w = small ? wide : each + indent;
    const h = small ? (tall - below) / 3 : tall - below;
    return {
      x: small || !i ? 0 : clear + i * each,
      y: small ? below + i * h : below,
      w,
      h,
      done: 0,
      shown: 0,
      paint(stage) {
        const pad = small ? 12 : 24;
        const left = pad + indent;
        const pw = small ? 96 : w - left - pad;
        const ph = small ? h - pad * 2 : h - 124;
        const tx = small ? pad * 2 + pw : left;
        const ty = small ? pad + 8 : ph + pad + 16;
        const image = pictures[photo];
        if (stage < 2) {
          wire(0, 0, w, h);
          wire(left, pad, pw, ph, true);
          bars(tx, ty + 4, 110, w - tx - pad - 20);
          return;
        }
        if (stage > 2) {
          c.fillStyle = '#f4f3fb';
          c.fillRect(0, 0, w, h);
          block(c, left, pad, pw, ph, 8, colour);
        } else wire(left, pad, pw, ph, true);
        if (stage > 3 && image) {
          c.save();
          c.beginPath();
          c.roundRect(left, pad, pw, ph, 8);
          c.clip();
          cover(c, image, left, pad, pw, ph, focus, photo === 'horses' ? 0.95 : 0.5);
          c.restore();
        }
        write(c, name, tx, ty, { size: small ? 18 : 21, bold: true });
        write(c, words, tx, ty + (small ? 28 : 32), {
          size: small ? 14 : 16,
          colour: GREY,
          max: w - tx - pad,
          lead: small ? 19 : 22,
        });
      },
    };
  });
  const parts = [nav, hero, ...cards];

  /** Bring the canvas up to date with whatever has changed. */
  function draw() {
    for (const part of parts) {
      if (part.done === part.shown) continue;
      const from = Math.floor(part.done);
      const into = part.done - from;
      const { x, y, w, h } = part;
      c.setTransform(ratio, 0, 0, ratio, x * ratio, y * ratio);
      c.save();
      c.beginPath();
      // The first box is dragged out from its corner, so until then there is only that much of it.
      if (part.done < 1) c.rect(0, 0, w * into, h * into);
      else c.rect(0, 0, w, h);
      c.clip();
      c.fillStyle = '#fff';
      c.fillRect(0, 0, w, h);
      if (from) part.paint(from);
      if (part.done < 1) {
        c.strokeStyle = '#5a49f8';
        c.lineWidth = 3;
        c.strokeRect(1.5, 1.5, w * into - 3, h * into - 3);
      } else if (into) {
        c.beginPath();
        // Words arrive from the left. Colour and pictures spread from where they were dropped.
        if (from === 1) c.rect(0, 0, w * into, h);
        else c.arc(w / 2, h / 2, Math.hypot(w, h) * 0.5 * into, 0, 7);
        c.clip();
        c.fillStyle = '#fff';
        c.fillRect(0, 0, w, h);
        part.paint(from + 1);
      }
      c.restore();
      part.shown = part.done;
    }
  }
  const clear = () => {
    for (const part of parts) part.done = part.shown = 0;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
  };
  const portrait: Face = { x: fx, y: nav.h + fy, r: face / 2 };
  return { parts, portrait, draw, clear };
}
