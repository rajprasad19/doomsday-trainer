// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { fitNames } from '../src/ui/fitNames';

// jsdom has no layout, so each name gets a fake one: its text is `natural` px wide at full size,
// shrinks with --name-scale, and wraps inside words only when it has the name-wrap class.
function name(natural: number, room = 52): HTMLElement {
  const el = document.createElement('span');
  el.className = 'tile-name';
  const scale = () => Number(el.style.getPropertyValue('--name-scale') || 1);
  Object.defineProperty(el, 'clientWidth', { get: () => room });
  Object.defineProperty(el, 'scrollWidth', { get: () => (el.classList.contains('name-wrap') ? room : Math.max(room, natural * scale())) });
  const box = document.createElement('div');
  box.append(el);
  return el;
}

test('a name that fits is left at full size', () => {
  const el = name(50);
  fitNames(el.parentElement!);
  expect(el.style.getPropertyValue('--name-scale')).toBe('');
  expect(el.classList.contains('name-wrap')).toBe(false);
});

test('a name that sticks out shrinks until it fits', () => {
  const el = name(60);
  fitNames(el.parentElement!);
  const scale = Number(el.style.getPropertyValue('--name-scale'));
  expect(scale).toBeLessThan(1);
  expect(60 * scale).toBeLessThanOrEqual(52);
  expect(scale).toBeGreaterThanOrEqual(0.85);
  expect(el.classList.contains('name-wrap')).toBe(false);
});

test('a name too long even at 75% stops shrinking and may wrap inside a word', () => {
  const el = name(80);
  fitNames(el.parentElement!);
  expect(el.style.getPropertyValue('--name-scale')).toBe('0.75');
  expect(el.classList.contains('name-wrap')).toBe(true);
});

test('fitting again starts from full size', () => {
  const el = name(40);
  el.style.setProperty('--name-scale', '0.75');
  el.classList.add('name-wrap');
  fitNames(el.parentElement!);
  expect(el.style.getPropertyValue('--name-scale')).toBe('');
  expect(el.classList.contains('name-wrap')).toBe(false);
});
