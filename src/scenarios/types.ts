import type { GameState, InteractionId, ManaPool, Step } from '../state';

export interface ReferenceAnswer {
  /** Card names, top of library first. */
  pile: string[];
  why: string;
  /** Numbered plays from lock-in to the win. */
  line: string[];
  /** The same line as engine steps (see tests/lines.ts); a test checks it wins. */
  play?: string[];
}

export interface ScenarioTemplate {
  id: string;
  title: string;
  difficulty: 1 | 2 | 3;
  tags: string[];
  brief: string;
  hand: string[];
  battlefield: { name: string; tapped?: boolean }[];
  graveyard: string[];
  stack: string[];
  exile?: string[];
  life: number;
  storm: number;
  mana?: Partial<ManaPool>;
  step: Step;
  interaction: InteractionId[];
  notes?: string[];
  references: ReferenceAnswer[];
}

export type HiddenReference = { ref: ReferenceAnswer; missing: string[] };

export type BuildResult =
  | { ok: true; state: GameState; references: ReferenceAnswer[]; hidden: HiddenReference[] }
  | { ok: false; missing: string[] };
