import type { ReferenceAnswer } from '../scenarios/types';

// A flag lives in one browser. This turns it into text the author can receive:
// a prefilled GitHub issue, or a report to copy into any chat.

export const ISSUES_URL = 'https://github.com/rajprasad19/doomsday-trainer/issues/new';

export interface FlagReport { title: string; body: string }

export function flagReport(
  drill: { key: string; title: string }, note: string, pile: string[] | undefined,
  references: readonly Pick<ReferenceAnswer, 'pile'>[], deck: string,
): FlagReport {
  return {
    title: `Flag: ${drill.key} ${drill.title}`,
    body: [
      `Drill: ${drill.key} (${drill.title})`,
      `Deck: ${deck}`,
      `What looks wrong: ${note || '(no note)'}`,
      `My pile: ${pile ? pile.join(', ') : '(not locked in)'}`,
      ...references.map((r, i) => `Answer ${i + 1}: ${r.pile.join(', ')}`),
      '',
      'Sent from the Report button in Doomsday Trainer.',
    ].join('\n'),
  };
}

export function issueUrl(r: FlagReport): string {
  return `${ISSUES_URL}?${new URLSearchParams({ title: r.title, body: r.body })}`;
}
