/**
 * On the 2026 homepage my name is a row of windows onto the older sites, each
 * above its year on the line. My 1998 logo did the same with a skyline.
 *
 * Every window holds this very page, dressed for its era in an inert frame, so
 * there are no pictures to keep up to date.
 */
import { NOW, eras } from '../data/eras';
import { hush, label, say, stopTeasing, stops, translate, travel } from './time-machine';

const root = document.documentElement;
const name = document.querySelector<HTMLElement>('.intro .name');

const past = eras.filter(era => era.id !== NOW);

/**
 * What shows through each bit of lettering: the page's point `x`, `y` sits in
 * the middle of its window, level with the top of the T. In 2001 the picture
 * of me lands on the i, head in the dot.
 */
const LOOK: Record<string, [x: number, y: number, zoom: number]> = {
  '1998': [600, 114, 1],
  '2000': [94, 9, 1.2],
  '2001': [587, 48, 1.6],
  '2002': [833, -60, 1.15],
  '2003': [711, -41, 1],
  '2015': [102, 373, 0.75],
  '2018': [558, -28, 1],
  '2023': [580, 320, 0.8],
};

/** This page without anything that runs. Give it an era with `dress`. */
function copy() {
  const page = root.cloneNode(true) as HTMLElement;
  for (const el of page.querySelectorAll('script, noscript, aside, .windows, .letters, .threads'))
    el.remove();
  return page;
}
function dress(page: HTMLElement, era: string) {
  page.dataset.era = era;
  translate(page, era);
}
function show(page: HTMLElement) {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-same-origin');
  frame.tabIndex = -1;
  frame.srcdoc = `<!doctype html>${page.outerHTML}`;
  const loaded = new Promise<void>(done => frame.addEventListener('load', () => done()));
  return { frame, loaded };
}

function build(name: HTMLElement) {
  const box = document.createElement('span');
  box.className = 'windows';
  box.inert = true;
  box.setAttribute('aria-hidden', 'true');

  // The same letters in the same places, as a clip. Engines space SVG text
  // differently, so each letter is put where the heading has it.
  const { left, top } = name.getBoundingClientRect();
  const em = (px: number) => `${(px / parseFloat(getComputedStyle(name).fontSize)).toFixed(4)}em`;
  const probe = document.createElement('i');
  probe.style.display = 'inline-block';
  name.append(probe);
  const y = em(probe.getBoundingClientRect().bottom - top);
  probe.remove();
  const letters = name.firstChild as Text;
  const range = document.createRange();
  const x = [...letters.data].map((_, i) => {
    range.setStart(letters, i);
    range.setEnd(letters, i + 1);
    return em(range.getBoundingClientRect().left - left);
  });
  box.innerHTML = '<span class="row"></span><svg><use href="#letters" /></svg>';
  // Kept out of the heading, which would otherwise read "Timm Timm".
  const clip = document.createElement('div');
  clip.className = 'letters';
  clip.inert = true;
  clip.setAttribute('aria-hidden', 'true');
  clip.innerHTML = `<svg><clipPath id="name"><text id="letters" x="${x.join(' ')}" y="${y}">${letters.data}</text></clipPath></svg>`;
  document.body.append(clip);

  const row = box.querySelector<HTMLElement>('.row')!;
  const loading = past.map(({ id }, i) => {
    const page = copy();
    dress(page, id);
    // Dark, so its edge shows beside the white of 2018. The full page follows the visitor's setting.
    if (id === '2023') page.style.colorScheme = 'dark';
    for (const link of page.querySelectorAll<HTMLLinkElement>('[data-skin]'))
      if (link.dataset.skin === id) link.media = 'all';
      else link.remove();
    // Only this one shows its photos through the letters.
    if (id !== '2023') for (const img of page.querySelectorAll('.photos img')) img.remove();
    const { frame, loaded } = show(page);
    const pane = document.createElement('span');
    const [x, y, zoom] = LOOK[id];
    pane.style.cssText = `--i:${i};--x:${x};--y:${y};--zoom:${zoom}`;
    pane.append(frame);
    row.append(pane);
    return loaded;
  });
  name.append(box);

  // Light them together, in order, rather than as each happens to arrive.
  Promise.all(loading).then(() => box.toggleAttribute('data-lit', true));

  peeking(name, box);
}

/** Point at a window and the whole page steps out of the lettering. One frame changes clothes. */
function peeking(name: HTMLElement, box: HTMLElement) {
  const WIDTH = 0.44;
  const room = stops[1].at - stops[0].at;
  const page = copy();
  for (const link of page.querySelectorAll<HTMLLinkElement>('[data-skin]')) link.media = 'all';
  const peek = document.createElement('span');
  peek.className = 'peek';
  let inside: HTMLElement | undefined;
  let shown = -1;

  const ready = () => {
    if (peek.isConnected) return;
    const { frame, loaded } = show(page);
    peek.append(frame);
    box.append(peek);
    loaded.then(() => {
      inside = frame.contentDocument!.documentElement;
      if (shown >= 0) open(shown);
    });
  };
  const open = (index: number) => {
    shown = index;
    if (!past[index] || !inside) return void peek.removeAttribute('data-open');
    const { at } = stops[index];
    const left = Math.min(1 - WIDTH, Math.max(0, at - WIDTH / 2));
    dress(inside, past[index].id);
    peek.style.cssText = `--left:${left};--l:${(at - room / 2 - left) / WIDTH};--r:${1 - (at + room / 2 - left) / WIDTH}`;
    peek.toggleAttribute('data-open', true);
  };

  /** Judged by the line, not by the moving windows, so an opening one never slips away. */
  const under = (event: MouseEvent) => {
    const { left, width } = name.getBoundingClientRect();
    return Math.round(((event.clientX - left) / width - stops[0].at) / room);
  };
  name.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || root.dataset.era !== NOW) return;
    stopTeasing();
    ready();
    const index = under(event);
    if (index === shown) return;
    open(index);
    if (past[index]) say(label(index), stops[index].at);
    else hush(0);
  });
  name.addEventListener('pointerleave', () => {
    if (shown < 0) return;
    open(-1);
    hush(0);
  });
  // Listens to the whole page: a press that closes the demo starts on what was under it.
  addEventListener('click', event => {
    const { left, right, top, bottom } = name.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    if (root.dataset.era !== NOW || x < left || x > right || y < top || y > bottom) return;
    if ((event.target as Element).closest('a, aside')) return;
    travel(under(event), { asNewStep: true });
  });

  addEventListener('keydown', event => {
    if (event.key !== 'Escape' || shown < 0) return;
    open(-1);
    hush(0);
  });

  // Reaching for a year on the line shows its page too.
  document.querySelectorAll<HTMLElement>('[data-stop]').forEach((link, i) => {
    const reach = () => {
      ready();
      open(i);
    };
    link.addEventListener('pointerenter', event => event.pointerType !== 'touch' && reach());
    link.addEventListener('pointerleave', () => open(-1));
    link.addEventListener('focus', () => link.matches(':focus-visible') && reach());
    link.addEventListener('blur', () => open(-1));
  });
}

if (name) {
  // Eight more pages are a treat, not something to spend a small data plan on.
  const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  let built = false;
  const start = () => {
    if (built || root.dataset.era !== NOW || saving) return;
    built = true;
    document.fonts.ready.then(() => build(name));
  };
  if (document.readyState === 'complete') start();
  else addEventListener('load', start);
  root.addEventListener('erachange', start);
}
