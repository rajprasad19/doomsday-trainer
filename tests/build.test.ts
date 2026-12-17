import { describe, expect, test } from 'vitest';
import { parseDecklist } from '../src/decklist';
import { DEFAULT_LIST_TEXT } from '../src/defaultList';
import { buildFromTemplate, poolCounts, validateTemplate } from '../src/scenarios/build';
import type { ScenarioTemplate } from '../src/scenarios/types';
import { castCheck } from '../src/engine/play';

const deck = parseDecklist(DEFAULT_LIST_TEXT);

function tmpl(patch: Partial<ScenarioTemplate> = {}): ScenarioTemplate {
  return {
    id: 'x1', title: 'Test', difficulty: 1, tags: [], brief: 'Test spot',
    hand: ["Thassa's Oracle", 'Consider'],
    battlefield: [{ name: 'Underground Sea', tapped: true }, { name: 'Island' }],
    graveyard: ['Dark Ritual'], stack: ['Doomsday'],
    life: 14, storm: 2, mana: { U: 1 }, step: 'main', interaction: ['daze'], notes: ['They have one card'],
    references: [{ pile: ['Street Wraith', 'Edge of Autumn', 'Force of Will', 'Brainstorm', 'Ponder'], why: 'w', line: ['1. x'] }],
    ...patch,
  };
}

describe('buildFromTemplate', () => {
  test('a drill that can\'t pass gives no right to pass', () => {
    const r = buildFromTemplate(tmpl(), deck);
    if (!r.ok) throw new Error('expected ok');
    expect(r.state.canPass ?? false).toBe(false);
  });

  test('an old end-step template is read as your main phase with the right to pass', () => {
    const r = buildFromTemplate(tmpl({ step: 'oppEnd' }), deck);
    if (!r.ok) throw new Error('expected ok');
    expect(r.state).toMatchObject({ step: 'main', canPass: true });
  });

  test('an imported end-step drill with Doomsday in hand can cast it', () => {
    const v = validateTemplate(JSON.parse(JSON.stringify(tmpl({
      step: 'oppEnd', hand: ['Doomsday'], stack: [], graveyard: [],
      battlefield: [{ name: 'Underground Sea' }, { name: 'Underground Sea' }, { name: 'Underground Sea' }],
    }))));
    if (!v.ok) throw new Error(v.errors.join('; '));
    const r = buildFromTemplate(v.template, deck);
    if (!r.ok) throw new Error('expected ok');
    expect(castCheck(r.state, r.state.zones.hand[0]!.id).ok).toBe(true);
  });

  test('validation accepts a boolean passTurn and refuses anything else', () => {
    expect(validateTemplate(JSON.parse(JSON.stringify(tmpl({ passTurn: true })))).ok).toBe(true);
    const bad = validateTemplate({ ...JSON.parse(JSON.stringify(tmpl())), passTurn: 'yes' });
    expect(bad.ok ? [] : bad.errors).toContain('passTurn: must be true or false');
  });

  test('library is list minus fixed cards', () => {
    const r = buildFromTemplate(tmpl(), deck);
    if (!r.ok) throw new Error('expected ok');
    const z = r.state.zones;
    expect(z.hand.map((c) => c.name)).toEqual(["Thassa's Oracle", 'Consider']);
    expect(z.stack.map((c) => c.name)).toEqual(['Doomsday']);
    expect(z.library).toHaveLength(60 - 2 - 2 - 1 - 1);
    expect(z.library.filter((c) => c.name === 'Doomsday')).toHaveLength(3);
    expect(z.library.filter((c) => c.name === "Thassa's Oracle")).toHaveLength(1);
    expect(z.battlefield.map((c) => [c.name, c.tapped])).toEqual([['Underground Sea', true], ['Island', false]]);
    const ids = Object.values(z).flat().map((c) => c.id);
    expect(new Set(ids).size).toBe(60);
  });

  test('builds counters, step, interaction', () => {
    const r = buildFromTemplate(tmpl({ passTurn: true }), deck);
    if (!r.ok) throw new Error('expected ok');
    expect(r.state).toMatchObject({ life: 14, storm: 2, step: 'main', canPass: true, interaction: ['daze'], notes: ['They have one card'], pileLocked: false });
    expect(r.state.mana).toEqual({ W: 0, U: 1, B: 0, R: 0, G: 0, C: 0 });
  });

  test('missing fixed card → ok:false listing each missing copy', () => {
    const r = buildFromTemplate(tmpl({ hand: ['Gitaxian Probe', 'Gitaxian Probe', 'Lotus Petal'] }), deck);
    expect(r).toEqual({ ok: false, missing: ['Gitaxian Probe', 'Gitaxian Probe'] });
  });

  test('reference needing a card absent from the list is hidden with missing name', () => {
    const ref = { pile: ['Gitaxian Probe', 'Street Wraith', 'Ponder', 'Brainstorm', 'Daze'], why: 'w', line: ['1'] };
    const r = buildFromTemplate(tmpl({ references: [ref] }), deck);
    if (!r.ok) throw new Error('expected ok');
    expect(r.references).toEqual([]);
    expect(r.hidden).toEqual([{ ref, missing: ['Gitaxian Probe'] }]);
  });

  test("reference needing 2 Lion's Eye Diamond when list has 1 is hidden", () => {
    const ref = { pile: ["Lion's Eye Diamond", "Lion's Eye Diamond", 'Ponder', 'Brainstorm', 'Daze'], why: 'w', line: ['1'] };
    const r = buildFromTemplate(tmpl({ references: [ref] }), deck);
    if (!r.ok) throw new Error('expected ok');
    expect(r.hidden[0]?.missing).toEqual(["Lion's Eye Diamond"]);
  });

  test('reference using a graveyard card counts it as available', () => {
    // all four Dark Rituals: one in the graveyard, three in the library
    const ref = { pile: ['Dark Ritual', 'Dark Ritual', 'Dark Ritual', 'Dark Ritual', 'Ponder'], why: 'w', line: ['1'] };
    const r = buildFromTemplate(tmpl({ references: [ref] }), deck);
    if (!r.ok) throw new Error('expected ok');
    expect(r.references).toEqual([ref]);
    expect(poolCounts(r.state).get('Dark Ritual')).toBe(4);
  });

  test('same seed → same library order; default seed comes from the id', () => {
    const a = buildFromTemplate(tmpl(), deck), b = buildFromTemplate(tmpl(), deck), c = buildFromTemplate(tmpl(), deck, 99);
    if (!a.ok || !b.ok || !c.ok) throw new Error('expected ok');
    expect(b.state.zones.library.map((x) => x.name)).toEqual(a.state.zones.library.map((x) => x.name));
    expect(c.state.zones.library.map((x) => x.name)).not.toEqual(a.state.zones.library.map((x) => x.name));
  });

  test('works with a list that has unknown cards', () => {
    const custom = parseDecklist('4 Doomsday\n4 Homebrew Cantrip\n52 Island');
    const r = buildFromTemplate(tmpl({ hand: [], battlefield: [], graveyard: [], references: [] }), custom);
    if (!r.ok) throw new Error('expected ok');
    expect(r.state.zones.library.filter((c) => c.name === 'Homebrew Cantrip')).toHaveLength(4);
  });
});

describe('validateTemplate', () => {
  test('accepts a starter-shaped object', () => {
    expect(validateTemplate(JSON.parse(JSON.stringify(tmpl())))).toEqual({ ok: true, template: tmpl() });
  });

  test('rejects unknown card names and wrong types with paths', () => {
    const bad = { ...tmpl(), hand: ['Thasas Oracle'], life: '20', step: 'upkeep', interaction: ['force', 'wish'] };
    const r = validateTemplate(bad);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toEqual(expect.arrayContaining([
      "hand[0]: unknown card 'Thasas Oracle'",
      'life: must be a number',
      "step: must be 'main' or 'oppEnd'",
      "interaction[1]: unknown interaction 'wish'",
    ]));
  });

  test('rejects non-objects and a missing id', () => {
    expect(validateTemplate(null)).toEqual({ ok: false, errors: ['Not a scenario object'] });
    const r = validateTemplate({ ...tmpl(), id: '' });
    expect(r.ok).toBe(false);
  });

  test('accepts user-defined card names when passed', () => {
    const t = tmpl({ hand: ['Homebrew'] });
    expect(validateTemplate(t, [{ name: 'Homebrew', cost: '', mv: 0, types: ['Land'], text: '', tags: [] }]).ok).toBe(true);
  });
});
