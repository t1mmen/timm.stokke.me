import type { Page } from '@playwright/test';
import { arrive, era, expect, look, press, test } from './helpers';

const year = (page: Page, id: string) => page.locator(`[data-stop="${id}"]`);
const middleOf = async (page: Page, selector: string) => {
  const { x, y, width, height } = (await page.locator(selector).boundingBox())!;
  return [x + width / 2, y + height / 2] as const;
};

test('the marker can be dragged to another year', async ({ page, hasTouch }) => {
  test.skip(hasTouch, 'a finger is below');
  await page.goto('/');
  const [from, y] = await middleOf(page, '.marker');
  const [to] = await middleOf(page, '[data-stop="2003"]');
  await page.mouse.move(from, y);
  await page.mouse.down();
  await page.mouse.move(to, y, { steps: 30 });
  await page.mouse.up();
  await arrive(page, '2003');
  await expect(page).toHaveURL('/?era=2003');
  await expect(page.locator('.marker')).toHaveAttribute('aria-valuetext', '2003, tinytimm.com');
});

test('a swipe goes one year back, and a nudge goes nowhere', async ({ page }) => {
  await page.goto('/');
  const swipe = (from: number, to: number) =>
    page.evaluate(
      async ([from, to]) => {
        const words = document.querySelector('.lead')!;
        const { top } = words.getBoundingClientRect();
        const finger = (type: string, clientX: number) =>
          words.dispatchEvent(
            new PointerEvent(type, {
              pointerId: 3,
              pointerType: 'touch',
              isPrimary: true,
              clientX,
              clientY: top + 5,
              bubbles: true,
            })
          );
        finger('pointerdown', from);
        for (let step = 1; step <= 12; step++) {
          finger('pointermove', from + ((to - from) * step) / 12);
          await new Promise(requestAnimationFrame);
        }
        finger('pointerup', to);
      },
      [from, to]
    );
  await swipe(330, 300);
  await arrive(page, '2026');
  await swipe(330, 60);
  await arrive(page, '2023');
});

test('the arrow keys, Home and End move it', async ({ page }) => {
  await page.goto('/');
  await page.locator('.marker').focus();
  await page.keyboard.press('ArrowLeft');
  await arrive(page, '2023');
  await page.keyboard.press('Home');
  await arrive(page, '1998');
  await page.keyboard.press('End');
  await arrive(page, '2026');
  await expect(page).toHaveURL('/');
});

test('Back undoes a chosen year, and leaves the page as it was', async ({ page, hasTouch }) => {
  await page.goto('/?era=2015');
  const before = await look(page, '.page main *');
  await press(year(page, '2003'), hasTouch);
  await arrive(page, '2003');
  await press(year(page, '1998'), hasTouch);
  await arrive(page, '1998');
  await page.goBack();
  await arrive(page, '2003');
  await page.goBack();
  await arrive(page, '2015');
  expect(await look(page, '.page main *')).toEqual(before);
});

test('links stay in the year, and the plain address is now', async ({ page, hasTouch }) => {
  await page.goto('/?era=2003');
  await press(page.locator('.menu a[href="/blog"]'), hasTouch);
  await page.waitForURL(/\/blog/);
  await arrive(page, '2003');
  await page.goto('/');
  await arrive(page, '2026');
  await page.goto('/?era=1066');
  await arrive(page, '2026');
});

test('the words being read stay where they are', async ({ page, hasTouch }) => {
  await page.goto('/blog/srtd-live-reloading-and-sql-templates-for-supabase');
  const words = page.locator('.prose p', { hasText: 'needed a tool' });
  await words.evaluate(el => scrollBy(0, el.getBoundingClientRect().top - 250));
  const top = () => words.evaluate(el => el.getBoundingClientRect().top);
  const before = await top();
  for (const id of ['2003', '1998', '2026']) {
    await press(year(page, id), hasTouch);
    await arrive(page, id);
    expect(Math.abs((await top()) - before), id).toBeLessThan(40);
  }
});

test.describe('with less motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('the year changes at once', async ({ page, hasTouch }) => {
    await page.goto('/');
    await press(year(page, '2003'), hasTouch);
    await expect(page.locator('html')).not.toHaveAttribute('data-travelling');
    expect(await era(page)).toBe('2003');
  });
});

test.describe('the first visit', () => {
  test.use({ isFirstVisit: true });

  test('shows what the marker does, and comes back', async ({ page, hasTouch }) => {
    await page.goto('/');
    await expect(page.locator('.readout')).toContainText(hasTouch ? 'Swipe' : 'Drag me');
    await expect.poll(() => era(page)).toBe('2001');
    await arrive(page, '2026');
    await expect(page).toHaveURL('/');
  });

  test('never undoes a choice', async ({ page, hasTouch }) => {
    await page.goto('/');
    await press(year(page, '2003'), hasTouch);
    await page.waitForTimeout(6000);
    await arrive(page, '2003');
  });
});
