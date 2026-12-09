import type { ScenarioTemplate } from './types';

// Twelve hand-written drills for Turbo Meandeck (the default list).
// Every line was traced by hand from lock-in to the Oracle trigger. Explanations
// are original; for the theory behind them see https://ddft.wiki/ (linked in the app).

const SEA = 'Underground Sea';
const tapped = (name: string) => ({ name, tapped: true });
const untapped = (name: string) => ({ name });

const END_STEP = "You cast Doomsday at the end of the opponent's turn. In the sandbox, untap your lands and draw to start your turn.";

export const STARTER_SCENARIOS: ScenarioTemplate[] = [
  {
    id: 's01', title: 'End step, untap and draw', difficulty: 1, tags: ['end step', 'basics'],
    brief: `${END_STEP} Your hand is empty and the opponent has nothing.`,
    hand: [], battlefield: [tapped(SEA), untapped(SEA), untapped('Island')], graveyard: ['Dark Ritual'], stack: ['Doomsday'],
    life: 20, storm: 2, step: 'oppEnd', interaction: ['none'],
    references: [
      {
        pile: ['Consider', 'Street Wraith', "Thassa's Oracle", 'Force of Will', 'Brainstorm'],
        why: 'The draw step is a free card. One cantrip plus one free cycler takes the library down to 2, and three lands pay for both spells.',
        line: [
          '1. Lock in: life 20 → 10. Library 5.',
          '2. Untap. Draw Consider. Library 4.',
          '3. Cast Consider (Island). Surveil: keep Street Wraith on top. Draw it. Library 3.',
          '4. Cycle Street Wraith (life 10 → 8). Draw Thassa\'s Oracle. Library 2.',
          '5. Cast Thassa\'s Oracle (Sea + Sea). Trigger: devotion 2 ≥ 2 cards. You win.',
        ],
      },
      {
        pile: ['Ponder', 'Street Wraith', "Thassa's Oracle", 'Force of Will', 'Brainstorm'],
        why: 'Same shape with Ponder as the cantrip: any one-mana card that draws one works here.',
        line: [
          '1. Lock in: life 20 → 10. Library 5.',
          '2. Untap. Draw Ponder. Library 4.',
          '3. Cast Ponder (Island). Keep the order. Draw Street Wraith. Library 3.',
          '4. Cycle Street Wraith (life 10 → 8). Draw Thassa\'s Oracle. Library 2.',
          '5. Cast Thassa\'s Oracle (Sea + Sea). Devotion 2 ≥ 2. You win.',
        ],
      },
    ],
  },
  {
    id: 's02', title: 'Oracle already in hand', difficulty: 1, tags: ['main phase', 'basics'],
    brief: 'Your main phase. You have played a land this turn. Oracle and Consider are in hand with three blue sources untapped.',
    hand: ["Thassa's Oracle", 'Consider'],
    battlefield: [tapped(SEA), untapped(SEA), untapped(SEA), untapped('Island')], graveyard: ['Dark Ritual'], stack: ['Doomsday'],
    life: 14, storm: 2, step: 'main', interaction: ['none'], notes: ['Land drop used this turn.'],
    references: [{
      pile: ['Ponder', 'Edge of Autumn', 'Street Wraith', 'Brainstorm', 'Daze'],
      why: 'Consider removes two cards (surveil one away, draw one). Edge of Autumn finishes the job and only costs a land you have already tapped, so your life stays at 7.',
      line: [
        '1. Lock in: life 14 → 7. Library 5.',
        '2. Cast Consider (Island). Surveil Ponder into the graveyard. Draw Edge of Autumn. Library 3.',
        '3. Cycle Edge of Autumn, sacrificing the tapped Underground Sea. Draw Street Wraith. Library 2.',
        '4. Cast Thassa\'s Oracle (Sea + Sea). Devotion 2 ≥ 2. You win.',
      ],
    }],
  },
  {
    id: 's03', title: 'Brainstorm and two dead cards', difficulty: 2, tags: ['main phase', 'brainstorm'],
    brief: 'Your main phase, land drop used. Brainstorm is your only way in, and the other two cards in hand do nothing right now.',
    hand: ['Brainstorm', 'Duress', 'Personal Tutor'],
    battlefield: [tapped(SEA), untapped('Island'), untapped(SEA), untapped(SEA)], graveyard: ['Dark Ritual'], stack: ['Doomsday'],
    life: 16, storm: 2, step: 'main', interaction: ['none'], notes: ['Land drop used this turn.'],
    references: [{
      pile: ["Thassa's Oracle", 'Street Wraith', 'Edge of Autumn', 'Ponder', 'Force of Will'],
      why: 'Brainstorm takes all three cards you need and puts back the two you don\'t. The cyclers then draw those dead cards back, which is exactly the thinning you need.',
      line: [
        '1. Lock in: life 16 → 8. Library 5.',
        '2. Cast Brainstorm (Island). Draw Oracle, Street Wraith, Edge of Autumn. Library 2.',
        '3. Put back Duress and Personal Tutor. Library 4.',
        '4. Cycle Street Wraith (life 8 → 6). Draw one of them. Library 3.',
        '5. Cycle Edge of Autumn, sacrificing the tapped Underground Sea. Draw the other. Library 2.',
        '6. Cast Thassa\'s Oracle (Sea + Sea). Devotion 2 ≥ 2. You win.',
      ],
    }],
  },
  {
    id: 's04', title: 'Low on life', difficulty: 2, tags: ['main phase', 'life'],
    brief: 'Your main phase at 5 life. Doomsday will put you on 2, so Street Wraith (pay 2 life) would kill you.',
    hand: ['Ponder'],
    battlefield: [tapped(SEA), untapped(SEA), untapped(SEA), untapped('Island'), untapped('Lotus Petal')],
    graveyard: ['Dark Ritual'], stack: ['Doomsday'],
    life: 5, storm: 2, step: 'main', interaction: ['none'],
    references: [{
      pile: ['Consider', 'Daze', "Thassa's Oracle", 'Force of Will', 'Brainstorm'],
      why: 'With no life to spend, mana does the digging: Ponder into Consider, and Consider\'s surveil counts as a removed card. The Petal is the fourth mana.',
      line: [
        '1. Lock in: life 5 → 2. Library 5.',
        '2. Cast Ponder (Island). Keep the order. Draw Consider. Library 4.',
        '3. Cast Consider (Sea). Surveil Daze into the graveyard. Draw Thassa\'s Oracle. Library 2.',
        '4. Cast Thassa\'s Oracle (Sea + Lotus Petal for blue). Devotion 2 ≥ 2. You win at 2 life.',
      ],
    }],
  },
  {
    id: 's05', title: 'Mana from the pile', difficulty: 2, tags: ['main phase', 'lotus petal'],
    brief: 'Your main phase with only an Island untapped. Oracle is in hand, but you need two more blue mana and a way through the pile.',
    hand: ["Thassa's Oracle", 'Street Wraith', 'Edge of Autumn'],
    battlefield: [untapped('Island'), tapped(SEA), tapped(SEA)], graveyard: ['Duress', 'Dark Ritual'], stack: ['Doomsday'],
    life: 12, storm: 3, step: 'main', interaction: ['none'],
    references: [{
      pile: ['Consider', 'Lotus Petal', 'Lotus Petal', 'Brainstorm', 'Ponder'],
      why: 'The two cyclers in hand plus Consider reach three cards deep. Put the Petals where those draws land, and they pay for the Oracle.',
      line: [
        '1. Lock in: life 12 → 6. Library 5.',
        '2. Cycle Street Wraith (life 6 → 4). Draw Consider. Library 4.',
        '3. Cast Consider (Island). Surveil: keep Lotus Petal on top. Draw it. Library 3.',
        '4. Cycle Edge of Autumn, sacrificing a tapped Underground Sea. Draw the second Lotus Petal. Library 2.',
        '5. Cast both Petals and sacrifice them for blue. Cast Thassa\'s Oracle. Devotion 2 ≥ 2. You win.',
      ],
    }],
  },
  {
    id: 's06', title: "Lion's Eye Diamond timing", difficulty: 3, tags: ['main phase', 'LED'],
    brief: 'Your main phase with one Island untapped. Street Wraith and Consider in hand. Getting the Diamond\'s mana without discarding the Oracle is the whole puzzle.',
    hand: ['Street Wraith', 'Consider'],
    battlefield: [untapped('Island'), tapped(SEA), tapped(SEA)], graveyard: ['Dark Ritual'], stack: ['Doomsday'],
    life: 10, storm: 2, step: 'main', interaction: ['none'],
    references: [{
      pile: ["Lion's Eye Diamond", 'Daze', "Thassa's Oracle", 'Force of Will', 'Brainstorm'],
      why: 'Lion\'s Eye Diamond discards your hand, so crack it while Consider is on the stack and your hand is empty. The Oracle arrives after, with blue mana still floating.',
      line: [
        '1. Lock in: life 10 → 5. Library 5.',
        '2. Cycle Street Wraith (life 5 → 3). Draw Lion\'s Eye Diamond. Library 4.',
        '3. Cast Lion\'s Eye Diamond.',
        '4. Cast Consider (Island). With it on the stack, your hand is empty: crack the Diamond for three blue.',
        '5. Consider resolves. Surveil Daze into the graveyard. Draw Thassa\'s Oracle. Library 2.',
        '6. Cast Thassa\'s Oracle with two of the floating blue. Devotion 2 ≥ 2. You win.',
      ],
    }],
  },
  {
    id: 's07', title: 'They have Daze', difficulty: 2, tags: ['end step', 'daze'],
    brief: `${END_STEP} The opponent holds exactly one Daze.`,
    hand: [], battlefield: [tapped(SEA), tapped(SEA), tapped(SEA), untapped('Island')], graveyard: [], stack: ['Doomsday'],
    life: 18, storm: 1, step: 'oppEnd', interaction: ['daze'],
    references: [{
      pile: ['Consider', 'Street Wraith', "Thassa's Oracle", 'Force of Will', 'Ponder'],
      why: 'Four mana is exactly cantrip + Oracle + one for Daze. Whichever spell they Daze, you pay, and then they have nothing left.',
      line: [
        '1. Lock in: life 18 → 9. Library 5.',
        '2. Untap. Draw Consider. Library 4.',
        '3. Cast Consider (Island), keeping three Seas up. If they Daze it, pay with a Sea.',
        '4. Surveil: keep Street Wraith on top. Draw it. Library 3.',
        '5. Cycle Street Wraith (life 9 → 7). Abilities can\'t be Dazed. Draw Thassa\'s Oracle. Library 2.',
        '6. Cast Thassa\'s Oracle (two Seas). If they Daze it, pay with the last Sea. Devotion 2 ≥ 2. You win.',
      ],
    }],
  },
  {
    id: 's08', title: 'They have Force of Will', difficulty: 3, tags: ['end step', 'force of will'],
    brief: `${END_STEP} The opponent is tapped out but holds Force of Will and a blue card to pitch. You kept a Daze.`,
    hand: ['Daze'], battlefield: [tapped(SEA), tapped(SEA), tapped(SEA), untapped('Island')], graveyard: [], stack: ['Doomsday'],
    life: 16, storm: 1, step: 'oppEnd', interaction: ['force'],
    notes: ['The opponent tapped out on their turn: they can\'t pay for your Daze.'],
    references: [{
      pile: ['Street Wraith', 'Edge of Autumn', "Thassa's Oracle", 'Brainstorm', 'Ponder'],
      why: 'Dig with cycling only, because abilities can\'t be Forced. Then the Oracle is your only spell, and your Daze answers their Force.',
      line: [
        '1. Lock in: life 16 → 8. Library 5.',
        '2. Untap. Draw Street Wraith. Library 4.',
        '3. Cycle Street Wraith (life 8 → 6). Draw Edge of Autumn. Library 3.',
        '4. Cycle Edge of Autumn, sacrificing a Sea. Draw Thassa\'s Oracle. Library 2.',
        '5. Cast Thassa\'s Oracle (Sea + Sea). They Force it. Daze the Force by returning the Island; they can\'t pay.',
        '6. Oracle resolves. Devotion 2 ≥ 2. You win.',
      ],
    }],
  },
  {
    id: 's09', title: 'They have Stifle', difficulty: 3, tags: ['end step', 'stifle'],
    brief: `${END_STEP} The opponent holds Stifle with an Island open, and will Stifle whichever Oracle trigger would win.`,
    hand: ['Street Wraith'], battlefield: [tapped(SEA), untapped(SEA), untapped(SEA), untapped('Island')], graveyard: ['Dark Ritual'],
    stack: ['Doomsday'], life: 20, storm: 2, step: 'oppEnd', interaction: ['stifle'],
    references: [
      {
        pile: ["Thassa's Oracle", 'Street Wraith', "Thassa's Oracle", 'Force of Will', 'Brainstorm'],
        why: 'Make the first trigger a real threat so they must Stifle it. The second Oracle then counts both for devotion: 4.',
        line: [
          '1. Lock in: life 20 → 10. Library 5.',
          '2. Untap. Draw Thassa\'s Oracle. Library 4.',
          '3. Cycle the Street Wraith in hand (life 10 → 8). Draw Street Wraith. Library 3.',
          '4. Cycle it (life 8 → 6). Draw the second Oracle. Library 2.',
          '5. Cast the first Oracle (Sea + Sea). Devotion 2 ≥ 2, so they must Stifle the trigger.',
          '6. Cast the second Oracle (Sea + Island). Devotion 4 ≥ 2. You win.',
        ],
      },
      {
        pile: ["Thassa's Oracle", 'Street Wraith', 'Pact of Negation', 'Force of Will', 'Brainstorm'],
        why: 'Or protect the one trigger: Pact of Negation counters the Stifle for free, and you win before its upkeep cost comes due.',
        line: [
          '1. Lock in: life 20 → 10. Library 5.',
          '2. Untap. Draw Thassa\'s Oracle. Library 4.',
          '3. Cycle the Street Wraith in hand (life 10 → 8). Draw Street Wraith. Library 3.',
          '4. Cycle it (life 8 → 6). Draw Pact of Negation. Library 2.',
          '5. Cast Thassa\'s Oracle (Sea + Sea). They Stifle the trigger; counter the Stifle with Pact.',
          '6. The trigger resolves. Devotion 2 ≥ 2. You win.',
        ],
      },
    ],
  },
  {
    id: 's10', title: 'They have Mindbreak Trap', difficulty: 2, tags: ['end step', 'mindbreak trap', 'spell count'],
    brief: `${END_STEP} The opponent holds Mindbreak Trap: it is free once you cast a third spell in a turn.`,
    hand: [], battlefield: [tapped(SEA), untapped(SEA), untapped('Island')], graveyard: ['Dark Ritual'], stack: ['Doomsday'],
    life: 18, storm: 2, step: 'oppEnd', interaction: ['mindbreak'],
    notes: ['Dark Ritual and Doomsday were spells one and two, on their turn. Your turn starts the count again.'],
    references: [
      {
        pile: ['Consider', 'Street Wraith', "Thassa's Oracle", 'Force of Will', 'Brainstorm'],
        why: 'Count your spells: Consider and the Oracle are only two, so the Trap never becomes free.',
        line: [
          '1. Lock in: life 18 → 9. Library 5.',
          '2. Untap. Draw Consider. Library 4.',
          '3. Cast Consider (Island), spell one. Keep Street Wraith on top and draw it. Library 3.',
          '4. Cycle Street Wraith (life 9 → 7); cycling isn\'t casting. Draw Thassa\'s Oracle. Library 2.',
          '5. Cast Thassa\'s Oracle (Sea + Sea), spell two. Devotion 2 ≥ 2. You win.',
        ],
      },
      {
        pile: ['Street Wraith', 'Edge of Autumn', "Thassa's Oracle", 'Brainstorm', 'Ponder'],
        why: 'Or cast nothing but the Oracle: two cyclers do all the digging.',
        line: [
          '1. Lock in: life 18 → 9. Library 5.',
          '2. Untap. Draw Street Wraith. Library 4.',
          '3. Cycle Street Wraith (life 9 → 7). Draw Edge of Autumn. Library 3.',
          '4. Cycle Edge of Autumn, sacrificing the Island. Draw Thassa\'s Oracle. Library 2.',
          '5. Cast Thassa\'s Oracle (Sea + Sea), your only spell. Devotion 2 ≥ 2. You win.',
        ],
      },
    ],
  },
  {
    id: 's11', title: 'They have Surgical Extraction', difficulty: 3, tags: ['main phase', 'surgical', 'shuffle'],
    brief: 'Your main phase, land drop used. The opponent holds Surgical Extraction. Aimed at the Doomsday in your graveyard, it makes you shuffle your library: they can scramble your pile at any moment.',
    hand: ["Thassa's Oracle", 'Consider', 'Street Wraith'],
    battlefield: [tapped(SEA), untapped('Island'), untapped(SEA), untapped(SEA)], graveyard: ['Dark Ritual'], stack: ['Doomsday'],
    life: 12, storm: 2, step: 'main', interaction: ['surgical'], notes: ['Land drop used this turn.'],
    references: [{
      pile: ['Daze', 'Force of Will', 'Brainstorm', 'Ponder', 'Personal Tutor'],
      why: 'Build a pile where order doesn\'t matter: everything you need is already in hand, so the pile only has to be the right size. Leave the second Oracle out so it can never reach your graveyard and be extracted.',
      line: [
        '1. Lock in: life 12 → 6. Library 5, in any order (they may shuffle it).',
        '2. Cast Consider (Island). Surveil whatever is on top into the graveyard. Draw one. Library 3.',
        '3. Cycle Street Wraith (life 6 → 4). Draw one. Library 2.',
        '4. Cast Thassa\'s Oracle (Sea + Sea). Devotion 2 ≥ 2. You win, whatever order the pile was in.',
      ],
    }],
  },
  {
    id: 's12', title: 'They have removal: the perfect pile', difficulty: 3, tags: ['end step', 'removal', 'perfect pile'],
    brief: `${END_STEP} The opponent holds Swords to Plowshares and will exile the Oracle with its trigger on the stack. Your devotion then drops to 0.`,
    hand: ['Street Wraith'], battlefield: [tapped(SEA), untapped(SEA), untapped(SEA), untapped('Island')], graveyard: ['Dark Ritual'],
    stack: ['Doomsday'], life: 18, storm: 2, step: 'oppEnd', interaction: ['removal'],
    references: [{
      pile: ['Consider', 'Brainstorm', 'Edge of Autumn', "Thassa's Oracle", 'Daze'],
      why: 'Against removal, two cards left is not enough: devotion becomes 0 once the Oracle leaves. Draw the whole pile so 0 ≥ 0 still wins. The last card drawn is a Daze, in case they also have a counter.',
      line: [
        '1. Lock in: life 18 → 9. Library 5.',
        '2. Untap. Draw Consider. Library 4.',
        '3. Cast Consider (Island). Surveil Brainstorm into the graveyard. Draw Edge of Autumn. Library 2.',
        '4. Cycle the Street Wraith in hand (life 9 → 7). Draw Thassa\'s Oracle. Library 1.',
        '5. Cycle Edge of Autumn, sacrificing the tapped Island. Draw Daze. Library 0.',
        '6. Cast Thassa\'s Oracle (Sea + Sea). Even if they exile it in response, X = 0 ≥ 0 cards. You win.',
      ],
    }],
  },
];
