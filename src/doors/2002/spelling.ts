/** Finding a letter for every key, the way a typesetter with a small case would. */

/**
 * There are only so many letters on a page, and no z at all. These look the
 * same turned over, or lying down: [the letter to use, how far to turn it].
 */
const TURNED: Record<string, [string, number][]> = {
  z: [['N', 90]],
  n: [['u', 180]],
  u: [['n', 180]],
  m: [['W', 180]],
  w: [['M', 180]],
  p: [['d', 180]],
  d: [['p', 180]],
  b: [['q', 180]],
  q: [['b', 180]],
  v: [['A', 180]],
  a: [['V', 180]],
  l: [
    ['I', 0],
    ['1', 0],
  ],
  i: [
    ['l', 0],
    ['1', 0],
    ['!', 180],
  ],
  o: [['0', 0]],
  s: [['5', 0]],
  '0': [
    ['O', 0],
    ['o', 0],
  ],
  '1': [
    ['I', 0],
    ['l', 0],
  ],
  '3': [['E', 180]],
  '5': [['S', 0]],
  '6': [['9', 180]],
  '7': [['L', 180]],
  '9': [['6', 180]],
  '!': [['i', 180]],
  x: [['+', 45]],
  '+': [['x', 45]],
};

export interface Found {
  id: number;
  /** In radians. */
  turn: number;
  /** What it really is, when it stands in for something else. */
  really?: string;
}

export function find(char: string, pick: (match: (char: string) => boolean) => number) {
  const wanted = char.toLowerCase();
  const id = pick(c => c.toLowerCase() === wanted);
  if (id) return { id, turn: 0 } satisfies Found;
  for (const [really, degrees] of TURNED[wanted] ?? []) {
    const id = pick(c => c === really);
    if (id) return { id, turn: (degrees * Math.PI) / 180, really } satisfies Found;
  }
}

/** Nothing left to spell it with. Whether there ever was one makes all the difference. */
export const lack = (char: string, everHad: boolean) =>
  `there is no ${char.toLowerCase()} ${everHad ? 'left ' : ''}on this page.`;

/** Said once each, the first time it happens. */
export function confess(char: string, { turn, really }: Found) {
  if (!really) return;
  const n = /^[aeiouxnmsf]/i.test(really) ? 'an' : 'a';
  if (char.toLowerCase() === 'z')
    return `there is no z on this page. that's ${n} ${really} lying down.`;
  const how = turn === Math.PI ? 'upside down' : turn ? 'on its side' : 'doing its best';
  return `out of ${char.toLowerCase()}. that's ${n} ${really} ${how}.`;
}

/**
 * Where each letter goes: right up against "me", pushed left as more arrive,
 * and up a row when the row is full. Works back from the end.
 */
export function arrange(
  text: string,
  { first, last, gap }: { first: number; last: number; gap: boolean },
  put: (index: number, column: number, row: number) => void
) {
  let row = 0;
  let column = gap ? last - 1 : last;
  let end = text.length;
  while (end > 0) {
    if (text[end - 1] === ' ') {
      put(--end, column, row);
      column--;
      continue;
    }
    const start = text.lastIndexOf(' ', end - 1) + 1;
    if (column - (end - start) + 1 < first && column < (row || !gap ? last : last - 1)) {
      row++;
      column = last;
    }
    while (end > start) {
      if (column < first) {
        row++;
        column = last;
      }
      put(--end, column--, row);
    }
  }
  return row + 1;
}
