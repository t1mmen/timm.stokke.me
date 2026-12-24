/**
 * What the picture at the bottom of the page may see of the crew, without loading it:
 * the page in there is this one, so they have to be on it.
 */
export const peek: {
  /** Draws them where they are, in page coordinates. */
  draw?: (ctx: CanvasRenderingContext2D) => void;
  /** The colour they have painted the text, if they have. */
  ink?: string;
} = {};

/** What on the page they keep their hands off: what they write themselves, and what is no text. */
export const NOT_THEIRS = '.todo, .tally, button, figure, [hidden], details';
