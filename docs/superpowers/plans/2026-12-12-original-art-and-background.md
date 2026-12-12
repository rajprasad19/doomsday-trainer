# Original card art and a Doomsday background: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Card art from each card's oldest paper printing, and Doomsday's original art behind the pages and the table, readable by test.

**Architecture:** `scripts/fetch-art.ts` picks each card's oldest printing and makes a blurred background from Doomsday's. The CLI writes `src/cards/background.generated.json`. The app sets `--doomsday-art` at boot, and CSS layers it under tints. A contrast module checks every pixel of the real image against every text colour, reading the values from `styles.css`.

**Tech Stack:** TypeScript, sharp, Vitest + jsdom, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-12-original-art-and-background-design.md`

## Global Constraints
- The search, exactly: `https://api.scryfall.com/cards/search?q=oracleid%3A<id>%20game%3Apaper&unique=art&order=released&dir=asc`. It is a GET with the existing User-Agent and Accept headers, and 500 ms before every API call.
- The fallback log line: `using default printing for <name>: <reason>`.
- The background: art crop at most 1000 px wide, never enlarged, blurred with sigma 4, WebP quality 70. Budget: `--max-bg-kb 150`.
- The background file: `{ image, artist, set }`.
- The footer: "Background: Doomsday by <artist> (<set>)."
- Contrast: at least 4.5:1 for every text colour over every tinted pixel.
- Tints: start at 80% (page) and 75% (mat), never below 60%.

## Review Focus
1. A card with no `oracle_id` (or a search that 404s) must fall back, not be skipped (Task 1).
2. The background file absent: no `--doomsday-art`, no footer credit, no console error (Task 3, smoke).
3. The mat's white highlight lowers contrast for light text: the check must include it (Task 2).
4. Dark theme page tint: checked with the dark colours (Task 2).
5. A failed art run must leave the generated files somewhere I can fetch, so the tints can be tuned (Task 4).

---

### Task 1: Oldest printing and the background image (`scripts/fetch-art.ts`, `scripts/fetch-art-cli.ts`, `tests/script.fetchArt.test.ts`)
**Produces:**
- `fetchArt(names, deps): Promise<{ art: Record<string, ArtEntry>; cards: Map<string, unknown> }>`, where `cards` holds the chosen printing by normalised name;
- `makeBackground(card, deps): Promise<Background | undefined>`;
- `blurArt(bytes): Promise<string>`;
- `Background` (from `src/cards/background.ts`).

- [ ] Tests:
  - the search URL and its headers come after the collection call;
  - the chosen printing's art crop and normal image are used;
  - a 404 search, a missing `oracle_id` and a thrown fetch each fall back, with the log line;
  - the sleep order;
  - `blurArt`: WebP, width kept up to 1000 and capped at 1000;
  - `makeBackground`: `{ image, artist, set }`, or undefined on a failed image;
  - the CLI's budget helper is reused for the background.
- [ ] Fail, implement, pass. The CLI writes the background file (or logs that it can't), with a `--max-bg-kb` check. Commit.

### Task 2: Contrast (`scripts/contrast.ts`, `tests/contrast.test.ts`, `tests/background.contrast.test.ts`, `src/ui/styles.css`)
**Produces:**
- `contrast(a, b)`;
- `tintOver(pixel, tint, alpha)`;
- `worstContrast(pixels, tint, alpha, text, highlight?)`;
- `lowestTint(pixels, tint, texts, highlight?)`;
- `readTheme(css)`, which returns the page and mat colours and the tints.

- [ ] Unit tests with known values:
  - black on white is 21;
  - tinting white over black at 50% gives 128 grey (±1);
  - `worstContrast` finds the worst pixel;
  - the highlight lowers contrast for light text;
  - `lowestTint` returns the smallest passing whole percent;
  - `readTheme` parses the real `styles.css`.
- [ ] The CSS gains `--art-tint-page: 80%`, `--art-tint-mat: 75%` and `--felt-gold` (used by `.log-line` and `.devotion`).
- [ ] The real-image test runs only when `background.generated.json` exists.
  - Page colours: `--ink`, `--muted` and `--accent`, in each theme.
  - Mat colours: `--felt-ink`, `--felt-muted` and `--felt-gold`, with and without the 7% white highlight.
  - On failure it reports the lowest passing tints.
- [ ] Fail, implement, pass. Commit.

### Task 3: The app (`src/cards/background.ts`, `src/ui/app.ts`, `src/ui/home.ts`, `src/ui/styles.css`, `tests/ui.background.test.ts`)
- [ ] Tests:
  - `applyBackground(el, bg)` sets `--doomsday-art` to `url("data:…")`, and with undefined removes it;
  - `footer(bg)` shows the credit only with a background.
- [ ] Fail, implement, pass. CSS: the `body::before` layer, and the `.mat` layers as in spec section 3. Build, run smoke at 390 and 360, and check the absent file causes no errors. Commit.

### Task 4: Workflow (`.github/workflows/art.yml`)
- [ ] Pass `--max-bg-kb 150`.
- [ ] Run `npx vitest run tests/background.contrast.test.ts` before the commit step.
- [ ] `git add` both generated files.
- [ ] Upload both files with `actions/upload-artifact` (`if: always()`).
- [ ] Commit.

### After merge
- Watch the Card art run. On a contrast failure, download the uploaded files, tune the tints in a follow-up PR, and run the workflow again.
- Once the run is green, pull, build, screenshot home, a drill and Check in light and dark at 390, republish the artifact, and report.

## Rulings made while building
- **`--felt-gold` added.** The table's gold text (log lines, devotion) was a hard-coded colour. It is now a `.mat` variable, so the contrast test checks it too. If this is wrong, the cost is one variable.
- **`--accent` checked on the page.** Links and accent text sit on the page background as well, so they get the same AA check as ink and muted text. Cost if wrong: the tint might end up a little higher than it needs to be.
- **The contrast test dedupes colours before checking.** This takes it from about 7 s to about 20 ms and gives the same answer.
- **The workflow keeps the last committed background when a fetch fails.** The CLI writes no file on a failed background fetch, and committing that would delete a background that worked. The workflow restores the committed file instead, and only `git add`s the background when it exists. Cost if wrong: a broken background has to be removed by hand.
- **Final review was a self-review**, with no fresh reviewer, in keeping with "don't spawn agents unless asked". It is weaker than a fresh pair of eyes.
