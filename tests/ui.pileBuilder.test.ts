// @vitest-environment jsdom
import { beforeEach, expect, test } from 'vitest';
import { renderPileBuilder } from '../src/ui/pileBuilder';
import { all, buttonIn, one } from './dom';
import { stateWith } from './helpers';

let host: HTMLElement;
let locked: string[] | undefined;
const FIVE = ['Brainstorm', 'Consider', 'Street Wraith', "Thassa's Oracle", 'Force of Will', 'Ponder', 'Daze'];

function build(library: string[]) {
  const s = stateWith({ library, stack: ['Doomsday'] });
  renderPileBuilder(host, s, (ids) => { locked = ids; }, []);
}
const add = (name: string) => (one(host, `.pool button[data-name="${name}"]`) as HTMLButtonElement).click();
const lockBtn = () => buttonIn(host, 'Lock in pile');

beforeEach(() => {
  document.body.innerHTML = '<section class="sheet-inline choice"><div id="h"></div></section>';
  host = document.getElementById('h')!;
  locked = undefined;
});

test('the sheet opens on the pile: no heading, no five-card hint', () => {
  build(FIVE);
  expect(all(host, 'h2')).toHaveLength(0);
  expect(host.textContent).not.toContain('Card 1 is the top');
  expect(host.textContent).not.toContain('Pick five cards');
  // The banner can sit under the sheet on a short phone, so the list says which end is the top.
  expect(one(host, 'h3').textContent).toBe('Pile 0/5, top card first');
});

test('Lock in sits in its own row, which CSS pins', () => {
  build(FIVE);
  expect(lockBtn().closest('.lock-row')).not.toBeNull();
  expect(lockBtn().disabled).toBe(true);
});

test('at 5/5 the pool collapses to the swap line; Lock in is ready', () => {
  build(FIVE);
  FIVE.slice(0, 5).forEach(add);
  expect(all(host, '.pool')).toHaveLength(0);
  expect(one(host, '.pool-full').textContent).toBe('All 5 picked. Tap ✕ on a card to swap it.');
  expect(lockBtn().disabled).toBe(false);
  lockBtn().click();
  expect(locked).toHaveLength(5);
});

test('removing a card brings the pool back', () => {
  build(FIVE);
  FIVE.slice(0, 5).forEach(add);
  (all(host, '.pile-slots li')[2]!.querySelector('button[aria-label="Remove"]') as HTMLButtonElement).click();
  expect(all(host, '.pool button').length).toBeGreaterThan(0);
  expect(all(host, '.pool-full')).toHaveLength(0);
  expect(lockBtn().disabled).toBe(true);
});

test('a small pool keeps its hint, and collapses once every card is in', () => {
  build(['Brainstorm', 'Consider', "Thassa's Oracle"]);
  expect(host.textContent).toContain('Only 3 cards left to choose from: they all go in the pile.');
  ['Brainstorm', 'Consider', "Thassa's Oracle"].forEach(add);
  expect(one(host, '.pool-full').textContent).toBe('All 3 picked. Tap ✕ on a card to swap it.');
});
