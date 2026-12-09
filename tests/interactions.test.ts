import { expect, test } from 'vitest';
import { INTERACTIONS } from '../src/interactions';

test('removal interaction explains perfect piles', () => {
  expect(INTERACTIONS.removal.label).toBe('Instant removal');
  expect(INTERACTIONS.removal.text).toMatch(/0 cards/);
});
