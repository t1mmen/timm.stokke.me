/**
 * The page, taken apart. Nothing is copied: these are the elements that were
 * there all along, with their places written down so they can go back.
 */
export type Kind = 'sheet' | 'face' | 'head' | 'letter' | 'text' | 'card' | 'icon' | 'part';

export interface Piece {
  kind: Kind;
  el: HTMLElement;
  /** Its section, counted from the top. */
  row: number;
  /** Its number among the same kind in that section, and how many there are. */
  i: number;
  n: number;
  /** Middle and size on the flat page. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** The section's class, which is what it is about. */
  about: string;
  /** Somewhere else to write the pose, for things that are not elements of their own. */
  prop?: string;
  /** Anything between 0 and 1, the same every time. */
  luck: number;
  /** How far it has made way for the camera. */
  aside: number;
  /** Left or right, when going sideways. */
  way: number;
}

/** Repeatable, so a letter always flies off the same way. */
export const luck = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

const decor = (tag: string, name: string) => {
  const el = document.createElement(tag);
  el.className = name;
  el.setAttribute('aria-hidden', 'true');
  return el;
};

/** Every letter becomes its own element, in exactly the place the line had it. */
function spell(head: HTMLElement, undo: (() => void)[]) {
  const letters: HTMLElement[] = [];
  const before = [...head.childNodes];
  const words = head.textContent!.replace(/👋/u, '').replace(/\s+/g, ' ').trim();
  const walk = document.createTreeWalker(head, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walk.nextNode()) {
    const text = walk.currentNode as Text;
    if (!text.parentElement!.closest('.emoji')) texts.push(text);
  }
  const range = document.createRange();
  const spots: number[] = [];
  for (const text of texts)
    for (let i = 0; i < text.data.length; i++) {
      if (!text.data[i].trim()) continue;
      range.setStart(text, i);
      range.setEnd(text, i + 1);
      spots.push(range.getBoundingClientRect().left);
    }
  const line = decor('span', 'spelled');
  for (const word of words.split(' ')) {
    const box = document.createElement('span');
    for (const letter of word) {
      const el = document.createElement('i');
      el.textContent = letter;
      box.append(el);
      letters.push(el);
    }
    line.append(box, ' ');
  }
  const spoken = document.createElement('span');
  spoken.className = 'spoken';
  spoken.textContent = words;
  head.replaceChildren(spoken, line);
  // Kerning is lost between separate letters, so put each back where it was.
  const now = letters.map(el => el.getBoundingClientRect().left);
  if (spots.length === letters.length)
    letters.forEach((el, i) => (el.style.left = `${(spots[i] - now[i]).toFixed(2)}px`));
  undo.push(() => head.replaceChildren(...before));
  return letters;
}

export function takeApart(main: HTMLElement) {
  const pieces: Piece[] = [];
  const undo: (() => void)[] = [];
  const sections = [...main.children]
    .filter(el => el.checkVisibility())
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top) as HTMLElement[];
  const paints = sections.map(section => getComputedStyle(section).backgroundColor);
  // From here on the room's stylesheet counts, and takes those colors away.
  document.documentElement.toggleAttribute('data-apart', true);
  const { left, top } = main.getBoundingClientRect();

  const add = (kind: Kind, row: number, about: string, els: HTMLElement[], more = {}) =>
    els.forEach((el, i) => {
      const box = el.getBoundingClientRect();
      pieces.push({
        kind,
        el,
        row,
        about,
        i,
        n: els.length,
        x: box.left - left + box.width / 2,
        y: box.top - top + box.height / 2,
        w: box.width,
        h: box.height,
        luck: luck(pieces.length),
        aside: 0,
        way: 1,
        ...more,
      });
    });

  sections.forEach((section, row) => {
    const about = section.className.split(' ')[0];
    const all = (selector: string) => [...section.querySelectorAll<HTMLElement>(selector)];

    const heads = all(':scope > :is(h1, h2)');
    const letters = heads.flatMap(head => spell(head, undo));
    add('head', row, about, heads);
    add('letter', row, about, letters);
    add('text', row, about, all(':scope > :is(p, details)'));
    add('card', row, about, all(':scope > ul > li'));
    add('part', row, about, all('li > :is(h3, p), figure > *, .contact li > a'));
    add('icon', row, about, all('.skills h3'), { prop: '--icon-pose' });

    if (about === 'intro') {
      // The portrait is painted by the stylesheet, so its place comes from there too.
      const style = getComputedStyle(section, '::before');
      const size = parseFloat(style.width);
      const box = section.getBoundingClientRect();
      const inner = getComputedStyle(section);
      add('face', row, about, [section], {
        prop: '--face-pose',
        x: parseFloat(inner.paddingLeft) + size / 2,
        y: box.top - top + parseFloat(inner.paddingTop) + size / 2,
        w: size,
        h: size,
      });
    }

    const sheet = decor('i', 'sheet');
    sheet.style.backgroundColor = paints[row];
    section.prepend(sheet);
    undo.push(() => sheet.remove());
    add('sheet', row, about, [sheet], {
      x: section.offsetWidth / 2,
      y: section.getBoundingClientRect().top - top + section.offsetHeight / 2,
      w: section.offsetWidth,
      h: section.offsetHeight,
    });
  });

  const styles = new Map(pieces.map(({ el }) => [el, el.getAttribute('style')]));

  // Away from the page a line of text wants to be a card, so give it something to be one with.
  // Its place in the page is held meanwhile.
  for (const { kind, el, h } of pieces) {
    if (kind !== 'text' || el.tagName !== 'P') continue;
    const slip = document.createElement('span');
    slip.className = 'slip';
    slip.append(...el.childNodes);
    el.append(slip);
    el.style.height = `${h}px`;
    undo.push(() => slip.replaceWith(...slip.childNodes));
  }

  // Whatever a card does in the air, its row stays as tall as it was.
  for (const { kind, el, h } of pieces) if (kind === 'card') el.style.minHeight = `${h}px`;

  // What an inspector would say about each of them.
  for (const { kind, el, w, h, about } of [...pieces]) {
    if (kind !== 'card' && kind !== 'head' && kind !== 'text') continue;
    const tag = decor('i', 'tag');
    const owner = kind === 'card' ? `.${about} li` : el.tagName.toLowerCase();
    tag.textContent = `${owner} ${Math.round(w)} × ${Math.round(h)}`;
    el.append(tag);
    undo.push(() => tag.remove());
  }

  return {
    pieces,
    putBack() {
      for (const [el, style] of styles)
        if (style === null) {
          // Chrome leaves an empty one behind unless it has been looked at first.
          if (el.hasAttribute('style')) el.removeAttribute('style');
        } else el.setAttribute('style', style);
      for (const step of undo.reverse()) step();
    },
  };
}
