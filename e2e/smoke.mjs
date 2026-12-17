// Smoke test for the built page: node e2e/smoke.mjs [screenshot dir]
// Opens dist/index.html from disk and plays it the way a person would, by tapping:
// drill s01 from Doomsday to "You won.", Check and grade; a reload keeps the grade;
// the Force drill shows the opponent's Force on the stack; a random spot is dealt and
// crowded with an 8-card hand and 7 permanents without overflowing the screen or splitting a card name.
// Fails on any console error or any request that isn't file://.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brokenNames } from './nameCheck.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = dirname(fileURLToPath(import.meta.url));
const page_ = resolve(here, '..', 'dist', 'index.html');
if (!existsSync(page_)) { console.error('smoke: run `npm run build` first'); process.exit(1); }
const shots = process.argv[2] ?? join(here, '..', 'e2e-shots');
mkdirSync(shots, { recursive: true });

const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

const browser = await chromium.launch();
try {
  const width = Number(process.env.SMOKE_WIDTH ?? 390);
  const page = await browser.newPage({ viewport: { width, height: 844 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  // The only outside requests allowed: Scryfall's whole-card images in the card panel (served a stand-in here).
  const SCRYFALL = 'https://cards.scryfall.io/';
  const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  await page.route(`${SCRYFALL}**`, (r) => r.fulfill({ contentType: 'image/png', body: PIXEL }));
  page.on('request', (r) => { if (!r.url().startsWith('file://') && !r.url().startsWith(SCRYFALL)) problems.push(`network request: ${r.url()}`); });

  const fits = async (where) => check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${where} overflows ${width}px`);
  const shot = async (name) => { await page.waitForTimeout(300); await page.screenshot({ path: join(shots, `${name}-${width}.png`), fullPage: true }); };
  const button = (name, scope = page) => scope.getByRole('button', { name, exact: true });
  const coach = (name) => button(name, page.locator('.bar')).click();
  const banner = () => page.locator('.banner-text').textContent();
  /** Lift a card and play one of its moves (the primary move when no label is given). */
  const play = async (name, label, zone = 'hand') => {
    await page.locator(`[data-zone="${zone}"] .tile[data-name="${name}"]`).first().click();
    const sheet = page.locator('.moves');
    await (label ? button(label, sheet) : sheet.locator('.move button.primary').first()).click();
  };
  const openDrill = async (id) => {
    await page.goto(pathToFileURL(page_).href);
    await button('All drills').click();
    await page.locator(`[data-scenario="${id}"] .open`).click();
  };
  const buildPile = async (names) => {
    await coach('Resolve Doomsday');
    for (const name of names) await page.locator(`.pool button[data-name="${name}"]`).click();
    await shot('builder');
    await button('Lock in pile').click();
  };

  // Home.
  await page.goto(pathToFileURL(page_).href);
  await page.locator('.next-drill').waitFor();
  await fits('home');
  await shot('home');

  // s01, played by tapping, to a win: pass the turn, untap and draw.
  await openDrill('s01');
  await buildPile(['Consider', 'Street Wraith', "Thassa's Oracle", 'Force of Will', 'Brainstorm']);
  const life = await page.locator('.counter[data-field="life"] .value').textContent();
  check(life === '10', `life after lock is ${life}, expected 10`);
  await coach('Pass the turn');
  await coach('Start my turn');
  // Card text opens the card's panel; tiles with art carry it packed in the page.
  await page.locator('[data-zone="hand"] .tile[data-name="Consider"]').click();
  await button('Card text', page.locator('.moves')).click();
  const panel = await page.locator('.sheet h2').textContent();
  check(panel === 'Consider', `card panel title: "${panel}"`);
  await page.keyboard.press('Escape');
  await button('Close', page.locator('.moves')).click();
  const arts = await page.locator('.has-art img.tile-art').evaluateAll((imgs) => imgs.map((i) => i.getAttribute('src') ?? ''));
  check(arts.every((src) => src.startsWith('data:image/webp')), 'a tile\'s art is not a packed WebP');
  await play('Consider');
  await coach('Resolve');
  await button('Confirm', page.locator('.choice')).click();
  await play('Street Wraith', 'Cycle (2 life)');
  await coach('Resolve');
  await fits('drill');
  await shot('drill');
  await play("Thassa's Oracle");
  await coach('Resolve');
  await coach('Resolve');
  const won = await banner();
  check(won === 'You won.', `s01 banner at the end: "${won}"`);
  await coach('Check');
  await button('Got it').click();
  await button('Flag as wrong').click();
  await page.locator('textarea.flag-note').fill('Step 3 should be Ponder');
  await button('Save flag').click();
  const report = await page.locator('.report a').getAttribute('href');
  check(report?.startsWith('https://github.com/rajprasad19/doomsday-trainer/issues/new?'), `report link: ${report}`);
  await fits('check');
  await shot('check');
  await button('Clear flag').click();

  // The grade survives a reload.
  await page.reload();
  await button('All drills').click();
  const row = await page.locator('[data-scenario="s01"]').textContent();
  check(row?.includes('Got it'), `s01 row after reload: "${row}"`);

  // The Force drill: casting the Oracle draws their Force onto the stack.
  await openDrill('s08');
  await buildPile(['Street Wraith', 'Edge of Autumn', "Thassa's Oracle", 'Brainstorm', 'Ponder']);
  await coach('Pass the turn');
  await coach('Start my turn');
  await play('Street Wraith', 'Cycle (2 life)');
  await coach('Resolve');
  await play('Edge of Autumn', 'Cycle (sacrifice a land)');
  await button('Underground Sea', page.locator('.moves')).first().click();
  await coach('Resolve');
  await play("Thassa's Oracle");
  check(await page.locator('[data-zone="stack"] .opp-item').count() === 1, 'no opponent item on the stack after casting the Oracle');
  await shot('force');

  // A random spot, then a crowded table.
  await page.goto(pathToFileURL(page_).href);
  await button('Random spot').click();
  await button('Deal a random spot').click();
  const hand = await page.locator('[data-zone="hand"] .tile').evaluateAll((ts) => ts.map((t) => t.getAttribute('data-name')));
  check(hand.includes('Doomsday'), `random spot hand: ${hand.join(', ')}`);
  await shot('spot');
  const fetchTo = async (zone) => {
    await page.locator('.deck').click();
    await page.locator('.search-list button').first().click();
    await button('More moves…', page.locator('.moves')).click();
    await button(zone === 'hand' ? 'To hand' : 'To battlefield', page.locator('.moves')).click();
  };
  while (await page.locator('[data-zone="hand"] .tile').count() < 8) await fetchTo('hand');
  while (await page.locator('[data-zone="battlefield"] .tile').count() < 7) await fetchTo('battlefield');
  await fits('crowded table');
  for (const b of await page.evaluate(brokenNames)) problems.push(`crowded table: ${b}`);
  await shot('crowded');
  await page.emulateMedia({ colorScheme: 'dark' });
  await fits('crowded table, dark');
  await shot('crowded-dark');
} finally {
  await browser.close();
}

if (problems.length) {
  console.error(`smoke: FAIL\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('smoke: ok');
