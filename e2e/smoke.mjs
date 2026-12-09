// Smoke test for the built page: node e2e/smoke.mjs [screenshot dir]
// Opens dist/index.html from disk, plays drill s01 to the answers, grades it, reloads,
// then deals a random spot. Fails on any console error or any non-file request.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = dirname(fileURLToPath(import.meta.url));
const page_ = resolve(here, '..', 'dist', 'index.html');
if (!existsSync(page_)) { console.error('smoke: run `npm run build` first'); process.exit(1); }
const shots = process.argv[2] ?? join(here, '..', 'e2e-shots');
mkdirSync(shots, { recursive: true });

const PILE = ['Consider', 'Street Wraith', "Thassa's Oracle", 'Force of Will', 'Brainstorm'];
const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

const browser = await chromium.launch();
try {
  const width = Number(process.env.SMOKE_WIDTH ?? 390);
  const page = await browser.newPage({ viewport: { width, height: 844 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('request', (r) => { if (!r.url().startsWith('file://')) problems.push(`network request: ${r.url()}`); });

  await page.goto(pathToFileURL(page_).href);
  await page.locator('[data-scenario="s01"] .open').waitFor();
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `home overflows ${width}px`);
  await page.screenshot({ path: join(shots, `home-${width}.png`), fullPage: true });

  await page.locator('[data-scenario="s01"] .open').click();
  await page.getByRole('button', { name: 'Resolve Doomsday' }).click();
  for (const name of PILE) await page.locator(`.pool button[data-name="${name}"]`).click();
  await page.screenshot({ path: join(shots, `builder-${width}.png`), fullPage: true });
  await page.getByRole('button', { name: 'Lock in pile' }).click();
  const life = await page.locator('.counter[data-field="life"] .value').textContent();
  check(life === '10', `life after lock is ${life}, expected 10`);
  await page.getByRole('button', { name: 'Show answers' }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `drill overflows ${width}px`);
  await page.screenshot({ path: join(shots, `drill-${width}.png`), fullPage: true });

  await page.goto(pathToFileURL(page_).href);
  await page.reload();
  const row = await page.locator('[data-scenario="s01"]').textContent();
  check(row?.includes('Got it'), `s01 row after reload: "${row}"`);

  await page.getByRole('button', { name: 'Deal a random spot' }).click();
  const hand = await page.locator('[data-zone="hand"] .card').allTextContents();
  check(hand.includes('Doomsday'), `random spot hand: ${hand.join(', ')}`);
  await page.screenshot({ path: join(shots, `spot-${width}.png`), fullPage: true });
} finally {
  await browser.close();
}

if (problems.length) {
  console.error(`smoke: FAIL\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('smoke: ok');
