import { findCard, normalizeName } from '../cards/index';
import type { CardDef } from '../cards/types';
import { expandMain, type ParseResult } from '../decklist';
import { opponentOnStart } from '../engine/opponent';
import { INTERACTION_IDS } from '../interactions';
import { hashString, mulberry32, shuffle } from '../rng';
import { emptyState, MANA_COLORS, type CardInstance, type GameState, type Zone } from '../state';
import type { BuildResult, HiddenReference, ReferenceAnswer, ScenarioTemplate } from './types';

/** Card name → copies available to Doomsday (library + graveyard), keyed by the names as they appear. */
export function poolCounts(s: GameState): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of [...s.zones.library, ...s.zones.graveyard]) m.set(c.name, (m.get(c.name) ?? 0) + 1);
  return m;
}

/** Remove `names` from the multiset `bag` (by loose name), returning the names that weren't there. */
function takeFrom(bag: string[], names: readonly string[]): { taken: string[]; missing: string[] } {
  const taken: string[] = [];
  const missing: string[] = [];
  for (const n of names) {
    const key = normalizeName(n);
    const i = bag.findIndex((b) => normalizeName(b) === key);
    if (i < 0) missing.push(n);
    else taken.push(...bag.splice(i, 1));
  }
  return { taken, missing };
}

export function buildFromTemplate(t: ScenarioTemplate, deck: ParseResult, seed?: number): BuildResult {
  const bag = expandMain(deck);
  const fixed: [Zone, { name: string; tapped?: boolean }[]][] = [
    ['stack', t.stack.map((name) => ({ name }))],
    ['battlefield', t.battlefield],
    ['hand', t.hand.map((name) => ({ name }))],
    ['graveyard', t.graveyard.map((name) => ({ name }))],
    ['exile', (t.exile ?? []).map((name) => ({ name }))],
  ];
  const missing = fixed.flatMap(([, cards]) => takeFrom(bag, cards.map((c) => c.name)).missing);
  if (missing.length) return { ok: false, missing };

  const s = emptyState();
  let n = 0;
  const make = (name: string, tapped = false): CardInstance => ({ id: `c${++n}`, name: findCard(name)?.name ?? name, tapped });
  for (const [zone, cards] of fixed) s.zones[zone] = cards.map((c) => make(c.name, c.tapped ?? false));
  s.zones.library = shuffle(bag, mulberry32(seed ?? hashString(t.id))).map((name) => make(name));

  s.life = t.life;
  s.storm = t.storm;
  // Doomsday is a sorcery: an old end-step drill becomes a pass-the-turn drill in your main phase.
  s.step = 'main';
  s.canPass = t.passTurn === true || t.step === 'oppEnd';
  s.interaction = [...t.interaction];
  s.notes = [...(t.notes ?? [])];
  for (const c of MANA_COLORS) s.mana[c] = t.mana?.[c] ?? 0;

  const references: ReferenceAnswer[] = [];
  const hidden: HiddenReference[] = [];
  const pool = [...s.zones.library, ...s.zones.graveyard].map((c) => c.name);
  for (const ref of t.references) {
    const { missing: refMissing } = takeFrom([...pool], ref.pile);
    if (refMissing.length) hidden.push({ ref, missing: refMissing });
    else references.push(ref);
  }
  s.oppHand = s.interaction.filter((i) => i !== 'none');
  s.seed = seed ?? hashString(t.id);
  opponentOnStart(s);
  return { ok: true, state: s, references, hidden };
}

// ── Validation of imported (untrusted) scenario JSON ─────────────

const isStr = (x: unknown): x is string => typeof x === 'string';
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

export function validateTemplate(
  x: unknown, extra: readonly CardDef[] = [],
): { ok: true; template: ScenarioTemplate } | { ok: false; errors: string[] } {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return { ok: false, errors: ['Not a scenario object'] };
  const o = x as Record<string, unknown>;
  const errors: string[] = [];

  const str = (k: string) => { if (!isStr(o[k]) || (o[k] as string).trim() === '') errors.push(`${k}: must be text`); };
  const cards = (k: string, xs: unknown, optional = false) => {
    if (xs === undefined && optional) return;
    if (!Array.isArray(xs)) { errors.push(`${k}: must be a list of card names`); return; }
    xs.forEach((name, i) => {
      if (!isStr(name)) errors.push(`${k}[${i}]: must be a card name`);
      else if (!findCard(name, extra)) errors.push(`${k}[${i}]: unknown card '${name}'`);
    });
  };

  str('id'); str('title'); str('brief');
  if (![1, 2, 3].includes(o.difficulty as number)) errors.push('difficulty: must be 1, 2 or 3');
  if (!Array.isArray(o.tags) || !o.tags.every(isStr)) errors.push('tags: must be a list of text');
  cards('hand', o.hand);
  cards('graveyard', o.graveyard);
  cards('stack', o.stack);
  cards('exile', o.exile, true);
  if (!Array.isArray(o.battlefield)) errors.push('battlefield: must be a list');
  else o.battlefield.forEach((p, i) => {
    const e = p as Record<string, unknown> | null;
    if (!e || typeof e !== 'object' || !isStr(e.name)) errors.push(`battlefield[${i}]: must have a name`);
    else if (!findCard(e.name, extra)) errors.push(`battlefield[${i}]: unknown card '${e.name}'`);
    else if (e.tapped !== undefined && typeof e.tapped !== 'boolean') errors.push(`battlefield[${i}].tapped: must be true or false`);
  });
  if (!isNum(o.life)) errors.push('life: must be a number');
  if (!isNum(o.storm) || (o.storm as number) < 0) errors.push('storm: must be a number, 0 or more');
  if (o.mana !== undefined) {
    const m = o.mana as Record<string, unknown> | null;
    if (!m || typeof m !== 'object') errors.push('mana: must be an object like {"U": 1}');
    else for (const [k, v] of Object.entries(m)) {
      if (!MANA_COLORS.includes(k as never)) errors.push(`mana.${k}: not a mana color`);
      else if (!isNum(v) || v < 0) errors.push(`mana.${k}: must be a number, 0 or more`);
    }
  }
  if (o.step !== 'main' && o.step !== 'oppEnd') errors.push("step: must be 'main' or 'oppEnd'");
  if (o.passTurn !== undefined && typeof o.passTurn !== 'boolean') errors.push('passTurn: must be true or false');
  if (!Array.isArray(o.interaction)) errors.push('interaction: must be a list');
  else o.interaction.forEach((v, i) => {
    if (!INTERACTION_IDS.includes(v as never)) errors.push(`interaction[${i}]: unknown interaction '${String(v)}'`);
  });
  if (o.notes !== undefined && (!Array.isArray(o.notes) || !o.notes.every(isStr))) errors.push('notes: must be a list of text');
  if (!Array.isArray(o.references)) errors.push('references: must be a list');
  else o.references.forEach((r, i) => {
    const ref = r as Record<string, unknown> | null;
    if (!ref || typeof ref !== 'object') { errors.push(`references[${i}]: must be an object`); return; }
    cards(`references[${i}].pile`, ref.pile);
    if (!isStr(ref.why)) errors.push(`references[${i}].why: must be text`);
    if (!Array.isArray(ref.line) || !ref.line.every(isStr)) errors.push(`references[${i}].line: must be a list of text`);
  });

  return errors.length ? { ok: false, errors } : { ok: true, template: o as unknown as ScenarioTemplate };
}
