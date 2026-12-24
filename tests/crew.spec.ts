import type { Page } from '@playwright/test';
import { arrive, expect, letGo, look, settled, test } from './helpers';

/** He hides behind these first, and when all of them are found there is a photo. */
const MAIN = 'since hats time photos horses manager titles swearing places'.split(' ');
const REST =
  'name things short better earth writing charge line-up canada line indy canyon leading telling napkin pixels fixing outage'.split(
    ' '
  );
/** What a scene can touch. Below it the crew keeps its own accounts. */
const PAGE = ['', ' *'].map(all => `main > section:not(.charge, .about-line)${all}`).join();

/**
 * What a screen reader is told about the scene. Without a locator, here and for whoever hides:
 * WebKit fetches a link that gets focus, and Playwright takes that for leaving.
 */
const told = (page: Page) => () =>
  page.evaluate(() => document.querySelector('main > .spoken[role=status]')?.textContent);
const line = (page: Page, name: string) => page.locator(`main [data-act="${name}"]`).first();
const crew = (page: Page) => page.locator('canvas.crew');

async function home(page: Page) {
  await page.goto('/');
  await expect(crew(page)).toBeAttached();
  await expect(page.locator('.tally')).not.toBeEmpty();
}
const show = (page: Page, name: string) =>
  line(page, name).evaluate(el =>
    (el.querySelector('h3, figure button') ?? el).scrollIntoView({
      block: 'center',
      behavior: 'instant',
    })
  );
/** The way a person does it: a photo is pressed, a skill by its name, and a line anywhere. */
async function touch(page: Page, name: string, isTouch?: boolean) {
  await show(page, name);
  const part = line(page, name).locator('h3, figure button').first();
  const target = (await part.count()) ? part : line(page, name);
  // He may be in front of the words he hides behind, and that is the same thing.
  await (isTouch ? target.tap({ force: true }) : target.click({ force: true }));
}
async function played(page: Page) {
  await expect.poll(told(page)).toBeTruthy();
  await expect.poll(told(page), { timeout: 60_000 }).toBe('');
}

test('every line that can be touched is tested here', async ({ page }) => {
  await page.goto('/');
  const names = await page
    .locator('main [data-act]')
    .evaluateAll(all => all.map(el => (el as HTMLElement).dataset.act!));
  expect([...new Set(names)].sort()).toEqual([...MAIN, ...REST].sort());
});

test.describe('a scene', () => {
  // The very first one has more to say.
  test.use({ found: ['since'] });
  for (const name of [...MAIN, ...REST])
    test(`${name} plays, ends and leaves the page as it was`, async ({ page, hasTouch }) => {
      await home(page);
      await show(page, name);
      const before = await settled(page, PAGE);
      await touch(page, name, hasTouch);
      await played(page);
      // A photo that was opened for it stays open, because it may be what they came for.
      if (await page.locator('.photos [data-open]').count()) await page.keyboard.press('Escape');
      await letGo(page);
      await expect.poll(() => look(page, PAGE)).toEqual(before);
      // It isn't rewritten where nobody would see it.
      await page.locator('.tally').scrollIntoViewIfNeeded();
      await expect(page.locator('.tally')).toContainText('one thing about me');
    });

  test('can be interrupted by the next', async ({ page, hasTouch }) => {
    await home(page);
    const before = await settled(page, PAGE);
    for (const name of ['hats', 'time', 'short', 'better', 'outage', 'places']) {
      await touch(page, name, hasTouch);
      await expect.poll(told(page)).toBeTruthy();
      await page.waitForTimeout(1500);
    }
    await expect.poll(told(page), { timeout: 60_000 }).toBe('');
    await letGo(page);
    await expect.poll(() => look(page, PAGE)).toEqual(before);
  });

  for (const name of ['pixels', 'fixing', 'napkin'])
    test(`${name} puts everything back when nobody watches it to the end`, async ({
      page,
      hasTouch,
    }) => {
      await home(page);
      await show(page, name);
      const before = await settled(page, PAGE);
      await touch(page, name, hasTouch);
      const isTakenApart = async () =>
        name === 'napkin'
          ? (await look(page, PAGE)).hiddenWords > 0
          : (await page.locator('main [style*="translate"]').count()) > 0;
      await expect.poll(isTakenApart, { timeout: 20_000, intervals: [100] }).toBe(true);
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await expect.poll(told(page), { timeout: 5000 }).toBe('');
      await letGo(page);
      await expect.poll(() => look(page, PAGE)).toEqual(before);
    });

  test('is gone without a trace in another year', async ({ page, hasTouch }) => {
    await home(page);
    await touch(page, 'short', hasTouch);
    await page.waitForTimeout(4000);
    await page.locator('.marker').focus();
    await page.keyboard.press('Home');
    await arrive(page, '1998');
    await expect(page.locator('canvas.crew, .hideout, main > .spoken')).toHaveCount(0);
    expect((await look(page, PAGE)).hiddenWords).toBe(0);
    await page.keyboard.press('End');
    await arrive(page, '2026');
    await expect(crew(page)).toBeAttached();
  });

  test('counts the years like the page does, also when the page is old', async ({
    page,
    hasTouch,
  }) => {
    await page.clock.setFixedTime(new Date('2040-01-05'));
    await page.addInitScript(() => {
      const said: string[] = [];
      const write = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, ...where) {
        said.push(text);
        return write.call(this, text, ...where);
      };
      Object.assign(window, { said });
    });
    await home(page);
    const [years] = (await page.locator('.intro-line').innerText()).match(/\d+/)!;
    await touch(page, 'things', hasTouch);
    await played(page);
    const said = await page.evaluate(() => (window as unknown as { said: string[] }).said);
    expect(said).toContain(`${years} years.`);
  });
});

test('he can be found with the keyboard, and hides somewhere else after', async ({
  page,
  browserName,
}) => {
  await home(page);
  const name = () =>
    page.evaluate(() => {
      const el = document.querySelector('.hideout');
      return el?.checkVisibility() ? el.getAttribute('aria-label') : null;
    });
  await expect.poll(name).toMatch(/^Someone small is hiding behind “.+”$/);
  const first = await name();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
    if (await page.evaluate(() => document.activeElement?.matches('.hideout'))) break;
  }
  await page.keyboard.press('Enter');
  await played(page);
  await expect.poll(name).not.toBeNull();
  expect(await name()).not.toBe(first);
});

test("nothing plays on Marley's photo", async ({ page, hasTouch }) => {
  await home(page);
  const photo = page.locator('.photos li:not([data-act]) button');
  await expect(photo).toHaveCount(1);
  await photo.scrollIntoViewIfNeeded();
  await (hasTouch ? photo.tap() : photo.click());
  await expect(page.locator('.photos [data-open]')).toHaveCount(1);
  await page.waitForTimeout(2500);
  await expect.poll(told(page)).toBe('');
});

test.describe('the last of the nine', () => {
  test.use({ found: MAIN.filter(name => name !== 'places') });
  test('ends in a photo of everyone, that stays', async ({ page, hasTouch }) => {
    await home(page);
    const [count] = (await page.locator('.tally').innerText()).match(/\d+/)!;
    await touch(page, 'places', hasTouch);
    await played(page);
    const photo = page.locator('.everyone img');
    await expect(photo).toHaveAttribute('alt', new RegExp(`^All ${count} of me`));
    await page.reload();
    await expect(photo).toBeAttached();
  });
});

test.describe('with less motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('there is only a homepage', async ({ page, hasTouch }) => {
    await page.goto('/');
    await page.waitForTimeout(2500);
    await touch(page, 'hats', hasTouch);
    await page.waitForTimeout(500);
    await expect(page.locator('canvas.crew, .hideout, main > .spoken')).toHaveCount(0);
  });
});
