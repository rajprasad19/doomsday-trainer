// The Doomsday Wiki (CC BY-NC-ND 4.0): we link to it and never copy its text.
const WIKI = 'https://ddft.wiki';

export const WIKI_LINKS = [
  { label: 'Simple piles', href: `${WIKI}/meandeck/simple-piles` },
  { label: 'Brainstorm piles', href: `${WIKI}/meandeck/brainstorm` },
  { label: 'Pass-the-turn piles', href: `${WIKI}/meandeck/ptt` },
  { label: 'Playing around interaction', href: `${WIKI}/meandeck/interaction` },
  { label: 'Practice scenarios', href: `${WIKI}/meandeck/practice` },
  { label: 'Decklist compendium', href: `${WIKI}/appendices/decklists` },
];

export const INTERACTION_TAGS = ['daze', 'force of will', 'stifle', 'surgical', 'mindbreak trap', 'removal', 'perfect pile', 'shuffle', 'spell count'];

/** The wiki chapter that covers a drill's idea. */
export function wikiFor(tags: readonly string[]): { label: string; href: string } {
  if (tags.some((t) => INTERACTION_TAGS.includes(t))) return WIKI_LINKS[3]!;
  if (tags.includes('brainstorm')) return WIKI_LINKS[1]!;
  if (tags.includes('pass the turn')) return WIKI_LINKS[2]!;
  return WIKI_LINKS[0]!;
}
