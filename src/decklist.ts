import { CARD_DATA } from './cards/data';
import { findCard, normalizeName } from './cards/index';
import type { CardDef } from './cards/types';

export interface DeckEntry { count: number; name: string; known: boolean }
export interface ParseIssue { line: number; text: string; message: string }
export interface ParseResult {
  main: DeckEntry[];
  side: DeckEntry[];
  errors: ParseIssue[];
  warnings: string[];
  /** Names that matched no card, in first-seen order. */
  unknown: string[];
  /** Typed unknown name → closest known card name. */
  suggestions: Record<string, string>;
}
export interface DeckList { id: string; name: string; text: string; customCards: CardDef[] }

const ENTRY = /^(\d+)x?\s+(.+?)(?:\s+\([A-Za-z0-9]{2,6}\)(?:\s+\S+)?)?$/;
const HEADER = /^(deck|main|maindeck|mainboard|sideboard|companion|commander)\s*:?$/i;

export function parseDecklist(text: string, extra: readonly CardDef[] = []): ParseResult {
  const result: ParseResult = { main: [], side: [], errors: [], warnings: [], unknown: [], suggestions: {} };
  const lines = text.split(/\r?\n/);
  const hasSideHeader = lines.some((l) => /^\s*sideboard\s*:?\s*$/i.test(l));
  let section: 'main' | 'side' = 'main';

  lines.forEach((raw, i) => {
    let line = raw.trim();
    if (line === '') {
      if (!hasSideHeader && section === 'main' && result.main.length > 0) section = 'side';
      return;
    }
    if (line.startsWith('//') || line.startsWith('#')) return;

    const header = HEADER.exec(line);
    if (header) {
      const h = header[1]!.toLowerCase();
      if (h === 'commander') {
        result.errors.push({ line: i + 1, text: raw.trim(), message: "Commander lists aren't Legacy lists" });
      }
      section = h === 'sideboard' || h === 'companion' ? 'side' : 'main';
      return;
    }

    let target = section;
    const sb = /^SB:\s*/i.exec(line);
    if (sb) { target = 'side'; line = line.slice(sb[0].length); }

    const m = ENTRY.exec(line);
    if (!m) {
      result.errors.push({ line: i + 1, text: raw.trim(), message: "Couldn't read this line" });
      return;
    }
    const count = Number(m[1]);
    const typed = m[2]!.trim();
    const def = findCard(typed, extra);
    const name = def ? def.name : typed;
    const list = target === 'main' ? result.main : result.side;
    const existing = list.find((e) => normalizeName(e.name) === normalizeName(name));
    if (existing) existing.count += count;
    else list.push({ count, name, known: Boolean(def) });
  });

  for (const e of [...result.main, ...result.side]) {
    if (!e.known && !result.unknown.includes(e.name)) {
      result.unknown.push(e.name);
      const s = suggest(e.name, extra);
      if (s) result.suggestions[e.name] = s;
    }
  }

  const mainCount = result.main.reduce((n, e) => n + e.count, 0);
  if (mainCount < 60) result.warnings.push(`Main deck has ${mainCount} cards (Legacy needs at least 60)`);

  const copies = new Map<string, number>();
  for (const e of [...result.main, ...result.side]) copies.set(e.name, (copies.get(e.name) ?? 0) + e.count);
  for (const [name, n] of copies) {
    const def = findCard(name, extra);
    const isBasic = def?.subtypes?.startsWith('Basic') ?? false;
    if (n > 4 && !isBasic) result.warnings.push(`${n} copies of ${name} (the limit is 4)`);
  }
  return result;
}

function suggest(typed: string, extra: readonly CardDef[]): string | undefined {
  const key = normalizeName(typed);
  let best: { name: string; d: number } | undefined;
  for (const c of [...CARD_DATA, ...extra]) {
    const d = levenshtein(key, normalizeName(c.name), 2);
    if (d <= 2 && (!best || d < best.d)) best = { name: c.name, d };
  }
  return best?.name;
}

/** Edit distance, giving up early (returns max + 1) once it can't be ≤ max. */
function levenshtein(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length]!;
}

export function formatDecklist(r: Pick<ParseResult, 'main' | 'side'>): string {
  const lines = r.main.map((e) => `${e.count} ${e.name}`);
  if (r.side.length) lines.push('', 'Sideboard', ...r.side.map((e) => `${e.count} ${e.name}`));
  return lines.join('\n') + '\n';
}

export function expandMain(r: Pick<ParseResult, 'main'>): string[] {
  return r.main.flatMap((e) => Array.from({ length: e.count }, () => e.name));
}
