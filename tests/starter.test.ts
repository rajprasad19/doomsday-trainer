import { describe, expect, test } from 'vitest';
import { pileRequirement } from '../src/actions';
import { parseDecklist } from '../src/decklist';
import { DEFAULT_LIST_TEXT } from '../src/defaultList';
import { buildFromTemplate, validateTemplate } from '../src/scenarios/build';
import { STARTER_SCENARIOS } from '../src/scenarios/starter';

const deck = parseDecklist(DEFAULT_LIST_TEXT);

test('12 scenarios with unique ids s01…s12', () => {
  expect(STARTER_SCENARIOS.map((s) => s.id)).toEqual(Array.from({ length: 12 }, (_, i) => `s${String(i + 1).padStart(2, '0')}`));
});

describe.each(STARTER_SCENARIOS.map((s) => [s.id, s] as const))('%s', (_id, s) => {
  test('passes validateTemplate', () => {
    const r = validateTemplate(JSON.parse(JSON.stringify(s)));
    expect(r.ok ? [] : r.errors).toEqual([]);
  });

  test('builds ok against the default list with zero hidden references', () => {
    const r = buildFromTemplate(s, deck);
    if (!r.ok) throw new Error(`missing ${r.missing.join(', ')}`);
    expect(r.hidden).toEqual([]);
    expect(r.references).toHaveLength(s.references.length);
  });

  test('each reference pile length equals pileRequirement after Doomsday', () => {
    const r = buildFromTemplate(s, deck);
    if (!r.ok) throw new Error('expected ok');
    for (const ref of s.references) expect(ref.pile).toHaveLength(pileRequirement(r.state));
  });

  test('has a reference with a line and a why', () => {
    expect(s.references.length).toBeGreaterThan(0);
    for (const ref of s.references) {
      expect(ref.why.trim()).not.toBe('');
      expect(ref.line.length).toBeGreaterThan(2);
    }
  });

  test('Doomsday is on the stack', () => {
    expect(s.stack).toContain('Doomsday');
  });
});
