import { describe, expect, test } from 'vitest';
import { pileRequirement } from '../src/actions';
import { parseDecklist } from '../src/decklist';
import { DEFAULT_LIST_TEXT } from '../src/defaultList';
import { buildFromTemplate, validateTemplate } from '../src/scenarios/build';
import { STARTER_SCENARIOS } from '../src/scenarios/starter';

const deck = parseDecklist(DEFAULT_LIST_TEXT);
// The default list has no Pact of Negation, so s09's second answer is hidden, as for any list without it.
const HIDDEN_WITH_DEFAULT_LIST: Record<string, string[][]> = { s09: [['Pact of Negation']] };

test('13 scenarios with unique ids s01…s13', () => {
  expect(STARTER_SCENARIOS.map((s) => s.id)).toEqual(Array.from({ length: 13 }, (_, i) => `s${String(i + 1).padStart(2, '0')}`));
});

describe.each(STARTER_SCENARIOS.map((s) => [s.id, s] as const))('%s', (_id, s) => {
  test('passes validateTemplate', () => {
    const r = validateTemplate(JSON.parse(JSON.stringify(s)));
    expect(r.ok ? [] : r.errors).toEqual([]);
  });

  test('builds ok against the default list, hiding only the answers it lacks cards for', () => {
    const r = buildFromTemplate(s, deck);
    if (!r.ok) throw new Error(`missing ${r.missing.join(', ')}`);
    const hidden = HIDDEN_WITH_DEFAULT_LIST[s.id] ?? [];
    expect(r.hidden.map((h) => h.missing)).toEqual(hidden);
    expect(r.references).toHaveLength(s.references.length - hidden.length);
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
