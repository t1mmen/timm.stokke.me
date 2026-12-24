import { CUE } from './score';

/**
 * "skip intro". Everyone looked for it, so it is in the show. It never works:
 * Escape and the way back do, all the time. Once there is nothing left to skip, it
 * turns to what comes next.
 */
export function skip(stage: HTMLElement, signal: AbortSignal, shoot: (link: DOMRect) => number) {
  const link = document.createElement('button');
  link.type = 'button';
  link.className = 'skip';
  link.textContent = 'skip intro';
  stage.append(link);

  const PLEAS = ['skip intro', 'skip intro, please', 'pretty please?'];
  let asked = 0;
  /** When it was last shot, and when it dares to come back. */
  let hit = -1;
  let back = -1;

  function fall(at: number) {
    hit = at;
    back = at + 3;
  }
  link.addEventListener(
    'click',
    () => {
      const over = beat >= CUE.hush;
      if (hit >= 0 || (asked >= PLEAS.length && !over)) return;
      asked++;
      fall(shoot(link.getBoundingClientRect()));
    },
    { signal }
  );

  let shown = '';
  const say = (words: string) => {
    if (words !== shown) link.textContent = shown = words;
  };
  let done = false;
  let beat = 0;

  return {
    link,
    /** Still hanging there, minding its own business. */
    get standing() {
      return hit < 0;
    },
    draw(now: number, calm: boolean) {
      beat = now;
      // Nobody clicked? He gets it anyway, on his way to the next scene.
      if (beat >= CUE.ego && !done) {
        done = true;
        if (hit < 0) fall(CUE.ego);
      }
      const gone = hit >= 0 && beat >= hit;
      if (gone && beat >= back) hit = -1;
      const t = gone ? beat - hit : 0;
      link.style.transform =
        gone && !calm
          ? `translate(${t * -60}px, ${t * t * 260 - t * 190}px) rotate(${t * -140}deg)`
          : '';
      link.style.visibility =
        (gone && calm) || (beat >= CUE.hush && beat < CUE.rest) ? 'hidden' : '';
      if (gone) return;
      if (beat >= CUE.hush) say('skip homepage');
      else if (asked < PLEAS.length) say(PLEAS[asked]);
      else say(`ok, skipping. ${Math.min(99, Math.floor((beat / CUE.end) * 100))}%`);
    },
  };
}
