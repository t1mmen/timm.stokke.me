import type { EraId } from '../data/eras';

/** What a door opens onto. */
export interface Room {
  era: EraId;
  /** An empty box above the page and below the time strip. Whatever you add to it is removed for you. */
  stage: HTMLElement;
  /** The button that leaves. Say what it does here in the words of the year. */
  exit: HTMLButtonElement;
  /** Aborted when the visitor leaves. Stop loops, sound and listeners on it, and undo changes to the page. */
  signal: AbortSignal;
  /** Where the thing they touched was, for growing out of it. */
  from: DOMRect;
  /** The visitor asked for less motion. */
  calm: boolean;
  leave(): void;
}

export interface Door {
  /**
   * `page` plays on top of the living page.
   * `full` covers it.
   * `world` covers it and stays open while the marker moves through the eras.
   */
  kind: 'page' | 'full' | 'world';
  /** The thing already on the page that opens it too, next to the button. */
  also?: string;
  load: () => Promise<{ enter(room: Room): void | Promise<void> }>;
}

/** What is behind each era's button. Nothing here is fetched until someone touches it. */
export const doors: Record<EraId, Door> = {
  '1998': { kind: 'world', also: '.brand', load: () => import('./1998') },
  '2000': { kind: 'full', load: () => import('./2000') },
  '2001': { kind: 'full', load: () => import('./2001') },
  '2002': { kind: 'page', also: '.brand', load: () => import('./2002') },
  '2003': { kind: 'page', also: '.brand', load: () => import('./2003') },
  '2015': { kind: 'page', load: () => import('./2015') },
  '2018': { kind: 'page', also: '.brand', load: () => import('./2018') },
  '2023': { kind: 'page', also: '.photos li:nth-child(3) figure', load: () => import('./2023') },
  '2026': { kind: 'world', also: '.place .jungle1', load: () => import('./2026') },
};
