import { expect, test } from 'vitest';
import { findCard, normalizeName } from '../src/cards/index';
import type { CardDef } from '../src/cards/types';

test('normalizeName ignores case, punctuation, accents, extra spaces', () => {
  expect(normalizeName("  THASSA'S   oracle ")).toBe(normalizeName("Thassa's Oracle"));
  expect(normalizeName("Lim-Dûl's Vault")).toBe(normalizeName('lim duls vault'));
});

test('normalizeName keeps only the front face of split / double-faced names', () => {
  expect(normalizeName('Fire // Ice')).toBe(normalizeName('Fire'));
});

test('findCard resolves loose spellings and returns undefined for unknown', () => {
  expect(findCard('thassas oracle')?.name).toBe("Thassa's Oracle");
  expect(findCard('Not A Card')).toBeUndefined();
});

test('findCard consults extra (user-defined) cards', () => {
  const extra: CardDef[] = [{ name: 'Homebrew', cost: '', mv: 0, types: ['Land'], text: '', tags: [] }];
  expect(findCard('homebrew', extra)?.name).toBe('Homebrew');
});
