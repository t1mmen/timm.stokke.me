import { readFileSync } from 'node:fs';
import { eras } from '../src/data/eras';
import { expect, test } from './helpers';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('every address in the sitemap is there, and fits the screen in every year', async ({
  page,
}) => {
  const map = await (await page.request.get('/sitemap.xml')).text();
  const paths = [...map.matchAll(/<loc>([^<]+)/g)].map(([, url]) => new URL(url).pathname);
  expect(paths).toEqual(expect.arrayContaining(['/', '/blog', '/play']));
  for (const path of paths)
    for (const { id } of eras) {
      await page.goto(`${path}?era=${id}`);
      await expect(page.locator('html')).toHaveAttribute('data-era', id);
      await expect(page.locator('main :is(h1, h2)').first()).toBeAttached();
      const tooWide = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(tooWide, `${path} in ${id}`).toBeLessThanOrEqual(0);
    }
});

test('the picture for shared links is there', async ({ page }) => {
  await page.goto('/');
  const address = await page.locator('meta[property="og:image"]').getAttribute('content');
  const { pathname } = new URL(address!);
  const size = await page.evaluate(async src => {
    const picture = new Image();
    picture.src = src;
    await picture.decode();
    return [picture.naturalWidth, picture.naturalHeight];
  }, pathname);
  expect(size).toEqual([1200, 630]);
});

test('only this year waits for its font', async ({ page }) => {
  const fetched: string[] = [];
  page.on('request', request => fetched.push(new URL(request.url()).pathname));
  await page.goto('/?era=2003');
  await page.waitForLoadState('networkidle');
  const font = await page.evaluate(
    () => document.documentElement.outerHTML.match(/Schibsted Grotesk[^}]*?url\("([^"]+)/)![1]
  );
  expect(fetched).not.toContain(font);
  await page.goto('/?era=2026');
  await page.waitForLoadState('networkidle');
  expect(fetched).toContain(font);
});

for (const year of ['2001', '2023'])
  test(`${year} never shows without its own style`, async ({ page }) => {
    const sheet = new RegExp(`/_astro/${year}\\.[^/]*css`);
    let sentAt = 0;
    await page.route(sheet, async route => {
      const response = await route.fetch();
      await new Promise(then => setTimeout(then, 1200));
      sentAt = Date.now();
      await route.fulfill({ response });
    });
    await page.goto(`/?era=${year}`);
    const painted = await page.waitForFunction(() => {
      const [first] = performance.getEntriesByName('first-contentful-paint');
      return first && performance.timeOrigin + first.startTime;
    });
    expect(sentAt).toBeGreaterThan(0);
    // The clocks of the browser and of this test can be a few milliseconds apart.
    expect(await painted.jsonValue()).toBeGreaterThan(sentAt - 50);
  });

test('the line stops at the last whole month', () => {
  const { updated, firstYear, days } = JSON.parse(read('../src/data/line.json'));
  const counted = new Date(updated);
  const months = (counted.getUTCFullYear() - firstYear) * 12 + counted.getUTCMonth();
  expect(days).toHaveLength(months);
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });
  test('it is a page to read, and nothing offers to open', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.locator('main')).toContainText('Leadership');
    await expect(page.locator('.marker')).toBeHidden();
    await expect(page.locator('.door')).toBeHidden();
    await context.close();
  });
});
