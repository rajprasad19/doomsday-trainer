export type ManaColor = 'W' | 'U' | 'B' | 'R' | 'G' | 'C';
export type CardType = 'Land' | 'Creature' | 'Instant' | 'Sorcery' | 'Artifact' | 'Enchantment' | 'Planeswalker';
export type CardTag = 'cantrip' | 'mana' | 'wincon' | 'free' | 'protection' | 'tutor' | 'interaction' | 'land';

export interface CardDef {
  name: string;
  /** Mana cost in Oracle notation, e.g. "{B}{B}{B}"; "" for lands. */
  cost: string;
  mv: number;
  types: CardType[];
  subtypes?: string;
  /** Power/toughness, e.g. "1/3". */
  pt?: string;
  /** Current Oracle text. */
  text: string;
  tags: CardTag[];
  /** Colors of mana this card can produce (lands and mana sources). */
  produces?: ManaColor[];
  /** Reserved for the v3 rules checker; always undefined in v1. */
  effect?: undefined;
}
