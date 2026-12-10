// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { openCardSheet } from '../src/ui/cardSheet';

const IMAGE = 'https://cards.scryfall.io/normal/front/i/s/island.jpg';
vi.mock('../src/cards/art', () => ({
  artFor: (name: string) => (name === 'Island' ? { art: 'data:image/webp;base64,AA', artist: 'An Artist', image: IMAGE } : undefined),
}));

const sheet = () => document.querySelector('.sheet') as HTMLElement;
afterEach(() => document.body.replaceChildren());

test('the panel shows the whole card and its artist', () => {
  openCardSheet('Island', { extra: [] });
  const img = sheet().querySelector('img.card-image') as HTMLImageElement;
  expect(img.getAttribute('src')).toBe(IMAGE);
  expect(img.getAttribute('alt')).toBe('Island');
  expect(img.getAttribute('loading')).toBe('lazy');
  const credit = sheet().querySelector('p.card-credit')!;
  expect(credit.textContent).toBe('Illustrated by An Artist');
  const order = [...sheet().querySelectorAll('img.card-image, p.card-credit, .card-text')].map((e) => e.classList[0]);
  expect(order).toEqual(['card-image', 'card-credit', 'card-text']);
});

test('a card image that fails to load leaves the panel as today', () => {
  openCardSheet('Island', { extra: [] });
  sheet().querySelector('img.card-image')!.dispatchEvent(new Event('error'));
  expect(sheet().querySelector('img.card-image')).toBeNull();
  expect(sheet().querySelector('.card-credit')).toBeNull();
  expect(sheet().querySelector('.card-text')).not.toBeNull();
});

test('no art, no image', () => {
  openCardSheet('Doomsday', { extra: [] });
  expect(sheet().querySelector('img')).toBeNull();
  expect(sheet().querySelector('.card-credit')).toBeNull();
});
