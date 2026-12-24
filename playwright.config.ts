import { defineConfig } from '@playwright/test';

const PORT = 4326;
const LOCAL = `http://localhost:${PORT}`;
/** Somewhere it is deployed already, instead of a build made here. */
const { SITE } = process.env;
const laptop = { viewport: { width: 1280, height: 800 } };
const phone = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
};

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  // The scenes and the games run in real time, so a busy machine makes them late.
  workers: '50%',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  use: { baseURL: SITE ?? LOCAL },
  webServer: SITE
    ? undefined
    : {
        command: `astro build && astro preview --ignore-lock --port ${PORT}`,
        url: LOCAL,
        timeout: 120_000,
      },
  projects: [
    { name: 'chrome', use: { ...laptop, channel: 'chrome' } },
    { name: 'webkit', use: { ...phone, browserName: 'webkit' } },
    { name: 'firefox', use: { ...laptop, browserName: 'firefox' } },
  ],
});
