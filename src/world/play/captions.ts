import type { EraId } from '../../data/eras';
import type { Room } from '../../doors';
import { hush } from '../../scripts/time-machine';

/** What happened to the jungle that year. The names of the pages mean nothing in here. */
const lines: Record<EraId, string> = {
  '1998': 'still too bright',
  '2000': 'now with fog',
  '2001': 'chrome trees, sorry',
  '2002': 'the sun is under construction',
  '2003': 'found the sun',
  '2015': 'flat design got here too',
  '2018': '@todo jungle',
  '2023': 'less is less',
  '2026': 'okay, I added the river',
};

/** The marker says the name of a year's page. In the world it says this instead. */
export function captions({ signal }: Room) {
  const readout = document.querySelector('.readout');
  if (!readout) return;
  const swap = () => {
    const year = /^(\d{4}) · /.exec(readout.textContent ?? '')?.[1] as EraId | undefined;
    const text = year && `${year} · ${lines[year]}`;
    if (text && readout.textContent !== text) readout.textContent = text;
  };
  const watch = new MutationObserver(swap);
  watch.observe(readout, { childList: true, characterData: true, subtree: true });
  signal.addEventListener('abort', () => {
    watch.disconnect();
    hush(0);
  });
}
