import type { Page } from '@playwright/test';
import { eras, NOW, words } from '../src/data/eras';
import { arrive, expect, letGo, look, press, settled, test } from './helpers';

const root = (page: Page) => page.locator('html');
async function open(page: Page) {
  await expect(root(page)).toHaveAttribute('data-room');
  await expect(root(page)).not.toHaveAttribute('data-opening', { timeout: 30_000 });
}
const closed = (page: Page) =>
  expect(root(page)).not.toHaveAttribute('data-room', { timeout: 15_000 });

async function roughly(page: Page, isTouch?: boolean) {
  await page.waitForTimeout(2000);
  if (isTouch) {
    for (const [x, y] of [
      [90, 500],
      [300, 500],
      [200, 300],
    ])
      await page.touchscreen.tap(x, y);
  } else {
    await page.mouse.move(400, 400);
    await page.mouse.down();
    await page.mouse.move(700, 350, { steps: 6 });
    await page.mouse.up();
    for (const key of ['w', 'ArrowRight', 'Space', 'a'])
      await page.keyboard.press(key, { delay: 150 });
  }
  await page.waitForTimeout(1500);
}

for (const reducedMotion of ['no-preference', 'reduce'] as const)
  test.describe(reducedMotion === 'reduce' ? 'with less motion' : 'with motion', () => {
    test.use({ contextOptions: { reducedMotion } });
    for (const { id } of eras)
      test(`${id} opens, takes a beating and leaves the page as it was`, async ({
        page,
        hasTouch,
      }) => {
        await page.goto(`/?era=${id}`);
        // The crew writes a line of its own under the button.
        if (id === NOW && reducedMotion !== 'reduce')
          await expect(page.locator('.tally')).not.toBeEmpty();
        const button = page.locator('.door');
        await expect(button).toContainText(words.door[id]!, { ignoreCase: true });
        const before = await settled(page);
        await press(button, hasTouch);
        await open(page);
        await roughly(page, hasTouch);
        // Some of them end by themselves.
        if (await root(page).getAttribute('data-room'))
          if (hasTouch) await page.locator('.leave').tap();
          else await page.keyboard.press('Escape');
        await closed(page);
        await letGo(page);
        await expect.poll(() => look(page)).toEqual(before);
      });
  });

for (const { id } of eras)
  test(`the list opens ${id}, and Escape leads back to it`, async ({ page, hasTouch }) => {
    await page.goto('/play?era=2015');
    await expect(page.locator('.plays li')).toHaveCount(eras.length);
    await press(page.locator(`.plays .go[href="/?era=${id}&in"]`), hasTouch);
    await open(page);
    await arrive(page, id);
    await page.waitForTimeout(600);
    await page.keyboard.press('Escape');
    await page.waitForURL(/\/play/);
    await arrive(page, '2015');
  });

test('a link straight inside leads out to its own page', async ({ page }) => {
  await page.goto('/?era=2001&in');
  await open(page);
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape');
  await closed(page);
  await expect(page).toHaveURL('/?era=2001');
});

test('the marker draws the jungle in another year, and out is that year', async ({
  page,
  hasTouch,
}) => {
  await page.goto('/?era=1998&in');
  await open(page);
  await press(page.locator('[data-stop="2015"]'), hasTouch);
  await arrive(page, '2015');
  await expect(root(page)).toHaveAttribute('data-room', 'world');
  await page.keyboard.press('Escape');
  await closed(page);
  await arrive(page, '2015');
  await expect(page).toHaveURL('/?era=2015');
});
