import type { InteractionId } from './state';

export const INTERACTIONS: Record<InteractionId, { label: string; text: string }> = {
  force: { label: 'Force of Will', text: 'Free counter: can stop one spell, including the Oracle. The Oracle trigger itself can\'t be Forced.' },
  daze: { label: 'Daze', text: 'Free counter unless you pay {1}: keep one mana spare for each spell that matters.' },
  removal: { label: 'Instant removal', text: 'They can remove the Oracle with its trigger on the stack, dropping your devotion to 0: only a pile that leaves 0 cards in your library still wins.' },
  stifle: { label: 'Stifle', text: 'Counters a triggered ability: the Oracle\'s enters trigger, or a fetch land\'s search.' },
  surgical: { label: 'Surgical Extraction', text: 'Free (2 life): once an Oracle hits your graveyard, every Oracle in your hand and library goes too.' },
  mindbreak: { label: 'Mindbreak Trap', text: 'Free once you\'ve cast three or more spells this turn; exiles any number of spells.' },
  counterspell: { label: 'Counterspell', text: 'Two mana open: counters one spell, at any point.' },
  discard: { label: 'Discard', text: 'On their turn they can take a card from your hand, e.g. the Oracle you\'re holding.' },
  none: { label: 'No interaction', text: 'Nothing shown. Win as cheaply and safely as you can.' },
};

export const INTERACTION_IDS = Object.keys(INTERACTIONS) as InteractionId[];
