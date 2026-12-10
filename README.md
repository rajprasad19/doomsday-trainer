# Doomsday Trainer

A practice tool for **Legacy Doomsday**. Pick or paste a decklist, take one of the
hand-written drills or deal a random spot, build the five-card Doomsday pile, play
the turn out on a playmat against a rules-driven opponent, and compare your pile with reference answers.

**Play it:** https://rajprasad19.github.io/doomsday-trainer/ (rebuilt from `main` on every push).
Your grades, flags, lists and drills are saved in your own browser only. Or build it and open `dist/index.html` from disk.

## Found a wrong answer?

Press **Flag as wrong** on the check screen, then **Report on GitHub** (opens a filled-in issue) or
**Copy report** (paste it to the author anywhere). Flags never leave your browser on their own.

## Card art

Cards on the table show their art, and **Card text** shows the whole card. Both come from
[Scryfall](https://scryfall.com/). The **Card art** workflow (`.github/workflows/art.yml`) fetches each
built-in card's art, shrinks it, and commits `src/cards/art.generated.json`, which every build packs into the
page, so the art works offline and on the Claude link too. The whole-card image in the panel loads from Scryfall
when you're online, and the panel falls back to the card text when you're not.

The workflow runs when the card list or the fetch script changes on `main`. To refresh the art by hand:
**Actions → Card art → Run workflow**. Locally, `npm run fetch-art` does the same (it needs to reach Scryfall).
Without the art file, cards show as text tiles.

## How a drill works

1. Read the spot. The banner at the top of the table always says what to do next, and its button does it.
2. Press **Resolve Doomsday** and pick the five cards, top of the library first, then **Lock in pile**:
   everything else in your library and graveyard is exiled and you lose half your life.
3. Play the turn out. Tap a card to see its moves (cast, cycle, tap for mana, crack); the engine pays
   costs, draws and resolves effects, and asks you when a card has a choice. The opponent plays the
   interaction it holds by fixed rules, and **Undo** takes back any step.
4. When the game ends, **Check** your pile against the reference answers and grade yourself.
   If a reference answer looks wrong, **Flag as wrong**.

Paste any decklist (MTGO, Moxfield or Arena export) with **Change** next to the deck name on the home screen: drills that need cards
your list lacks are marked, and random spots are dealt from your list.

The theory behind the piles is on the [Doomsday Wiki](https://ddft.wiki/). This project links to it
and doesn't copy its text (the wiki's content is CC BY-NC-ND 4.0).

- Design: [docs/superpowers/specs/2026-12-09-doomsday-trainer-design.md](docs/superpowers/specs/2026-12-09-doomsday-trainer-design.md)
- Plan: [docs/superpowers/plans/2026-12-09-doomsday-trainer-v1.md](docs/superpowers/plans/2026-12-09-doomsday-trainer-v1.md)
- Playmat redesign: [spec](docs/superpowers/specs/2026-12-10-playmat-design.md), [plan](docs/superpowers/plans/2026-12-10-playmat.md)

## Develop

```sh
npm install
npm run dev        # local dev server
npm test           # unit tests (Vitest)
npm run typecheck  # TypeScript, strict
npm run build      # one self-contained file: dist/index.html
npm run e2e        # browser smoke test against dist/index.html (SMOKE_WIDTH=360 for a small phone)
```

`dist/index.html` has no external requests, so it can be opened straight from
disk or published as a single page.
