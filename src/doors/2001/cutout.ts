import { loadImage } from '../../lib/image';
import photo from '../../assets/eras/2001/intro.jpg?url';

/** Where things are in intro.jpg, in its own pixels. */
export const PHOTO = {
  wide: 573,
  tall: 334,
  /** The rule he stands on. */
  ground: 313,
  /** The box he fills. */
  him: { x: 341, y: 0, w: 232, h: 313 },
  guns: [
    { x: 407, y: 48 },
    { x: 494, y: 148 },
  ],
  /** The flash hangs clear of the barrel: his face is right behind the high one. */
  flashes: [
    { x: 374, y: 38, r: 46 },
    { x: 480, y: 156, r: 44 },
  ],
  /** ".. for me." in the caption. */
  punchline: { x: 483, y: 317, w: 61, h: 16, base: 329 },
  /** Where each of its letters starts, last one first. */
  letters: [540, 531, 523, 518, 509, 501, 494, 485, 483],
  /** The grid paper: one crossing, and the size of a square. */
  grid: { x: 542.5, y: 313.5, step: 18.5 },
} as const;

const SCALE = 2;

/**
 * The photo, and him without the paper behind it. The paper is whatever pale grey
 * can be reached from the edge, so no second image has to be downloaded or drawn.
 */
export async function cutout() {
  const image = await loadImage(photo);

  const { x: left, y: top, w, h } = PHOTO.him;
  const him = document.createElement('canvas');
  him.width = w;
  him.height = h;
  const ink = him.getContext('2d', { willReadFrequently: true })!;
  ink.drawImage(image, -left, -top);
  const pixels = ink.getImageData(0, 0, w, h);
  const { data } = pixels;

  const paper = new Uint8Array(w * h);
  // The last letter of the title sticks into his box.
  for (let y = 250; y < h; y++) paper.fill(1, y * w, y * w + 40);
  const queue: number[] = [];
  const visit = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h || paper[y * w + x]) return;
    const i = (y * w + x) * 4;
    const low = Math.min(data[i], data[i + 1], data[i + 2]);
    const high = Math.max(data[i], data[i + 1], data[i + 2]);
    if (low < 138 || high - low > 46) return;
    paper[y * w + x] = 1;
    queue.push(x, y);
  };
  for (let x = 0; x < w; x++) visit(x, 0);
  for (let y = 0; y < h; y++) {
    visit(y < 250 ? 0 : 40, y);
    visit(w - 1, y);
  }
  while (queue.length) {
    const y = queue.pop()!;
    const x = queue.pop()!;
    visit(x + 1, y);
    visit(x - 1, y);
    visit(x, y + 1);
    visit(x, y - 1);
  }
  const isPaper = (x: number, y: number) =>
    x < 0 || y < 0 || x >= w ? 1 : y >= h ? 0 : paper[y * w + x];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let near = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) near += isPaper(x + dx, y + dy);
      data[(y * w + x) * 4 + 3] = isPaper(x, y) ? 0 : 255 * (1 - Math.min(1, near / 6));
    }
  ink.putImageData(pixels, 0, 0);

  // Cut out with scissors, leaving a white edge. It also keeps a black sweater off black space.
  const sticker = document.createElement('canvas');
  sticker.width = w * SCALE;
  sticker.height = h * SCALE;
  const paste = sticker.getContext('2d')!;
  paste.imageSmoothingQuality = 'high';
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const reach = 2.2 * SCALE;
    paste.drawImage(
      him,
      Math.cos(angle) * reach,
      Math.sin(angle) * reach,
      sticker.width,
      sticker.height
    );
  }
  paste.globalCompositeOperation = 'source-in';
  paste.fillStyle = '#fff';
  paste.fillRect(0, 0, sticker.width, sticker.height);
  paste.globalCompositeOperation = 'source-over';
  paste.drawImage(him, 0, 0, sticker.width, sticker.height);
  // The show keeps the last words of the caption for the end.
  const boast = document.createElement('canvas');
  boast.width = PHOTO.wide;
  boast.height = PHOTO.tall;
  const brush = boast.getContext('2d')!;
  brush.drawImage(image, 0, 0);
  brush.fillStyle = '#fff';
  const { punchline } = PHOTO;
  brush.fillRect(punchline.x, punchline.y, punchline.w, punchline.h);
  return { photo: image, boast, sticker };
}
