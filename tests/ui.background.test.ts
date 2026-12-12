// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { applyBackground } from '../src/ui/backdrop';
import { footer } from '../src/ui/home';

const BG = { image: 'data:image/webp;base64,AAAA', artist: 'Adrian Smith', set: 'Weatherlight' };

test('applyBackground sets --doomsday-art from the data URI, and clears it without one', () => {
  const el = document.createElement('div');
  applyBackground(el, BG);
  expect(el.style.getPropertyValue('--doomsday-art')).toBe('url("data:image/webp;base64,AAAA")');
  applyBackground(el, undefined);
  expect(el.style.getPropertyValue('--doomsday-art')).toBe('');
});

test('the footer credits the background only when there is one', () => {
  expect(footer(BG).textContent).toContain('Background: Doomsday by Adrian Smith (Weatherlight).');
  expect(footer(undefined).textContent).not.toContain('Background:');
});
