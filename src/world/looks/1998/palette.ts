/**
 * 256 colours for everything, like the cards of the day could show. The world picks the
 * nearest one from a table of 32 × 32 × 32.
 */
const ramps = [
  '#ffffff', '#c9a578', '#a3835c', '#d08c2c', '#a7a04a', '#6f8c2c', '#9ec25a', '#8fb7d6',
  '#4f86ad', '#5f9c96', '#b4502c', '#ffd98a', '#8c6c94', '#d8c7a4', '#7d7466', '#b98a3e',
]; // prettier-ignore

export function palette() {
  const colours = ramps.flatMap(hex => {
    const full = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    // Darker shades also get colder, as painted palettes did.
    return Array.from({ length: 16 }, (_, i) => {
      const part = (i + 0.35) / 15.35;
      return full.map((c, k) => Math.min(255, c * part + (k === 2 ? 10 : 3) * (1 - part)));
    });
  });
  return Array.from({ length: 32 }, (_, b) => {
    const page = new ImageData(32, 32);
    for (let i = 0; i < 1024; i++) {
      const [r, g] = [(i % 32) * 8.23, (i >> 5) * 8.23];
      let [best, least] = [colours[0], Infinity];
      for (const colour of colours) {
        const [dr, dg, db] = [colour[0] - r, colour[1] - g, colour[2] - b * 8.23];
        const far = dr * dr * 3 + dg * dg * 5 + db * db * 2;
        if (far < least) [best, least] = [colour, far];
      }
      page.data.set([best[0], best[1], best[2], 255], i * 4);
    }
    return page;
  });
}
