// @vitest-environment jsdom
import { beforeEach, expect, test } from 'vitest';
import type { Store } from '../src/storage';
import { boot } from '../src/ui/app';
import { flagReport, issueUrl, ISSUES_URL } from '../src/ui/report';
import { buttonIn, freshDom, one } from './dom';

let root: HTMLElement;
let store: Store;
beforeEach(() => ({ root, store } = freshDom()));

const PILE = ['Consider', 'Street Wraith', "Thassa's Oracle", 'Force of Will', 'Brainstorm'];
const REFS = [{ pile: PILE, why: '', line: [] }, { pile: ['Ponder', 'Street Wraith', "Thassa's Oracle", 'Force of Will', 'Brainstorm'], why: '', line: [] }];

test('a flag report names the drill, the deck, the note, your pile and each answer', () => {
  const r = flagReport({ key: 's01', title: 'End step, untap and draw' }, 'Step 3 should be Ponder', PILE, REFS, 'Turbo Meandeck');
  expect(r.title).toBe('Flag: s01 End step, untap and draw');
  expect(r.body.split('\n')).toEqual([
    'Drill: s01 (End step, untap and draw)',
    'Deck: Turbo Meandeck',
    'What looks wrong: Step 3 should be Ponder',
    "My pile: Consider, Street Wraith, Thassa's Oracle, Force of Will, Brainstorm",
    "Answer 1: Consider, Street Wraith, Thassa's Oracle, Force of Will, Brainstorm",
    "Answer 2: Ponder, Street Wraith, Thassa's Oracle, Force of Will, Brainstorm",
    '',
    'Sent from the Report button in Doomsday Trainer.',
  ]);
});

test('a report without a note or a locked pile says so', () => {
  const r = flagReport({ key: 's01', title: 'T' }, '', undefined, [], 'My list');
  expect(r.body).toContain('What looks wrong: (no note)');
  expect(r.body).toContain('My pile: (not locked in)');
});

test('the issue link opens a new GitHub issue with the report filled in', () => {
  const url = new URL(issueUrl({ title: 'Flag: s01 T', body: 'a & b\nc' }));
  expect(`${url.origin}${url.pathname}`).toBe(ISSUES_URL);
  expect(url.searchParams.get('title')).toBe('Flag: s01 T');
  expect(url.searchParams.get('body')).toBe('a & b\nc');
});

test('once a drill is flagged, the check view offers to send the flag', () => {
  boot(root, store);
  buttonIn(root, 'All drills').click();
  (one(root, '[data-scenario="s01"] .open') as HTMLButtonElement).click();
  buttonIn(root, 'Resolve Doomsday').click();
  for (const n of PILE) (one(root, `.pool button[data-name="${n}"]`) as HTMLButtonElement).click();
  buttonIn(root, 'Lock in pile').click();
  buttonIn(root, 'Check').click();
  expect(root.querySelector('.report')).toBeNull();
  buttonIn(root, 'Flag as wrong').click();
  (one(root, 'textarea.flag-note') as HTMLTextAreaElement).value = 'Step 3 should be Ponder';
  buttonIn(root, 'Save flag').click();
  const link = one(root, '.report a') as HTMLAnchorElement;
  expect(link.textContent).toBe('Report on GitHub');
  expect(link.target).toBe('_blank');
  const body = new URL(link.href).searchParams.get('body')!;
  expect(body).toContain('What looks wrong: Step 3 should be Ponder');
  expect(body).toContain("My pile: Consider, Street Wraith, Thassa's Oracle, Force of Will, Brainstorm");
  expect(buttonIn(one(root, '.report'), 'Copy report')).toBeTruthy();
});
