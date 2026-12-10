# Card art on the playmat

Status: draft for approval. Branch `feat/card-art`, off `main`.

## Intent

The playmat's cards are text tiles. Players know Magic cards by their art, so the
table should show it: a quicker read of the hand and battlefield, and a table that
looks like Magic. Asked for by the owner before any more drills are added.

## Goals

- Every built-in card on the table shows its **art with the name on a bar**, with the
  mana cost and the tapped (sideways) state still visible.
- Tapping a card shows the **whole card image** above the card text when the player
  is online.
- The table looks the same on GitHub Pages, offline, and on the Claude link.

## Non-goals

- Art for cards a player adds to a pasted list (they keep today's text tile).
- Art for stack triggers and opponent items (they aren't cards; they keep their colours).
- Dragging, animation changes, or new layouts beyond the tile itself.

## Anti-goals

- A page so heavy a phone stalls on first load (whole-card images packed in: ~10 MB).
- Hiding the artist or copyright line, or anything that breaks Scryfall's or
  Wizards' terms for free fan tools.
- A build or test run that fails when Scryfall can't be reached.

## Approaches considered

- **A. Load everything from Scryfall while playing.** Small page; needs internet;
  the Claude link (which blocks outside images) shows text tiles; Scryfall sees every
  player's requests.
- **B. Pack the art into the page, load the whole card on tap (chosen).** About
  +1 MB; art works offline and on the Claude link (it allows images packed in the
  page); the whole card needs internet and falls back to the text panel.
- **C. Pack whole cards too.** ~10 MB. Ruled out by the anti-goal.

The owner picked tile option 1 (art + name bar, whole card on tap) and approach B.

## Design

**Fetching (build time, in GitHub Actions).** A script, `scripts/fetch-art.mjs`,
reads the built-in card names, asks Scryfall for the cards 75 at a time (`/cards/collection`,
front face for double-faced cards), downloads its `art_crop`, shrinks it to tile
size as WebP, and writes `src/cards/art.generated.json`:
`{ [name]: { art: "data:image/webp;base64,…", artist, image } }`, where `image` is
the card's `normal` image URL. It follows Scryfall's API rules: a descriptive
User-Agent and Accept header, 500 ms between card lookups (Scryfall allows 2 a
second; amended after the first run hit 429s) and 100 ms between image downloads. A card it can't
fetch is logged and skipped. Both workflows (CI and Pages) run it before the build;
the downloaded art is cached between runs, keyed on the card list, so Scryfall is
asked again only when cards change.

**Missing art is normal.** The generated file is git-ignored. When it is absent
(local builds, this session, tests), the app shows today's text tiles. Nothing fails.

**The tile.** A tile with art shows the art filling the top of the card, the name on
a dark bar across the bottom, and the cost pips in the top corner, readable at
62×80. Tapped tiles still lie sideways. The tile's aria-label is unchanged.

**The card panel.** The "Card text" panel (opened from a card's moves) shows the
whole card image from `image` above the existing text. If it fails to load
(offline, or the Claude link), it is removed and the text panel looks as it does
today. Under the image: "Illustrated by {artist}".

**Credit.** The footer adds "Card images and art from Scryfall." next to the existing
Wizards Fan Content notice.

**Tests.** The fetch script's parsing and shrinking run against a saved Scryfall
response and image (no network). Tile and panel tests cover art present, art absent,
and an image that fails to load. The browser test allows requests to
`cards.scryfall.io` only, and only after a card panel opens.

## Constraints

- Scryfall's terms: free, no paywall, artist and copyright not hidden; respect rate limits.
- Wizards' Fan Content Policy notice stays in the footer.
- The page stays one HTML file; the `dt.v1.*` saved data is untouched.
- This session can't reach Scryfall: art can only be seen working on GitHub Pages
  after a merge to `main`.

## Left to the builder

- The image library for shrinking (a dev dependency), WebP size and quality, as long
  as the art for all built-in cards adds no more than about 1.2 MB to the page.
- The exact cache key and the tile's bar colour and text shadow.

## Calls I made (owner to check)

- Art comes from the 135 built-in cards, not only the default list.
- The moves panel stays as it is; the whole card shows in "Card text" only, so the
  moves stay within thumb reach.
- The artist is credited on the whole-card view, not on each tile.
