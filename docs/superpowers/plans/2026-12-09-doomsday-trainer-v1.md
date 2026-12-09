# Doomsday Trainer v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A single-page Legacy Doomsday trainer: decklists, hand-written and random pile drills, a free-move sandbox to play piles out, reference answers, self-grading.

**Architecture:** Typed data (cards, decklists, scenario templates) feeds pure functions that build a serializable `GameState`; every change goes through a pure reducer with a history stack for undo. A vanilla-TS DOM UI renders state and dispatches actions. Vite bundles everything into one `dist/index.html`.

**Tech Stack:** TypeScript 7.0.2 (strict), Vite 8.4.2, vite-plugin-singlefile 2.3.4, Vitest 5.1.2, Playwright (pre-installed) for one smoke test. No runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-09-doomsday-trainer-design.md`

## Global Constraints

- Node ≥ 20. `"type": "module"`. TypeScript `strict: true`, `noUncheckedIndexedAccess: true`.
- No runtime dependencies; dev dependencies only: `typescript`, `vite`, `vite-plugin-singlefile`, `vitest`.
- Output is one self-contained `dist/index.html`: no fetches, no remote scripts, fonts, or images (the artifact page's CSP blocks them).
- Card text is current Oracle wording. Doomsday and Thassa's Oracle text verbatim as in Task 2.
- Phone-first: every control is tappable (no drag-only), min 44px targets, 16px inputs, nothing overflows a 360px-wide screen.
- No `alert`/`confirm`/`prompt`/downloads (sandboxed frame). Use in-page dialogs; exports are a Copy button (`navigator.clipboard.writeText` from a click handler, with a selectable textarea fallback).
- Anything from storage or user input is rendered with `textContent` or escaped; never as HTML.
- localStorage keys start with `dt.v1.`; every access in try/catch; the app works with storage missing.
- Routes are plain hashes only: `#home` (default), `#lists`, `#drill`.
- Page `<title>Doomsday Trainer</title>` followed by `<meta name="claude:search" content="...">`.
- Commit messages end with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01FnLszG93i8s8WYkwqtb1yo
  ```

## Review Focus

1. **Real-world decklist exports**: Arena format (`Deck`/`Sideboard` headers, `(SET) 123` suffixes), `SB:` line prefixes, `4x Name`, Windows line endings, split cards (`Fire // Ice`), accents (`Lim-Dûl's Vault`). Expected: parsed like the plain form. Tests in Task 3.
2. **Pool smaller than five**: Doomsday with fewer than five cards in library + graveyard. Expected: the pile needs exactly `min(5, pool)` cards, and lock-in still works. Test in Task 4.
3. **Duplicate copies**: a pile or reference with two copies of a card; the list runs only one. Expected: counted as a multiset; the reference is hidden with the missing card named. Tests in Tasks 4 and 5.
4. **Storage broken or stale**: localStorage throws, holds corrupt JSON, or the active list id points to a deleted list. Expected: the app loads with the default list and empty grades. Test in Task 8.
5. **Undo across lock-in**: undo right after locking the pile. Expected: library, graveyard, exile, life and the Doomsday card all return to their pre-lock state. Test in Task 4.

---

## File Structure

```
package.json  tsconfig.json  vite.config.ts  index.html  .gitignore  README.md
.github/workflows/ci.yml
src/
  cards/types.ts        CardDef, CardType, CardTag, ManaColor
  cards/data.ts         CARD_DATA: CardDef[] (≈150 cards)
  cards/index.ts        normalizeName, findCard, cardIndex
  decklist.ts           parseDecklist, formatDecklist, expandMain
  defaultList.ts        DEFAULT_LIST_TEXT, DEFAULT_LIST_ID
  interactions.ts       INTERACTIONS
  state.ts              GameState, CardInstance, Zone, Step, ManaPool, emptyState
  actions.ts            Action, reduce, pileRequirement
  history.ts            History, initHistory, applyAction, undo, resetHistory
  rng.ts                mulberry32, shuffle, pick
  mana.ts               blackManaAvailable
  scenarios/types.ts    ScenarioTemplate, ReferenceAnswer, BuildResult
  scenarios/build.ts    buildFromTemplate, validateTemplate, poolCounts
  scenarios/random.ts   dealRandomSpot, SpotOptions
  scenarios/starter.ts  STARTER_SCENARIOS (12)
  storage.ts            Store, createStore
  ui/dom.ts             h(), clear(), copyText()
  ui/app.ts             boot, router, AppState
  ui/home.ts            renderHome
  ui/lists.ts           renderLists
  ui/drill.ts           renderDrill
  ui/pileBuilder.ts     renderPileBuilder
  ui/cardSheet.ts       openCardSheet
  ui/styles.css
  main.ts               entry: boot(document.getElementById('app')!)
tests/*.test.ts
e2e/smoke.mjs
```

---

### Task 1: Scaffold, card types and name lookup

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `.github/workflows/ci.yml`, `README.md`, `src/cards/types.ts`, `src/cards/index.ts`, `src/cards/data.ts` (two cards for now: Doomsday, Thassa's Oracle), `src/main.ts` (renders "Doomsday Trainer" text)
- Test: `tests/cards.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type ManaColor = 'W'|'U'|'B'|'R'|'G'|'C';
  type CardType = 'Land'|'Creature'|'Instant'|'Sorcery'|'Artifact'|'Enchantment'|'Planeswalker';
  type CardTag = 'cantrip'|'mana'|'wincon'|'free'|'protection'|'tutor'|'interaction'|'land';
  interface CardDef {
    name: string; cost: string;          // "{B}{B}{B}", "" for lands
    mv: number; types: CardType[]; subtypes?: string;
    pt?: string;                          // "1/3"
    text: string;                         // Oracle text
    tags: CardTag[];
    produces?: ManaColor[];               // lands and mana sources
    effect?: undefined;                   // reserved for v3, always undefined in v1
  }
  function normalizeName(s: string): string;
  function findCard(name: string, extra?: CardDef[]): CardDef | undefined;
  ```
- `package.json` scripts: `dev` (vite), `build` (vite build), `test` (vitest run), `typecheck` (tsc --noEmit), `e2e` (node e2e/smoke.mjs).
- `ci.yml`: on push and pull_request, Node 22, `npm ci`, `npm run typecheck`, `npm test`, `npm run build`.

- [ ] **Step 1: Write the failing tests**

```ts
test('normalizeName ignores case, punctuation, accents, extra spaces', () => {
  expect(normalizeName("  THASSA'S   oracle ")).toBe(normalizeName("Thassa's Oracle"));
  expect(normalizeName('Lim-Dûl\'s Vault')).toBe(normalizeName('lim duls vault'));
});
test('normalizeName keeps only the front face of split / double-faced names', () => {
  expect(normalizeName('Fire // Ice')).toBe(normalizeName('Fire'));
});
test('findCard resolves loose spellings and returns undefined for unknown', () => {
  expect(findCard('thassas oracle')?.name).toBe("Thassa's Oracle");
  expect(findCard('Not A Card')).toBeUndefined();
});
test('findCard consults extra (user-defined) cards', () => {
  const extra = [{ name: 'Homebrew', cost: '', mv: 0, types: ['Land'], text: '', tags: [] }] as CardDef[];
  expect(findCard('homebrew', extra)?.name).toBe('Homebrew');
});
```

- [ ] **Step 2: `npm install` (pinned versions above), run `npx vitest run tests/cards.test.ts`.** Expected: FAIL, functions not defined.
- [ ] **Step 3: Implement `normalizeName` and `findCard` in `src/cards/index.ts`.** `normalizeName`: take text before `//`, NFD and strip diacritics, lowercase, replace non-alphanumerics with spaces, drop apostrophes before that (so `thassa's` → `thassas`), collapse spaces, trim. Build a `Map<string, CardDef>` index once.
- [ ] **Step 4: Run `npm test && npm run typecheck && npm run build`.** Expected: tests pass, no type errors, `dist/index.html` exists with no `<script src=` pointing off-page.
- [ ] **Step 5: README** (what it is, `npm install`, `npm run dev`, `npm test`, `npm run build`, how to publish). **Commit** `chore: scaffold project, card lookup`.

---

### Task 2: Card data (≈150 cards)

**Files:**
- Modify: `src/cards/data.ts`
- Test: `tests/cardData.test.ts`

**Interfaces:**
- Produces: `CARD_DATA: CardDef[]`.

Required cards:
- **Every card in the default list (Task 3)** and every card any starter scenario names (Task 7). Tests enforce this.
- **Doomsday flex/sideboard:** Personal Tutor, Beseech the Mirror, Sleight of Hand, Preordain, Gitaxian Probe (banned; text only), Edge of Autumn, Street Wraith, Lion's Eye Diamond, Lotus Petal, Dark Ritual, Cabal Ritual, Spell Pierce, Flusterstorm, Pyroblast, Hydroblast, Duress, Thoughtseize, Cavern of Souls, Murktide Regent, Voice of Victory, Brazen Borrower, Tormod's Crypt, Jace, Wielder of Mysteries, Necrodominance, Tendrils of Agony, Defense Grid, Silence, Orim's Chant, Grief, Unearth, Badlands, Volcanic Island, Tropical Island, Bayou, Scrubland, Tundra, Bloodstained Mire, Verdant Catacombs, Marsh Flats, Wooded Foothills, Arid Mesa, Flooded Strand, Scalding Tarn, Misty Rainforest, Polluted Delta, Underground Sea, Island, Swamp, Mountain, Forest, Plains.
- **Common Legacy interaction the scenarios reference:** Force of Will, Force of Negation, Daze, Stifle, Surgical Extraction, Mindbreak Trap, Counterspell, Mana Leak, Spell Snare, Swords to Plowshares, Fatal Push, Lightning Bolt, Red Elemental Blast, Mental Misstep, Wasteland, Thalia, Guardian of Thraben, Chalice of the Void, Deafening Silence, Archon of Emeria, Drannith Magistrate, Grafdigger's Cage, Leyline of the Void, Endurance, Orcish Bowmasters, Ragavan, Nimble Pilferer, Delver of Secrets, Dauthi Voidwalker, Hullbreacher, Narset, Parter of Veils, Teferi, Time Raveler, Sanctifier en-Vec, Null Rod, Collector Ouphe.
- Drop any card whose current Oracle wording isn't known with confidence; mark that in the commit message rather than guessing.

- [ ] **Step 1: Write the failing tests**

```ts
test('Doomsday text is verbatim', () => {
  expect(findCard('Doomsday')).toMatchObject({ cost: '{B}{B}{B}', types: ['Instant'],
    text: 'Search your library and graveyard for five cards and exile the rest. Put the chosen cards on top of your library in any order. You lose half your life, rounded up.' });
});
test("Thassa's Oracle text is verbatim", () => {
  expect(findCard("Thassa's Oracle")).toMatchObject({ cost: '{U}{U}', pt: '1/3',
    text: 'When this creature enters, look at the top X cards of your library, where X is your devotion to blue. Put up to one of them on top of your library and the rest on the bottom of your library in a random order. If X is greater than or equal to the number of cards in your library, you win the game. (Each {U} in the mana costs of permanents you control counts toward your devotion to blue.)' });
});
test('names are unique after normalization', () => {
  expect(new Set(CARD_DATA.map(c => normalizeName(c.name))).size).toBe(CARD_DATA.length);
});
test('every land and mana source declares produces', () => {
  for (const c of CARD_DATA) if (c.types.includes('Land') && !/Fetch|search your library for/i.test(c.text)) expect(c.produces?.length).toBeGreaterThan(0);
  for (const n of ['Lotus Petal', "Lion's Eye Diamond", 'Dark Ritual']) expect(findCard(n)?.produces).toBeDefined();
});
test('mv matches cost', () => {
  // {N} counts N, every other symbol ({B}, {U/P}, {W/U}) counts 1, {X} counts 0
  for (const c of CARD_DATA) expect(manaValueOf(c.cost)).toBe(c.mv); // manaValueOf is a test helper
});
test('at least 140 cards', () => expect(CARD_DATA.length).toBeGreaterThanOrEqual(140));
```

- [ ] **Step 2: Run `npx vitest run tests/cardData.test.ts`.** Expected: FAIL.
- [ ] **Step 3: Write `CARD_DATA`.** One object per card. Fetch lands have no `produces`. Dark Ritual `produces: ['B']` with tag `mana`; Lotus Petal and LED `produces: ['W','U','B','R','G']`. Tags: cantrips `cantrip`; Street Wraith, Edge of Autumn, LED, Lotus Petal, Force of Will, Daze `free`; Thassa's Oracle, Jace, Tendrils `wincon`.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: bundled card data`.

---

### Task 3: Decklist parsing and the default list

**Files:**
- Create: `src/decklist.ts`, `src/defaultList.ts`
- Test: `tests/decklist.test.ts`

**Interfaces:**
- Consumes: `findCard`, `normalizeName`, `CardDef`.
- Produces:
  ```ts
  interface DeckEntry { count: number; name: string; known: boolean } // canonical name if known
  interface ParseIssue { line: number; text: string; message: string }
  interface ParseResult { main: DeckEntry[]; side: DeckEntry[]; errors: ParseIssue[];
    warnings: string[]; unknown: string[]; suggestions: Record<string, string> }
  interface DeckList { id: string; name: string; text: string; customCards: CardDef[] }
  function parseDecklist(text: string, extra?: CardDef[]): ParseResult;
  function formatDecklist(r: Pick<ParseResult,'main'|'side'>): string; // "4 Name" lines, blank line, "Sideboard", side lines
  function expandMain(r: ParseResult): string[];                       // names repeated by count
  const DEFAULT_LIST_ID = 'default';
  const DEFAULT_LIST_TEXT: string;
  ```

Parsing rules:
- Entry line: `^(\d+)x?\s+(.+?)(\s+\([A-Z0-9]{2,6}\)\s+\S+)?$`. `SB:` prefix → sideboard.
- Headers (case-insensitive, optional trailing colon): `Deck`, `Main`, `Maindeck`, `Commander` (→ error "not a Legacy list"), `Sideboard`. Lines starting with `//` or `#` are comments.
- With no `Sideboard` header in the text, the first blank line after at least one main entry switches to sideboard (MTGO export). With a header, blank lines are ignored.
- Duplicate names in one section merge counts.
- Unknown name → `known: false`, listed in `unknown`; if a known card is within Levenshtein distance ≤ 2 of the normalized name, put it in `suggestions[typed] = canonical`.
- Warnings (non-blocking): main ≠ 60 cards (`"Main deck has 59 cards (Legacy needs at least 60)"`, also above 60 is allowed silently); more than 4 copies of a non-basic.
- Error: unparseable line → `ParseIssue` with `"Couldn't read this line"`.

Default list (main 60, side 15):
```
4 Doomsday
2 Thassa's Oracle
4 Dark Ritual
4 Brainstorm
4 Ponder
3 Consider
4 Force of Will
4 Daze
3 Thoughtseize
4 Lotus Petal
1 Lion's Eye Diamond
2 Street Wraith
1 Edge of Autumn
2 Personal Tutor
4 Underground Sea
4 Polluted Delta
3 Misty Rainforest
2 Flooded Strand
2 Island
1 Swamp

Sideboard
2 Voice of Victory
2 Murktide Regent
2 Flusterstorm
2 Spell Pierce
2 Duress
2 Brazen Borrower
2 Tormod's Crypt
1 Silence
```
Show it in the app as "A typical 2026 list. Paste your own to replace it."

- [ ] **Step 1: Write the failing tests**: `parses plain counts and 4x`; `blank line splits sideboard when no header`; `Sideboard header + blank lines`; `SB: prefix`; `Arena format with set codes`; `CRLF line endings`; `merges duplicate lines`; `split card front name resolves`; `unknown card kept with suggestion` (`"Thasas Oracle"` → suggestion `"Thassa's Oracle"`); `warns on 59 cards`; `warns on 5 copies`; `errors on garbage line with line number`; `default list parses with 60 main, 15 side, no unknown, no errors`; `formatDecklist round-trips through parseDecklist`.
- [ ] **Step 2: Run `npx vitest run tests/decklist.test.ts`.** Expected: FAIL.
- [ ] **Step 3: Implement** in `src/decklist.ts`; default list in `src/defaultList.ts`.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: decklist parsing and default list`.

---

### Task 4: Game state, reducer, history

**Files:**
- Create: `src/state.ts`, `src/actions.ts`, `src/history.ts`, `src/interactions.ts`
- Test: `tests/actions.test.ts`, `tests/history.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type Zone = 'hand'|'battlefield'|'graveyard'|'library'|'exile'|'stack';
  type Step = 'main'|'oppEnd';   // your main phase | opponent's end step (you untap, then draw)
  type ManaPool = Record<ManaColor, number>;
  interface CardInstance { id: string; name: string; tapped: boolean }
  type InteractionId = 'force'|'daze'|'stifle'|'surgical'|'mindbreak'|'counterspell'|'discard'|'none';
  interface GameState {
    zones: Record<Zone, CardInstance[]>;   // library[0] is the top; stack last = top of stack
    life: number; storm: number; mana: ManaPool; step: Step;
    interaction: InteractionId[]; notes: string[];
    pileLocked: boolean;
  }
  function emptyState(): GameState;
  type Action =
    | { type: 'move'; id: string; to: Zone; at?: 'top'|'bottom' }   // default: top for library, end for others
    | { type: 'draw'; n?: number }                                   // default 1
    | { type: 'tap'; id: string; tapped: boolean }
    | { type: 'counter'; field: 'life'|'storm'; delta: number }
    | { type: 'mana'; color: ManaColor; delta: number }              // never below 0
    | { type: 'emptyMana' }
    | { type: 'lockPile'; pile: string[] };                          // instance ids, top first
  function pileRequirement(s: GameState): number;                    // min(5, library+graveyard size)
  function reduce(s: GameState, a: Action): GameState;               // pure; throws Error on invalid action
  interface History { initial: GameState; past: GameState[]; present: GameState }
  function initHistory(s: GameState): History;
  function applyAction(h: History, a: Action): History;
  function undo(h: History): History;          // no-op when past is empty
  function resetHistory(h: History): History;  // back to initial, past cleared
  const INTERACTIONS: Record<InteractionId, { label: string; text: string }>;
  ```

`lockPile` semantics (Doomsday resolving): requires a card named `Doomsday` on the stack and `!pileLocked`; `pile` is distinct ids drawn from library ∪ graveyard with length exactly `pileRequirement`. Result: library = pile in order; every other library/graveyard card → exile; the topmost Doomsday on the stack → graveyard; `life -= Math.ceil(life / 2)` (only when life > 0); `pileLocked = true`. `draw` from an empty library sets `notes` to include `"Drew from an empty library"` and leaves the rest unchanged.

- [ ] **Step 1: Write the failing tests**: `move to library defaults to top, at bottom works`; `move keeps card id and clears tapped when leaving battlefield`; `draw takes from top`; `draw from empty library adds note`; `tap/untap`; `counter adjusts life and storm, storm not below 0`; `mana never below 0`; `reduce does not mutate input` (deep-freeze input); `pileRequirement is min(5, pool)`; `lockPile orders library, exiles the rest of library and graveyard, moves Doomsday to graveyard`; `lockPile halves life rounded up (20→10, 15→7, 1→0)`; `lockPile with pool of 3 needs exactly 3`; `lockPile with two copies of the same card keeps both`; `lockPile rejects wrong count, duplicate id, id outside pool, no Doomsday on stack, already locked`; history: `undo restores previous`, `undo after lockPile restores zones and life`, `reset returns initial`, `undo on empty past is a no-op`.
- [ ] **Step 2: Run `npx vitest run tests/actions.test.ts tests/history.test.ts`.** Expected: FAIL.
- [ ] **Step 3: Implement.** Use `structuredClone` for copying. `INTERACTIONS` labels: Force of Will, Daze, Stifle, Surgical Extraction, Mindbreak Trap, Counterspell (2 mana open), Discard (hand disruption on your turn), None; `text` gives the one-line rule that matters for the pile (e.g. Mindbreak: "Free if you've cast three or more spells this turn; exiles any number of spells").
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: game state, reducer and undo history`.

---

### Task 5: Scenario templates and building them from a list

**Files:**
- Create: `src/scenarios/types.ts`, `src/scenarios/build.ts`, `src/rng.ts`
- Test: `tests/build.test.ts`, `tests/rng.test.ts`

**Interfaces:**
- Consumes: `GameState`, `emptyState`, `Step`, `InteractionId`, `ManaPool`, `ParseResult`, `expandMain`, `findCard`.
- Produces:
  ```ts
  interface ReferenceAnswer { pile: string[]; why: string; line: string[] } // card names, top first
  interface ScenarioTemplate {
    id: string; title: string; difficulty: 1|2|3; tags: string[]; brief: string;
    hand: string[]; battlefield: { name: string; tapped?: boolean }[];
    graveyard: string[]; stack: string[]; exile?: string[];
    life: number; storm: number; mana?: Partial<ManaPool>; step: Step;
    interaction: InteractionId[]; notes?: string[];
    references: ReferenceAnswer[];
  }
  type BuildResult =
    | { ok: true; state: GameState; references: ReferenceAnswer[];
        hidden: { ref: ReferenceAnswer; missing: string[] }[] }
    | { ok: false; missing: string[] };   // fixed cards the list doesn't have enough of
  function buildFromTemplate(t: ScenarioTemplate, deck: ParseResult, seed?: number): BuildResult;
  function poolCounts(s: GameState): Map<string, number>;   // library + graveyard, by name
  function validateTemplate(x: unknown): { ok: true; template: ScenarioTemplate } | { ok: false; errors: string[] };
  function mulberry32(seed: number): () => number;
  function shuffle<T>(xs: readonly T[], rand: () => number): T[];
  function pick<T>(xs: readonly T[], rand: () => number): T;
  ```

`buildFromTemplate`: take `expandMain(deck)` as a multiset; remove each fixed card (hand, battlefield, graveyard, stack, exile); any shortfall → `{ ok: false, missing }` with one entry per missing copy. The remainder, shuffled with `mulberry32(seed ?? hash(t.id))`, is the library. Instance ids are `c1, c2, …` in zone order. A reference is hidden when its pile needs more copies of a name than `poolCounts` offers; `missing` names them. `validateTemplate` checks every field's type and that all card names resolve (`findCard`), returning readable errors (`"hand[2]: unknown card 'Thasas Oracle'"`).

- [ ] **Step 1: Write the failing tests**: `rng is deterministic per seed`; `shuffle is a permutation`; `library is list minus fixed cards`; `builds counters, step, interaction`; `missing fixed card → ok:false listing it`; `reference needing a card absent from the list is hidden with missing name`; `reference needing 2 Street Wraith when list has 1 is hidden`; `reference using a graveyard card counts it as available`; `same seed → same library order`; `validateTemplate accepts a starter-shaped object`; `validateTemplate rejects unknown card names and wrong types with paths`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: scenario templates built from any decklist`.

---

### Task 6: Random spots

**Files:**
- Create: `src/mana.ts`, `src/scenarios/random.ts`
- Test: `tests/mana.test.ts`, `tests/random.test.ts`

**Interfaces:**
- Consumes: `ParseResult`, `expandMain`, `GameState`, `mulberry32`, `shuffle`, `pick`, `findCard`, `INTERACTIONS`.
- Produces:
  ```ts
  function blackManaAvailable(s: GameState): number;
  interface SpotOptions { step?: Step | 'random'; interaction?: InteractionId[] | 'random' }
  type SpotResult = { ok: true; state: GameState; code: string } | { ok: false; reason: string };
  function dealRandomSpot(deck: ParseResult, seed: number, opts?: SpotOptions): SpotResult;
  function seedFromCode(code: string): number | undefined;   // code = seed in base 36, lowercase
  ```

`blackManaAvailable` (documented approximation, not rules-exact): floating `B`; +1 per untapped battlefield permanent whose `produces` includes `B`; +1 per Lotus Petal in hand (it costs 0); then if any Dark Ritual is in hand and the running total ≥ 1, +2 per Ritual (each turns B into BBB). LED is excluded.

`dealRandomSpot`: fails with a reason if the list has no Doomsday or fewer than 3 cards that make black mana. Otherwise: one Doomsday to hand; 1–3 lands to the battlefield untapped (from the list's lands); 2–5 more random non-Doomsday cards to hand; 0–2 random nonland cards to the graveyard; then while `blackManaAvailable < 3`, move another B-producing land from library to battlefield (or fail). Step: option or random. Life: pick from [20, 18, 17, 15, 13, 11, 9, 7]. Storm 0. Interaction: given list, or 0–2 random from `INTERACTIONS` excluding `none`. Library is the rest, shuffled. The player casts Doomsday themselves in the sandbox (move it to the stack, tap lands).

- [ ] **Step 1: Write the failing tests**: `blackManaAvailable counts lands, petal, ritual`; `ritual without any B source adds nothing`; `same seed and list → identical state`; `code round-trips through seedFromCode`; `over 500 seeds with the default list: hand has Doomsday, blackManaAvailable ≥ 3, zone sizes sum to 60`; `list without Doomsday → ok:false`; `respects fixed step and interaction options`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: random spots from any list`.

---

### Task 7: Twelve starter scenarios

**Files:**
- Create: `src/scenarios/starter.ts`
- Test: `tests/starter.test.ts`

**Interfaces:**
- Consumes: `ScenarioTemplate`, `validateTemplate`, `buildFromTemplate`, `parseDecklist`, `DEFAULT_LIST_TEXT`.
- Produces: `STARTER_SCENARIOS: ScenarioTemplate[]` (ids `s01`…`s12`).

Scenarios start with Doomsday on the stack (already paid for), unless the brief says otherwise. Each reference has a `line`: numbered plays from lock-in to the win, stating mana spent, library size after each step, and life, ending with the Oracle trigger's X vs. library size. Briefs:

| id | Title | Situation |
|---|---|---|
| s01 | End step, untap and draw | Opponent's end step; 3 blue-producing lands; empty hand; no interaction |
| s02 | Oracle in hand | Your main phase; Oracle + Consider in hand; 3 untapped blue sources |
| s03 | Brainstorm in hand | Main phase; Brainstorm in hand; use the put-back to set the pile |
| s04 | Low on life | Life 5 before Doomsday; Street Wraith's 2 life kills you |
| s05 | Lotus Petal in the pile | Main phase; 1 untapped land; mana must come from the pile |
| s06 | Lion's Eye Diamond | LED in the pile; discarding your hand is the cost |
| s07 | Opponent has Daze | Every key spell needs 1 spare mana, or bait it |
| s08 | Opponent has Force of Will | Oracle must resolve through one Force |
| s09 | Stifle on the trigger | Opponent has Stifle; two Oracles, devotion stacks |
| s10 | Mindbreak Trap | Storm already 2; win with cycling (abilities, not spells) or next turn |
| s11 | Surgical Extraction | No line may put an Oracle in the graveyard before it's cast |
| s12 | Choose the timing | Same hand as s02 at the opponent's end step: does drawing change the best pile? |

Every card used comes from the default list. If a brief turns out to have no winning pile with the default list, change the setup (not the rules) and say so in `brief`.

- [ ] **Step 1: Write the failing tests**: `12 scenarios with unique ids`; `each passes validateTemplate`; `each builds ok against the default list with zero hidden references`; `each reference pile length equals pileRequirement after Doomsday`; `each scenario has at least one reference with a non-empty line and why`; `every Doomsday-on-stack scenario has a Doomsday in stack`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Write the scenarios.** Trace every reference by hand from lock-in to the Oracle trigger before writing it down.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: twelve starter scenarios`.

---

### Task 8: Storage

**Files:**
- Create: `src/storage.ts`
- Test: `tests/storage.test.ts`

**Interfaces:**
- Consumes: `DeckList`, `DEFAULT_LIST_ID`, `DEFAULT_LIST_TEXT`, `ScenarioTemplate`, `validateTemplate`.
- Produces:
  ```ts
  type Grade = 'got'|'close'|'missed';
  interface Store {
    lists(): DeckList[];                 // always starts with the read-only default list
    saveList(l: DeckList): void; deleteList(id: string): void;   // default can't be deleted
    activeListId(): string; setActiveList(id: string): void;     // falls back to default if missing
    grade(scenarioId: string): { grade: Grade; at: string } | undefined;
    setGrade(scenarioId: string, g: Grade): void;
    flag(scenarioId: string): { note: string; at: string } | undefined;
    setFlag(scenarioId: string, note: string): void; clearFlag(scenarioId: string): void;
    customScenarios(): ScenarioTemplate[]; saveCustomScenario(t: ScenarioTemplate): void;
    deleteCustomScenario(id: string): void;
  }
  function createStore(backend?: Storage | null): Store;   // defaults to globalThis.localStorage when usable
  ```
Keys: `dt.v1.lists`, `dt.v1.active`, `dt.v1.grades`, `dt.v1.flags`, `dt.v1.custom`. Timestamps are local `YYYY-MM-DD HH:mm`. Grades key random spots as `spot:<code>`.

- [ ] **Step 1: Write the failing tests**: `works with null backend (in memory)`; `backend that throws on getItem/setItem still works`; `corrupt JSON in any key → defaults`; `default list always first and undeletable`; `active id pointing to deleted list → default`; `grades and flags round-trip`; `custom scenarios failing validateTemplate are dropped on load`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: local storage with safe fallbacks`.

---

### Task 9: App shell, home and decklist screens

**Files:**
- Create: `src/ui/dom.ts`, `src/ui/app.ts`, `src/ui/home.ts`, `src/ui/lists.ts`, `src/ui/cardSheet.ts`, `src/ui/styles.css`; modify `src/main.ts`, `index.html`
- Test: `tests/ui.home.test.ts` (Vitest `environment: 'jsdom'` for `tests/ui.*`; add `jsdom` as a dev dependency)

**Interfaces:**
- Consumes: `Store`, `parseDecklist`, `formatDecklist`, `STARTER_SCENARIOS`, `buildFromTemplate`, `dealRandomSpot`, `findCard`, `INTERACTIONS`.
- Produces:
  ```ts
  function h(tag: string, props?: Record<string, unknown>, ...children: (Node|string|null|false)[]): HTMLElement; // strings → text nodes
  function copyText(text: string, fallbackHost: HTMLElement): Promise<void>;
  interface DrillSession { kind: 'scenario'|'spot'; key: string; title: string; brief: string;
    history: History; references: ReferenceAnswer[]; hidden: { ref: ReferenceAnswer; missing: string[] }[] }
  interface AppState { store: Store; deck: ParseResult; list: DeckList; drill?: DrillSession }
  function boot(root: HTMLElement, store?: Store): void;   // routes on hashchange: #home | #lists | #drill
  function openCardSheet(name: string, ctx: { extra: CardDef[]; onSaveText?: (text: string) => void; actions?: { label: string; run: () => void }[] }): void;
  ```

Home (`#home`): active list picker + "Manage lists"; "Deal a random spot" with step (random/main/end step) and interaction (random or chosen chips); a "Replay a code" input; scenario list rows (title, difficulty dots, tags, last grade, flag marker, "unavailable: needs 1 Lotus Petal" when `ok:false`); filter chips All / Missed / Flagged; "Import scenario" (paste JSON → `validateTemplate`, errors listed). Lists (`#lists`): saved lists; new/edit with a textarea that re-parses on input and shows errors with line numbers, warnings, unknown cards with "Did you mean …?" buttons (replace in text), and for unknown cards an "Add card text" field (stored in `customCards`); set active; Copy list; delete via in-page confirm; default list is read-only with "Duplicate to edit". Card sheet: name, cost, type, text, or "No card text" badge + text field.

Custom scenarios also get "Copy as JSON" (export) on their row, and starter scenarios have it too so they can be used as a starting point.

- [ ] **Step 1: Write the failing tests**: `home renders 12 scenario rows with the default list`; `scenario needing a card the active list lacks shows unavailable`; `Missed filter shows only missed grades`; `h() renders strings as text (no HTML injection)`: `h('div', {}, '<img src=x onerror=1>')` has no `img` child; `lists screen shows unknown card with suggestion and replacing it re-parses clean`; `imported scenario appears in the list and Copy as JSON returns text that validateTemplate accepts`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Write the five-line design comment at the top of `styles.css` first (voice, idea, picture, colour and type, layout), following the artifact `guide` design topic; light and dark via `light-dark()` and `data-theme` on the root.
- [ ] **Step 4: Run `npm test && npm run typecheck`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: app shell, home and decklist screens`.

---

### Task 10: Drill screen, pile builder, answers and grading

**Files:**
- Create: `src/ui/drill.ts`, `src/ui/pileBuilder.ts`; modify `src/ui/app.ts`, `src/ui/styles.css`
- Test: `tests/ui.drill.test.ts`

**Interfaces:**
- Consumes: `DrillSession`, `applyAction`, `undo`, `resetHistory`, `pileRequirement`, `poolCounts`, `openCardSheet`, `Store`.
- Produces: `renderDrill(root: HTMLElement, app: AppState): void`, `renderPileBuilder(host: HTMLElement, s: GameState, onLock: (ids: string[]) => void): void`.

Drill layout, top to bottom: title + brief; opponent strip (interaction chips with their one-line text, notes); counters (life, storm, mana pool, each − / +; "Empty pool"); zones: Stack, Battlefield (tap toggles tapped), Hand, Graveyard, Exile, Library (before lock: count only; after lock: the pile face up, top first, labelled "Your pile (you know the order)"). Tapping a card opens its card sheet with move actions: to hand / battlefield / graveyard / stack / exile / top of library / bottom of library, tap/untap. Toolbar: Draw, Undo, Reset, and "Resolve Doomsday" (enabled when a Doomsday is on the stack and the pile isn't locked) which opens the pile builder. Pile builder: pool grouped by name with counts (library + graveyard), tap a name to add a copy to the next slot; slots 1…N top to bottom with ↑ ↓ ✕; "Lock in pile" enabled at exactly `pileRequirement` cards. After lock: "Show answers" reveals references (pile, why, numbered line), hidden ones listed with "Needs …", flagged scenarios show a warning above them; grade buttons Got it / Close / Missed; "Flag as wrong" with an optional note (and "Clear flag"). Random spots show "No reference answer for random spots. Check it yourself." and their code with Copy.

- [ ] **Step 1: Write the failing tests**: `Resolve Doomsday disabled until Doomsday is on the stack`; `pile builder adds, reorders, removes; Lock enabled only at the required count`; `locking moves pile to library and halves life on screen`; `Undo after lock restores the pre-lock view`; `answers hidden until lock, then shown`; `grade saved to store`; `flag shows warning on answers and marker on home`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `npm test && npm run typecheck`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: drill sandbox, pile builder, answers, grading`.

---

### Task 11: Build, smoke test, publish, push

**Files:**
- Create: `e2e/smoke.mjs`; modify `README.md`

- [ ] **Step 1: Write `e2e/smoke.mjs`** (Playwright, Chromium pre-installed, viewport 390×844): open `dist/index.html` via `file://`; open s01; tap Resolve Doomsday; add the reference pile's cards; lock; assert life shows 10; Show answers; tap Got it; reload; assert s01 shows "Got it". Then deal a random spot and assert Doomsday is in the hand. Fail on any console error or any request that isn't `file://`. Screenshot home and drill to the scratchpad.
- [ ] **Step 2: Run `npm run build && npm run e2e`.** Expected: `smoke: ok`. Look at both screenshots; fix layout problems at 390px and 360px.
- [ ] **Step 3: Publish.** Call the artifacts `guide` (pages + design) if not already read this session, then `publish_files` with `dist/index.html` as `index.html`, title "Doomsday Trainer", icon "cards". Record the artifact URL in the README.
- [ ] **Step 4: Push** to the GitHub repo once it's attached (`git push -u origin main`); CI must go green.
- [ ] **Step 5: Commit** `chore: smoke test, publish link`.
