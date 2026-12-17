// Plays through the built page at 390 and 360 px: node e2e/play.mjs
// - s13 won through "Cast (sacrifice 2 Lotus Petals)", never "Cast anyway": Check says "You won".
// - s15 played wrong (Flow State takes the Oracle): the banner says you can't win, and Check is the main button.
// - The More panel opens fully inside the screen, with and without a button in the bar's middle.
// - A win after "Add mana" is headed "Won, but not by the rules".
// - The pile builder at 390x844, 360x844 and 360x640: Lock in is in view at 0/5 and 5/5,
//   the last chip can be reached above it, and the full pile hides the pool.
// Fails on any console error.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = dirname(fileURLToPath(import.meta.url));
const file = resolve(here, '..', 'dist', 'index.html');
if (!existsSync(file)) { console.error('play: run `npm run build` first'); process.exit(1); }

const ORACLE = "Thassa's Oracle";
const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

const browser = await chromium.launch();
let last;
try {
  for (const width of [390, 360]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, deviceScaleFactor: 1 });
    last = page;
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`${width}: console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`${width}: page error: ${e.message}`));
    await page.route('https://cards.scryfall.io/**', (r) => r.abort());
    const at = (msg) => `${width}px: ${msg}`;

    const button = (name, scope = page) => scope.getByRole('button', { name, exact: true });
    const bar = (name) => button(name, page.locator('.bar')).click();
    const banner = () => page.locator('.banner-text').textContent();
    const tile = (name, zone = 'hand') => page.locator(`[data-zone="${zone}"] .tile[data-name="${name}"]`).first();
    const move = (name) => button(name, page.locator('.moves')).click();
    const option = (name) => button(name, page.locator('.choice')).click();
    const confirm = () => option('Confirm');
    const start = async (id, pile) => {
      await page.goto(pathToFileURL(file).href);
      await button('All drills').click();
      await page.locator(`[data-scenario="${id}"] .open`).click();
      await bar('Resolve Doomsday');
      for (const nm of pile) await page.locator(`.pool button[data-name="${nm}"]`).click();
      await button('Lock in pile').click();
    };
    const heading = () => page.locator('.check h2').textContent();
    const moreInside = async (where) => {
      await page.locator('.more-menu > summary').click();
      const box = await page.locator('.more-body').boundingBox();
      check(box && box.x >= 0 && box.x + box.width <= width && box.y >= 0, at(`${where}: More panel off screen ${JSON.stringify(box)}`));
      await page.locator('.more-menu > summary').click();
    };

    // s13, the right way.
    await start('s13', ['Street Wraith', 'Lotus Petal', ORACLE, 'Force of Will', 'Brainstorm']);
    check(await page.locator('.bar .check-btn').count() === 1, at('no outlined Check after lock-in'));
    await moreInside('s13 after lock-in (Check in the middle)');
    await tile('Ponder').click(); await move('Cast ({U})'); await bar('Resolve');
    for (const nm of ['Street Wraith', 'Lotus Petal', ORACLE]) await option(nm);
    await confirm();
    await tile('Street Wraith').click(); await move('Cycle (2 life)'); await bar('Resolve');
    await tile('Lotus Petal').click(); await move('Cast ({0})'); await bar('Resolve');
    await tile('Flow State').click(); await move('Cast ({1}{U})'); await bar('Resolve');
    await option(ORACLE); await confirm();
    await option('Force of Will'); await option('Brainstorm'); await confirm();
    await tile(ORACLE).click();
    check(await page.locator('.moves button.primary').textContent() === 'Cast (sacrifice 2 Lotus Petals)', at('s13: the Oracle has no Petal cast'));
    check(await button('Cast anyway', page.locator('.moves')).count() === 0, at('s13: Cast anyway is a main move'));
    await move('Cast (sacrifice 2 Lotus Petals)');
    await bar('Resolve'); await bar('Resolve');
    check(await banner() === 'You won.', at(`s13: banner "${await banner()}"`));
    await bar('Check');
    check(await heading() === 'You won', at(`s13: heading "${await heading()}"`));

    // s15, played wrong.
    await start('s15', [ORACLE, 'Street Wraith', 'Edge of Autumn', 'Street Wraith', 'Street Wraith']);
    await tile('Flow State').click(); await move('Cast ({1}{U})'); await bar('Resolve');
    await option(ORACLE); await confirm();
    await option('Edge of Autumn'); await option('Street Wraith'); await confirm();
    await tile(ORACLE).click(); await move('Cast (sacrifice Lotus Petal)');
    for (let i = 0; i < 3; i++) await bar('Resolve');
    check((await banner()).startsWith("You can't win from here"), at(`s15: banner "${await banner()}"`));
    check(await page.locator('.bar .coach-btn.primary').textContent() === 'Check', at('s15: Check is not the main button'));
    await moreInside('s15 lost (purple Check in the middle)');
    await bar('Check');
    check(await heading() === "You can't win from here", at(`s15: heading "${await heading()}"`));

    // s01 with Add mana: a win that skipped the rules.
    await start('s01', ['Consider', 'Street Wraith', ORACLE, 'Force of Will', 'Brainstorm']);
    check((await banner()).startsWith('Keep playing, or pass the turn.'), at(`s01: banner "${await banner()}"`));
    await bar('Pass the turn');
    check((await banner()) === 'Start your turn: untap, then draw.', at(`s01 after passing: banner "${await banner()}"`));
    await bar('Start my turn');
    await moreInside('s01 main phase');
    await page.locator('.more-menu > summary').click();
    await page.locator('[aria-label="Add U mana"]').click();
    if (await page.locator('.more-menu[open]').count()) await page.locator('.more-menu > summary').click();
    await tile('Consider').click(); await move('Cast ({U})'); await bar('Resolve'); await confirm();
    await tile('Street Wraith').click(); await move('Cycle (2 life)'); await bar('Resolve');
    await tile(ORACLE).click(); await move('Cast ({U}{U})'); await bar('Resolve'); await bar('Resolve');
    await bar('Check');
    check(await heading() === 'Won, but not by the rules', at(`s01: heading "${await heading()}"`));
    check((await page.locator('.check .overrides li').allTextContents()).join('|') === 'Added U mana.', at('s01: overrides list'));
    await page.close();
  }

  // The pile builder: Lock in stays in view, and the full pile hides the pool.
  for (const [width, height] of [[390, 844], [360, 844], [360, 640]]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    last = page;
    page.on('pageerror', (e) => problems.push(`${width}x${height}: page error: ${e.message}`));
    await page.route('https://cards.scryfall.io/**', (r) => r.abort());
    const at = (msg) => `${width}x${height}: ${msg}`;
    const lock = page.getByRole('button', { name: 'Lock in pile', exact: true });
    const inView = async () => {
      const b = await lock.boundingBox();
      return Boolean(b && b.y >= 0 && b.y + b.height <= height);
    };
    await page.goto(pathToFileURL(file).href);
    await page.getByRole('button', { name: 'All drills', exact: true }).click();
    await page.locator('[data-scenario="s13"] .open').click();
    await page.locator('.bar').getByRole('button', { name: 'Resolve Doomsday', exact: true }).click();
    check(await inView(), at('Lock in out of view at 0/5'));

    // The last chip can still be reached above the pinned row, and tapped.
    await page.locator('.sheet-inline').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    const chip = page.locator('.pool button').last();
    const [cb, rb] = [await chip.boundingBox(), await page.locator('.lock-row').boundingBox()];
    check(cb && rb && cb.y + cb.height <= rb.y + 1, at(`last chip hidden under the Lock in row ${JSON.stringify({ cb, rb })}`));
    await chip.click({ trial: true });
    await page.locator('.sheet-inline').evaluate((el) => { el.scrollTop = 0; });

    for (const nm of ['Street Wraith', 'Lotus Petal', ORACLE, 'Force of Will', 'Brainstorm']) await page.locator(`.pool button[data-name="${nm}"]`).click();
    await page.locator('.sheet-inline').evaluate((el) => { el.scrollTop = 0; });
    check(await page.locator('.pool button').count() === 0, at('pool chips still shown at 5/5'));
    check(await inView(), at('Lock in out of view at 5/5'));
    await page.close();
  }
} catch (e) {
  problems.push(`crashed: ${e.message.split('\n').slice(0, 3).join(' / ')}`);
  if (process.env.PLAY_SHOT && last) await last.screenshot({ path: process.env.PLAY_SHOT }).catch(() => {});
} finally {
  await browser.close();
}

if (problems.length) {
  console.error(`play: ${problems.length} problem(s)\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('play: ok (390, 360; builder at 390x844, 360x844, 360x640)');
