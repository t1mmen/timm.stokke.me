import type { Room } from '..';

/** The words on the glass. Plain bold Verdana with a hard shadow, as on the page outside. */
const style = /* css */ `
.stage canvas {
  display: block;
  width: 100%;
  height: 100%;
  outline: none;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.stick {
  position: fixed;
  top: -56px;
  left: -56px;
  width: 112px;
  height: 112px;
  border: 2px solid #fff8;
  border-radius: 50%;
  pointer-events: none;
}
.stick::after {
  content: '';
  position: absolute;
  inset: 34px;
  border-radius: 50%;
  background: #fffb;
  translate: calc(var(--side) * 48px) calc(var(--ahead) * -48px);
}
.glass {
  position: absolute;
  inset: 0 0 var(--strip);
  pointer-events: none;
  color: #fff;
  font: 700 13px/18px Verdana, Geneva, sans-serif;
  text-shadow: 1px 1px 0 #000, 0 0 3px #000c, 0 0 8px #0006;
}
.glass > * {
  position: absolute;
  margin: 0;
}
.glass .said {
  bottom: 64px;
  left: 16px;
  right: 16px;
  font-size: clamp(20px, 2.1vw, 32px);
  line-height: 1.25;
  text-align: center;
  text-wrap: balance;
  transition: opacity 0.2s;
}
.glass .goal {
  bottom: 18px;
  left: 16px;
  right: 16px;
  text-align: center;
  text-wrap: balance;
}
.glass .goal i {
  display: inline-block;
  width: 0;
  height: 0;
  margin-right: 12px;
  border: 7px solid #0000;
  border-width: 0 7px 17px;
  border-bottom-color: #ffd36b;
  rotate: var(--way, 0rad);
  vertical-align: -2px;
  filter: drop-shadow(1px 1px 0 #000);
}
.glass .title {
  top: 30%;
  left: 0;
  right: 0;
  text-align: center;
  font-size: 15px;
  line-height: 24px;
  transition: opacity 0.6s;
}
.glass .title b {
  display: block;
  font-size: clamp(30px, 7vw, 54px);
  line-height: 1.15;
  letter-spacing: -0.02em;
  text-shadow: 2px 2px 0 #000, 0 0 24px #7a2a0a;
}
.glass .hint {
  bottom: 49px;
  left: 16px;
  right: 16px;
  text-align: center;
  font-weight: 400;
  transition: opacity 0.6s;
}
.glass :is(.goal, .hint, .said) {
  box-sizing: border-box;
  width: fit-content;
  margin-inline: auto;
  padding: 3px 12px 4px;
  background: #1408066b;
}
.glass .gone {
  opacity: 0;
}
.mute {
  position: absolute;
  z-index: 1;
  right: max(0.75rem, env(safe-area-inset-right));
  top: calc(max(0.75rem, env(safe-area-inset-top)) + 3.1rem);
  min-height: 2.75rem;
  padding: 0 1rem;
  border: 0;
  background: none;
  color: #fff;
  font: 12px/1 Verdana, Geneva, sans-serif;
  text-decoration: underline;
  text-shadow: 1px 1px 0 #000;
  cursor: pointer;
}
.end {
  position: absolute;
  z-index: 1;
  top: 50%;
  right: max(6vw, 24px);
  translate: 0 calc(-50% - var(--strip) / 2);
  width: min(25.5rem, 100% - 48px);
  max-height: calc(100% - var(--strip) - 24px);
  overflow: auto;
  box-sizing: border-box;
  padding: 24px 28px 22px;
  background: #069e;
  border: 2px solid #fff;
  color: #fff;
  font: 13px/19px Verdana, Geneva, sans-serif;
  text-align: left;
  touch-action: pan-y;
  animation: arrive 0.5s both;
}
@keyframes arrive {
  from { opacity: 0; }
}
.stage .end h2 {
  text-align: left;
  font-weight: 700;
  margin: 0 0 12px;
  font-size: 24px;
  line-height: 28px;
  letter-spacing: -0.02em;
}
.stage .end p {
  margin: 0 0 14px;
}
.stage .end p::first-letter {
  font-weight: 700;
}
.end dl {
  display: grid;
  grid-template-columns: 1fr auto;
  margin: 0 0 14px;
}
.end :is(dt, dd) {
  margin: 0;
  padding-block: 3px;
  border-top: 1px solid #ffffff52;
}
.end dd {
  padding-left: 16px;
  font-weight: 700;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.end div {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 18px;
}
.end button {
  min-height: 46px;
  padding: 0 24px;
  border: 2px solid #fff;
  border-radius: 50%;
  background: #a04545;
  color: #fff;
  font: 700 13px/1 Verdana, Geneva, sans-serif;
  cursor: pointer;
}
.end button:hover {
  background: #b95656;
}
.end button:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 3px;
}
@media (max-width: 40rem) {
  .mute { right: auto; left: 4px; top: max(0.75rem, env(safe-area-inset-top)); }
  .glass .hint { bottom: 70px; text-wrap: balance; }
  .glass .said { bottom: 74px; }
  .end {
    top: auto;
    bottom: calc(var(--strip) + 10px);
    right: 12px;
    left: 12px;
    width: auto;
    translate: none;
    max-height: calc(68% - var(--strip));
    padding: 16px 18px 14px;
    font-size: 12px;
    line-height: 17px;
  }
  .stage .end h2 { font-size: 19px; line-height: 23px; margin-bottom: 8px; }
  .stage .end p { margin-bottom: 10px; }
  .end div { margin-top: 12px; }
}
`;

const add = <K extends keyof HTMLElementTagNameMap>(
  to: Element,
  tag: K,
  className = '',
  text = ''
) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  to.append(element);
  return element;
};

/** Seconds a line has to itself before the next one may take its place. */
const READ = 1.5;

export type Glass = ReturnType<typeof makeGlass>;

export function makeGlass({ stage, signal, leave }: Room) {
  add(stage, 'style').textContent = style;
  const glass = add(stage, 'div', 'glass');
  const caption = add(glass, 'p', 'said gone');
  caption.setAttribute('role', 'status');
  const title = add(glass, 'p', 'title gone');
  const hint = add(glass, 'p', 'hint gone');
  const goal = add(glass, 'p', 'goal');
  const arrow = add(goal, 'i');
  const words = add(goal, 'span');
  goal.hidden = true;
  let end: HTMLElement | undefined;
  let said = '';
  /** Seconds the caption still has, and how long it has been up. */
  let left = 0;
  let up = 0;
  let after = '';
  const show = (text: string) => {
    after = '';
    up = 0;
    left = text ? 1.6 + text.length * 0.04 : 0;
    caption.classList.toggle('gone', !text);
    if (!text) return;
    caption.textContent = text;
    hint.classList.add('gone');
  };

  return {
    title(name?: string, line = '') {
      title.classList.toggle('gone', !name);
      if (!name) return;
      title.textContent = '';
      add(title, 'b', '', name);
      title.append(line);
    },
    hint(text?: string) {
      hint.classList.toggle('gone', !text);
      if (text) hint.textContent = text;
    },
    /** What just happened, in the voice of a machine that has seen it all. */
    log(text: string) {
      if (text && left > 0 && up < READ) after = text;
      else show(text);
    },
    /** What it was about has left the picture. */
    hush() {
      after = '';
      left = Math.min(left, Math.max(0.2, READ - up));
    },
    /** One line at a time, each for as long as it takes to read. */
    tick(lapse: number) {
      if (left <= 0) return;
      up += lapse;
      left -= lapse;
      if (after && up >= READ) show(after);
      else if (left <= 0) show('');
    },
    /** What to do, and which way it is. */
    goal(text: string, way: number) {
      goal.hidden = !text;
      if (text !== said) words.textContent = said = text;
      arrow.style.setProperty('--way', `${way.toFixed(2)}rad`);
    },
    mute(toggle: () => boolean) {
      const button = add(stage, 'button', 'mute', 'sound: on');
      button.type = 'button';
      button.addEventListener(
        'click',
        () => (button.textContent = toggle() ? 'sound: off' : 'sound: on'),
        { signal }
      );
    },
    end(facts: { heading: string; story: string[]; round: [string, string][] }, again: () => void) {
      end = add(stage, 'section', 'end');
      end.setAttribute('aria-label', 'End of the round');
      add(end, 'h2', '', facts.heading);
      for (const line of facts.story) add(end, 'p', '', line);
      const list = add(end, 'dl');
      for (const [name, value] of facts.round) {
        add(list, 'dt', '', name);
        add(list, 'dd', '', value);
      }
      const row = add(end, 'div');
      const once = add(row, 'button', '', 'once more');
      once.type = 'button';
      once.addEventListener('click', again, { signal });
      const out = add(row, 'button', '', 'back to the page');
      out.type = 'button';
      out.addEventListener('click', leave, { signal });
      once.focus({ preventScroll: true });
    },
    clear() {
      end?.remove();
      end = undefined;
      show('');
    },
  };
}
