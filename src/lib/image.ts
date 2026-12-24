/** A picture that is ready to be drawn. */
export async function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** The address in a stylesheet's `url("…")`. */
export const urlIn = (css: string) => css.slice(4, -1).replaceAll('"', '');
