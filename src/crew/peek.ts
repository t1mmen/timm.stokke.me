/**
 * What the picture at the bottom of the page may see of the crew, without loading it:
 * the page in there is this one, so they have to be on it.
 */
export const peek: {
  /** Draws them where they are, in page coordinates. */
  draw?: (ctx: CanvasRenderingContext2D) => void;
} = {};

/** What on the page they keep their hands off: what they write themselves, and what is no text. */
export const NOT_THEIRS = '.tally, .spoken, button, figure, [hidden], details';
