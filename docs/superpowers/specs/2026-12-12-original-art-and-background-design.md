# Original card art and a Doomsday background: design

Asked for by the user on 2026-12-12: "I want it to default to the most original art possible",
and "change the background of it to the doomsday art? still want it to be readable but it will
make it less plain". On where the background shows, they picked "both": behind the pages and on
the play table.

## Intent
- The card art comes from Scryfall's default printing, usually a recent reprint. The user wants
  the art each card was first printed with.
- The pages and the table are flat colours. The user wants Doomsday's art behind them, without
  losing readability.

## Goals
- Every card's tile art and full-card image come from its oldest paper printing with its own
  artwork (for example Alpha for Dark Ritual and Underground Sea, Alliances for Force of Will,
  Tempest for Lotus Petal).
- Doomsday's original art (its oldest printing, Weatherlight) sits behind the pages under a tint
  in the page colour, and behind the table under a tint in the felt colour.
- All text keeps WCAG AA contrast (4.5:1) over the tinted art, in both light and dark themes.
  This is checked against the real image, not assumed.
- The page still works offline and as one file: the background is built in, like the tile art.

## Non-goals
- A picker for printings or backgrounds. Original art is simply the default.
- Changing a pasted list's custom cards. They have no art today and still won't.
- A new layout or colour scheme. Only the surfaces behind the content change.

## Anti-goals
- Text that is hard to read anywhere on any background pixel. That fails the change even if it
  looks good in a screenshot.
- A page that breaks, or shows a missing image, when the background file is absent (before the
  art workflow has run, or in a fresh checkout). It falls back to today's flat colours.

## Approaches

### Which printing
- **Per card, Scryfall's oldest paper printing with its own artwork (chosen).** After the existing
  batched lookup, one search per card:
  `cards/search?q=oracleid:<id> game:paper&unique=art&order=released&dir=asc`. The first result is
  the oldest paper printing of the card's first artwork. `game:paper` skips digital-only
  printings. Tokens, art-series cards and oversized cards are left out by Scryfall's defaults.
  Cost: about 153 more API calls at the existing 500 ms spacing, roughly 80 seconds more per run.
- One search with every name and `prefer:oldest`: rejected. It's fewer calls, but I can't test
  that keyword from here (Scryfall is blocked in this sandbox), and a long OR query has length limits.
- Hand-picked set codes per card: rejected. It needs upkeep for every new card.

### Where the background shows (user's choice: both)
- **The pages:** a fixed, full-screen layer behind everything, so it stays put while you scroll.
  It is tinted with the page colour (`--bg`: cream by day, slate by night).
- **The table:** the `.mat` surface shows the same art under the felt colour (`--felt`), with
  the existing soft highlight on top.

### Keeping it readable
- **Soften the image when it's generated, then tint it in CSS, with a test on the real pixels
  (chosen).** A light blur (sigma about 4 at the stored size) tames the bright glow at the art's
  centre, so a lighter tint is enough and the art stays visible. The test fails if any pixel,
  tinted, would drop any text colour below 4.5:1.
- A fixed heavy tint (about 88%) chosen for the worst possible pixel: rejected. It's readable,
  but the art would barely show, especially on the dark table.
- Panels behind every piece of loose text: rejected. It's a broader restyle than was asked for.

## Design

### 1. Original printings (`scripts/fetch-art.ts`)
- Keep the batched `/cards/collection` lookup. It now supplies each card's `oracle_id`.
- For each card, the search above, at the same 500 ms API spacing. Take the first result's
  images (`pickImages`) and artist.
- If the search fails or returns nothing, fall back to the collection card and log
  `using default printing for <name>: <reason>`. It still counts towards the 90% bar.
- The stored `image` (the card panel's full card) comes from the same printing as the tile art.
  So the panel shows old frames too.

### 2. The background file
- The same run, once the cards are done, makes Doomsday's background from its chosen printing's
  art crop. It is kept at its own width (at most 1000 px), blurred with sigma 4 and encoded as WebP
  at quality 70.
- It is written to a new file, `src/cards/background.generated.json`:
  `{ "image": "data:image/webp;base64,…", "artist": "…", "set": "Weatherlight" }`.
- New CLI budget: `--max-bg-kb 150`. Over budget, nothing is written and the run fails.
- If Doomsday's art can't be fetched, no background file is written. That is logged, and the
  run doesn't fail.
- The Card art workflow commits both files.

### 3. Using it
- `src/cards/background.ts` reads the file with `import.meta.glob`, as `art.ts` does. It exports
  `background(): { image: string; artist: string; set: string } | undefined`.
- At boot, if there is a background, the app sets `--doomsday-art: url("<data uri>")` on the root
  element. Otherwise nothing is set and the CSS falls back to the flat colours.
- CSS:
  - New custom properties `--art-tint-page` and `--art-tint-mat` (percentages). The builder picks
    the lowest values that pass the contrast test in section 4. Start at 80% and 75%, and never go
    below 60%.
  - `body::before`: `position: fixed; inset: 0; z-index: -1;`
    `background: linear-gradient(color-mix(in srgb, var(--bg) var(--art-tint-page), transparent) 0 0), var(--doomsday-art, none) center / cover no-repeat, var(--bg);`
  - `.mat`: the existing radial highlight, then
    `linear-gradient(color-mix(in srgb, var(--felt) var(--art-tint-mat), transparent) 0 0)`,
    then `var(--doomsday-art, none) center / cover`, then `var(--felt)`.
  - Panels, sheets, the bar, the banner and tiles keep their solid backgrounds.
- Footer credit, under the existing Scryfall line on the home screen, when there is a background:
  "Background: Doomsday by <artist> (<set>)."

### 4. The readability check (`tests/background.contrast.test.ts`)
- It is skipped when the background file is absent (as it is in this sandbox until the workflow
  has run).
- It decodes the stored image with `sharp`. For each surface it takes every pixel, tints it at that
  surface's alpha, and finds the worst contrast against each text colour that sits on that surface:
  - page tint over `--bg`: `--ink` and `--muted`, in both themes;
  - mat tint over `--felt`: `--felt-ink` and `--felt-muted`.
- It asserts at least 4.5:1 for each. It reads the alphas and colours from `styles.css`, so the test
  and the CSS can't drift apart.
- The Card art workflow runs this test after fetching and before committing. A tint too weak for
  the real image fails the run, and nothing is committed.
- A unit test of the contrast maths runs everywhere: known colours and alphas, against known ratios.

## Verification
- In this sandbox, with stand-in Scryfall responses:
  - the search order and the URL;
  - falling back to the default printing;
  - the background file and its budget;
  - no background file when Doomsday fails;
  - the boot code setting `--doomsday-art` only when there is a background;
  - the footer credit shown only with a background;
  - the contrast maths.
- The real art can only be fetched by the workflow, after merge. The workflow's gates are: at
  least 90% of cards, the art budget, the background budget, and the contrast test. After it runs,
  I'll take screenshots of home, a drill and Check, in light and dark, at 390 px, and report the
  final tint values.

## Calls I made (check these)
- "Original" means the oldest paper printing with the card's own artwork, frame included. The
  card panel shows old frames as well.
- A light blur on the background art to keep it readable with a lighter tint.
- The contrast bar is AA (4.5:1) for all text over every pixel, not just a typical one.
- The background is one image under two tints: page colour behind the pages, felt colour on the table.
- The footer credits the background's artist.

## Left to the builder
- How the contrast test parses the values out of `styles.css`.
- The tint values, within the rules in section 3.
- The exact blur, within "light enough that the art stays recognisable".
