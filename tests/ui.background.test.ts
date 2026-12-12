// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import type { Background } from '../src/cards/background';
import { applyBackground } from '../src/ui/backdrop';
import { footer } from '../src/ui/home';

// What background() returns, set per test: the real one depends on whether the Card art workflow has written the file.
const current = vi.hoisted(() => ({ bg: undefined as Background | undefined }));
vi.mock('../src/cards/background', () => ({ background: () => current.bg }));

const BG = { image: 'data:image/webp;base64,AAAA', artist: 'Adrian Smith', set: 'Weatherlight' };

test('applyBackground sets --doomsday-art from the data URI, and clears it without one', () => {
  const el = document.createElement('div');
  applyBackground(el, BG);
  expect(el.style.getPropertyValue('--doomsday-art')).toBe('url("data:image/webp;base64,AAAA")');
  applyBackground(el, undefined);
  expect(el.style.getPropertyValue('--doomsday-art')).toBe('');
});

test('the footer credits the background when there is one', () => {
  current.bg = BG;
  expect(footer().textContent).toContain('Background: Doomsday by Adrian Smith (Weatherlight).');
});

test('the footer has no background credit when there is no background', () => {
  current.bg = undefined;
  expect(footer().textContent).not.toContain('Background:');
});
