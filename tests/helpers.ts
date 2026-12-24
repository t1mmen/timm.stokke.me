import { test as base, expect, type Locator, type Page } from '@playwright/test';

interface Options {
  /** The first visit shows by itself what the marker does. The rest shouldn't have to wait for that. */
  isFirstVisit: boolean;
  /** The scenes on the 2026 page this visitor has seen. */
  found: string[];
}

/** Vercel serves this one itself, so it is only there once the site is deployed. */
const FROM_VERCEL = /\/_vercel\//;

/** What fails to load is caught where it has an address. And WebKit only prefetches over HTTPS. */
const NO_FAULT = /load resource|blocked|Prefetch request denied/i;

/** A visitor who fails the test when anything on the site breaks on the way. */
export const test = base.extend<Options>({
  isFirstVisit: [false, { option: true }],
  found: [[], { option: true }],
  page: async ({ page, baseURL, isFirstVisit, found }, use) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && !NO_FAULT.test(message.text())) errors.push(message.text());
    });
    page.on('response', response => {
      if (response.status() >= 400 && !FROM_VERCEL.test(response.url()))
        errors.push(`${response.status()} ${response.url()}`);
    });
    await page.route(
      url => !url.href.startsWith(baseURL!),
      route => route.abort()
    );
    await page.addInitScript(
      ([isFirstVisit, found]) => {
        if (!isFirstVisit) sessionStorage.setItem('teased', '1');
        if (found.length && !sessionStorage.getItem('found'))
          sessionStorage.setItem('found', JSON.stringify(found));
      },
      [isFirstVisit, found] as const
    );
    await use(page);
    expect(errors, 'nothing breaks on the way').toEqual([]);
  },
});
export { expect };

export const era = (page: Page) => page.evaluate(() => document.documentElement.dataset.era);

/** Wait until the marker has arrived, and the page is only that year. */
export async function arrive(page: Page, year: string) {
  await expect.poll(() => era(page)).toBe(year);
  await expect(page.locator('html')).not.toHaveAttribute('data-travelling');
}

export const press = (target: Locator, isTouch?: boolean) =>
  isTouch ? target.tap() : target.click();

/** Everything a visitor could notice about part of the page: where it all is, and how it looks. */
export const look = (page: Page, what = '.page *') =>
  page.evaluate(what => {
    const root = document.documentElement;
    const parts = [...document.querySelectorAll(what)].filter(el => !el.matches('.hideout'));
    return {
      root: [...root.attributes]
        .filter(({ name }) => !['data-travelled', 'data-over-timm'].includes(name))
        .map(({ name, value }) => `${name}=${value}`)
        .sort(),
      address: location.pathname + location.search,
      isInert: document.querySelector<HTMLElement>('.page')!.inert,
      left: document.querySelectorAll('.stage, .leave').length,
      hiddenWords: CSS.highlights?.get('crew-took')?.size ?? 0,
      parts: parts.map(el => {
        const caption = el.closest('figcaption');
        if (caption && getComputedStyle(caption).opacity === '0') return 'unseen caption';
        if (!el.getClientRects().length) return `${el.tagName} not shown`;
        const { x, y, width, height } = el.getBoundingClientRect();
        // Much of it sits right on half a pixel, and scrolling moves that by a hair.
        const box = [x, y + scrollY, width, height].map(n => Math.round(n - 0.01));
        const { opacity, visibility, transform, translate, scale, color } = getComputedStyle(el);
        const style = [opacity, visibility, transform, translate, scale, color];
        return [el.tagName, el.className, ...box, ...style].join(' ');
      }),
    };
  }, what);

const isStill = () =>
  document
    .getAnimations()
    .every(({ playState, effect }) =>
      playState === 'running' ? effect?.getComputedTiming().endTime === Infinity : true
    );
/** The same, once it has stopped changing. The hand waves in time with looking twice, so ask it. */
export async function settled(page: Page, what?: string) {
  let last = '';
  await page.waitForFunction(isStill);
  await expect
    .poll(
      async () => {
        const before = last;
        last = JSON.stringify(await look(page, what));
        return last === before;
      },
      { intervals: [500] }
    )
    .toBe(true);
  return look(page, what);
}

/** Out of the way of anything that lights up under it. */
export const letGo = async (page: Page) => {
  await page.mouse.move(2, 2);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
};
