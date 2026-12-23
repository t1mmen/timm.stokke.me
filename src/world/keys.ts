type Row = [does: string, ...keys: string[]];

const HANDS: Row[] = [
  ['walk', 'W', 'A', 'S', 'D'],
  ['walk and turn', '←', '↑', '↓', '→'],
  ['look around', 'drag'],
  ['look with the mouse, or stop', 'click'],
  ['jump', 'space'],
  ['back to the page', 'esc'],
];
const THUMBS: Row[] = [
  ['walk', 'left thumb'],
  ['look around', 'right thumb'],
  ['jump', 'tap on the right'],
];
/** Long enough to read all of it, even for someone who walks off at once. */
const READ = 12e3;

const style = /* css */ `
.keys {
  position: absolute;
  z-index: 1;
  top: var(--keys-top, max(0.75rem, env(safe-area-inset-top)));
  left: max(0.75rem, env(safe-area-inset-left));
  color: #fff;
  font-size: 0.9375rem;
  line-height: 1.4;
}
.stage .keys summary {
  width: fit-content;
  min-height: 2.75rem;
  padding: 0.7rem 0.875rem;
  border-radius: 0.5rem;
  background: #000a;
  color: inherit;
  text-decoration: none;
  list-style: none;
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
}
.keys summary::-webkit-details-marker {
  display: none;
}
.stage .keys summary:hover {
  text-decoration: underline;
}
.stage .keys dl {
  display: grid;
  grid-template-columns: auto auto;
  gap: 0.5rem 0.875rem;
  align-items: center;
  width: max-content;
  max-width: calc(100vw - 1.5rem);
  margin: 0.375rem 0 0;
  padding: 0.875rem;
  border-radius: 0.5rem;
  background: #000c;
  pointer-events: none;
}
.keys dd {
  margin: 0;
}
.keys kbd {
  display: inline-block;
  min-width: 1.5em;
  margin-right: 0.2em;
  padding: 0 0.4em;
  border: 1px solid #fff8;
  border-radius: 0.25rem;
  font: inherit;
  text-align: center;
}
[data-era='1998'] .keys :is(summary, dl, kbd) {
  border-radius: 0;
}
`;

/**
 * What the keys and thumbs do. The card is open when you arrive. Once you have had time to
 * read it and have moved, it folds into its button, which stays. H does it too.
 */
export function showKeys(
  stage: HTMLElement,
  signal: AbortSignal,
  moved: Promise<void>,
  more: Row[] = []
) {
  const box = document.createElement('details');
  box.className = 'keys';
  box.open = true;
  const sheet = document.createElement('style');
  sheet.textContent = style;
  const button = document.createElement('summary');
  button.textContent = 'controls';
  const list = document.createElement('dl');
  const own = matchMedia('(pointer: coarse)').matches ? THUMBS : HANDS;
  for (const [does, ...keys] of [...more, ...own]) {
    const name = document.createElement('dt');
    for (const key of keys)
      name.append(Object.assign(document.createElement('kbd'), { textContent: key }));
    const what = document.createElement('dd');
    what.textContent = does;
    list.append(name, what);
  }
  box.append(button, list);
  stage.append(sheet, box);

  /** Someone who opens or shuts it means it. */
  let theirs = false;
  button.addEventListener('click', event => {
    theirs = true;
    // The arrows walk again right away. By keyboard the focus stays where it is.
    if (event.detail) stage.querySelector('canvas')?.focus({ preventScroll: true });
  });
  addEventListener(
    'keydown',
    event => {
      if (event.code !== 'KeyH' || event.metaKey || event.ctrlKey || event.altKey) return;
      theirs = true;
      box.open = !box.open;
    },
    { signal }
  );
  const read = new Promise(done => {
    const clock = setTimeout(done, READ);
    signal.addEventListener('abort', () => clearTimeout(clock));
  });
  void Promise.all([read, moved]).then(() => theirs || (box.open = false));
  return box;
}
