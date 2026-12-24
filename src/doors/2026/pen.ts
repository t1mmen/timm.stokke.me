/** Pixel art, drawn by hand in code: everything lands on whole pixels, so it stays crisp however large. */

/** Three across, five down. One digit per row, its bits from left to right. */
const LETTERS: Record<string, string> = Object.fromEntries(
  'A25755 B65656 C34443 D65556 E74647 F74644 G34553 H55755 I72227 J11152 K55655 L44447 M57755 N65555 O25552 P65644 Q25563 R65655 S34216 T72222 U55557 V55552 W55775 X55255 Y55222 Z71247 075557 \'22000 "55000 .00002 !22202'
    .split(' ')
    .map(glyph => [glyph[0], glyph.slice(1)])
);

export class Pen {
  readonly canvas = document.createElement('canvas');
  readonly ctx = this.canvas.getContext('2d')!;

  /** Zero is in the middle, so whatever is drawn stays put when there is more room around it. */
  constructor(
    readonly wide: number,
    readonly tall: number
  ) {
    this.canvas.width = wide;
    this.canvas.height = tall;
    this.ctx.translate(wide >> 1, tall >> 1);
  }

  clear() {
    this.ctx.clearRect(-this.wide, -this.tall, this.wide * 2, this.tall * 2);
  }

  box(color: string, x: number, y: number, w: number, h: number) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  /** `from` and `to` leave out its top or its bottom: 0 is the middle. */
  oval(color: string, x: number, y: number, rx: number, ry: number, from = -1, to = 1) {
    this.ctx.fillStyle = color;
    for (let row = Math.ceil(ry * from - 0.5); row <= ry * to - 0.5; row++) {
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - ((row + 0.5) / ry) ** 2)));
      this.ctx.fillRect(Math.round(x) - half, Math.round(y) + row, half * 2, 1);
    }
  }

  /** From one width to another, going down. */
  slope(color: string, y: number, l0: number, r0: number, tall: number, l1: number, r1: number) {
    for (let row = 0; row < tall; row++) {
      const t = tall > 1 ? row / (tall - 1) : 0;
      const left = Math.round(l0 + (l1 - l0) * t);
      this.box(color, left, y + row, Math.round(r0 + (r1 - r0) * t) - left, 1);
    }
  }

  limb(color: string, x0: number, y0: number, x1: number, y1: number, r: number) {
    const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1));
    for (let i = 0; i <= steps; i++)
      this.oval(color, x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, r, r);
  }

  write(color: string, text: string, x: number, y: number) {
    for (const letter of text) {
      const rows = LETTERS[letter];
      // Points and quotes are thin.
      const slim = "'.!".includes(letter);
      if (rows)
        for (let i = 0; i < 15; i++)
          if (+rows[Math.floor(i / 3)] & (4 >> (i % 3)))
            this.box(color, x + (i % 3) - (slim ? 1 : 0), y + Math.floor(i / 3), 1, 1);
      x += slim ? 2 : 4;
    }
  }

  /** Light, in rings, the way few colours do it. */
  glow(color: string, x: number, y: number, rx: number, ry: number, strength: number, rings = 7) {
    this.ctx.globalCompositeOperation = 'screen';
    this.ctx.globalAlpha = strength / rings;
    for (let i = 1; i <= rings; i++) this.oval(color, x, y, (rx * i) / rings, (ry * i) / rings);
    this.ctx.globalAlpha = 1;
    this.ctx.globalCompositeOperation = 'source-over';
  }

  /** Colour over what is already there, and only there. */
  tint(color: string, how: GlobalCompositeOperation = 'source-atop') {
    this.ctx.globalCompositeOperation = how;
    this.box(color, -this.wide, -this.tall, this.wide * 2, this.tall * 2);
    this.ctx.globalCompositeOperation = 'source-over';
  }

  /** Someone with the light behind them: dark, with a bright edge. */
  lit(who: Pen, edge: string, shade: string) {
    const [x, y] = [-(who.wide >> 1), -(who.tall >> 1)];
    const rim = new Pen(who.wide, who.tall);
    rim.ctx.drawImage(who.canvas, x, y);
    rim.tint(edge, 'source-in');
    // It doesn't reach the floor.
    const fade = rim.ctx.createLinearGradient(0, y + who.tall * 0.4, 0, y + who.tall * 0.62);
    fade.addColorStop(0, '#0000');
    fade.addColorStop(1, '#000');
    rim.ctx.globalCompositeOperation = 'destination-out';
    rim.ctx.fillStyle = fade;
    rim.ctx.fillRect(x, y, who.wide, who.tall);
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
    ])
      this.ctx.drawImage(rim.canvas, x + dx, y + dy);
    who.tint(shade);
    this.ctx.drawImage(who.canvas, x, y);
  }
}
