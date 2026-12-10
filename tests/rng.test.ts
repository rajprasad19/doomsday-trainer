import { expect, test } from 'vitest';
import { hashString, mulberry32, pick, shuffle } from '../src/rng';

test('rng is deterministic per seed', () => {
  const a = mulberry32(42), b = mulberry32(42), c = mulberry32(43);
  const xs = [a(), a(), a()];
  expect([b(), b(), b()]).toEqual(xs);
  expect(c()).not.toBe(xs[0]);
  for (const x of xs) expect(x >= 0 && x < 1).toBe(true);
});

test('shuffle is a permutation and leaves input alone', () => {
  const xs = Array.from({ length: 30 }, (_, i) => i);
  const out = shuffle(xs, mulberry32(7));
  expect([...out].sort((p, q) => p - q)).toEqual(xs);
  expect(out).not.toEqual(xs);
  expect(xs[0]).toBe(0);
});

test('pick returns an element', () => {
  expect(['a', 'b', 'c']).toContain(pick(['a', 'b', 'c'], mulberry32(1)));
});

test('hashString is stable and differs by input', () => {
  expect(hashString('s01')).toBe(hashString('s01'));
  expect(hashString('s01')).not.toBe(hashString('s02'));
});
