import type { CardDef } from './types';

export const CARD_DATA: CardDef[] = [
  {
    name: 'Doomsday', cost: '{B}{B}{B}', mv: 3, types: ['Instant'], tags: [],
    text: 'Search your library and graveyard for five cards and exile the rest. Put the chosen cards on top of your library in any order. You lose half your life, rounded up.',
  },
  {
    name: "Thassa's Oracle", cost: '{U}{U}', mv: 2, types: ['Creature'], subtypes: 'Merfolk Wizard', pt: '1/3', tags: ['wincon'],
    text: 'When this creature enters, look at the top X cards of your library, where X is your devotion to blue. Put up to one of them on top of your library and the rest on the bottom of your library in a random order. If X is greater than or equal to the number of cards in your library, you win the game. (Each {U} in the mana costs of permanents you control counts toward your devotion to blue.)',
  },
];
