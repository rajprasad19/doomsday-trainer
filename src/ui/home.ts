import { buildFromTemplate } from '../scenarios/build';
import { STARTER_SCENARIOS } from '../scenarios/starter';
import type { ScenarioTemplate } from '../scenarios/types';
import type { Store } from '../storage';
import type { App } from './app';
import { h } from './dom';
import { WIKI_LINKS } from './links';
import { background, type Background } from '../cards/background';

/** The first drill with no grade, then the first marked missed, else the first drill. */
export function nextDrill(store: Store, scenarios: readonly ScenarioTemplate[]): ScenarioTemplate {
  return scenarios.find((t) => !store.grade(t.id))
    ?? scenarios.find((t) => store.grade(t.id)?.grade === 'missed')
    ?? scenarios[0]!;
}

export function renderHome(root: HTMLElement, app: App): void {
  const { store } = app;
  const available = STARTER_SCENARIOS.filter((t) => buildFromTemplate(t, app.deck).ok);
  const next = available.length ? nextDrill(store, available) : undefined;
  const done = STARTER_SCENARIOS.filter((t) => store.grade(t.id)).length;

  const nextCard = next
    ? h('section', { class: 'panel next-drill' },
      h('p', { class: 'label' }, 'Next drill'),
      h('h2', {}, next.title),
      h('p', {}, next.brief),
      h('button', { class: 'primary big', onclick: () => app.startScenario(next) }, 'Start'))
    : h('section', { class: 'panel next-drill' },
      h('p', {}, 'None of the drills can be dealt from this list. Try a random spot, or change the deck.'));

  root.append(
    h('header', { class: 'top' }, h('h1', {}, 'Doomsday Trainer'), h('p', { class: 'lede' }, 'Build the five-card pile. Play it out. Check it.')),
    h('main', { class: 'home' },
      nextCard,
      h('p', { class: 'progress' }, `${done} of ${STARTER_SCENARIOS.length} done`),
      h('div', { class: 'row home-links' },
        h('button', { onclick: () => app.go('drills') }, 'All drills'),
        h('button', { onclick: () => app.go('spot') }, 'Random spot'),
      ),
      h('details', { class: 'panel how' },
        h('summary', {}, 'How a drill works'),
        h('ol', {},
          h('li', {}, 'Read the spot. The banner at the top of the table always says what to do next.'),
          h('li', {}, 'Resolve Doomsday and build your five-card pile, top card first.'),
          h('li', {}, 'Play it out: tap a card to see its moves. The opponent plays its interaction by fixed rules.'),
          h('li', {}, 'Check: compare your pile with the reference answers and grade yourself.'),
        ),
      ),
      h('p', { class: 'deck-line' }, 'Deck: ', h('strong', {}, app.list.name), ' ', h('button', { class: 'small', onclick: () => app.go('lists') }, 'Change')),
    ),
    footer(),
  );
}

/** A screen's top bar: a way home and the screen's title. */
export function screenHeader(app: App, title: string): HTMLElement {
  return h('header', { class: 'top screen-top' },
    h('button', { class: 'small home-btn', onclick: () => app.go('home') }, 'Home'),
    h('h1', {}, title));
}

export function footer(bg: Background | undefined = background()): HTMLElement {
  return h('footer', { class: 'foot' },
    h('p', {}, 'Learn the ideas behind the piles on the Doomsday Wiki: ',
      WIKI_LINKS.map((l, i) => [i ? ' · ' : '', h('a', { href: l.href, target: '_blank', rel: 'noopener' }, l.label)])),
    h('p', { class: 'small' }, 'Drills and explanations here are original. Card text is hand-checked against Oracle wording and may lag new errata.'),
    h('p', { class: 'small' }, 'Card images and art from Scryfall. Doomsday Trainer is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.'),
    bg ? h('p', { class: 'small' }, `Background: Doomsday by ${bg.artist} (${bg.set}).`) : null,
  );
}
