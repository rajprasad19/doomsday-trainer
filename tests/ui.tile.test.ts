// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { tile } from '../src/ui/tile';

const ISLAND_ART = 'data:image/webp;base64,SVNMQU5E';
vi.mock('../src/cards/art', () => ({
  artFor: (name: string) => (name === 'Island' ? { art: ISLAND_ART, artist: 'An Artist', image: 'https://cards.scryfall.io/island.jpg' } : undefined),
}));

const make = (name: string, more: object = {}) => tile({ id: 'x', name, tapped: false, ...more }, { onTap: () => {}, extra: [] });

test('a card with art shows it, with its name on a bar', () => {
  const t = make('Island');
  expect(t.classList.contains('has-art')).toBe(true);
  const img = t.querySelector('img.tile-art') as HTMLImageElement;
  expect(img.getAttribute('src')).toBe(ISLAND_ART);
  expect(img.getAttribute('alt')).toBe('');
  expect(img.getAttribute('draggable')).toBe('false');
  expect(t.querySelector('.tile-name')!.textContent).toBe('Island');
  expect(t.querySelector('.tile-type')).toBeNull();
  expect(t.getAttribute('aria-label')).toBe('Island');
  expect(make('Island', { tapped: true }).getAttribute('aria-label')).toBe('Island, tapped');
});

test('a card without art keeps its text tile', () => {
  const t = make('Doomsday');
  expect(t.classList.contains('has-art')).toBe(false);
  expect(t.querySelector('img')).toBeNull();
  expect(t.querySelector('.tile-type')!.textContent).toBe('Instant');
});

test('triggers and opponent items get no art', () => {
  expect(make('Island trigger', { kind: 'trigger' }).querySelector('img')).toBeNull();
  expect(make('Island', { kind: 'opponent' }).querySelector('img')).toBeNull();
  expect(make('Island', { kind: 'trigger' }).classList.contains('has-art')).toBe(false);
});

test('the longest card names get a soft hyphen at a syllable; the label keeps the real name', () => {
  const t = make('Necrodominance');
  expect(t.querySelector('.tile-name')!.textContent).toBe('Necro­dominance');
  expect(t.getAttribute('aria-label')).toBe('Necrodominance');
  expect(t.getAttribute('data-name')).toBe('Necrodominance');
  expect(make('Manamorphose').querySelector('.tile-name')!.textContent).toBe('Mana­morphose');
  expect(make('Brainstorm').querySelector('.tile-name')!.textContent).toBe('Brainstorm');
});
