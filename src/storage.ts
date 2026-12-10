import type { CardDef } from './cards/types';
import type { DeckList } from './decklist';
import { DEFAULT_LIST_ID, DEFAULT_LIST_NAME, DEFAULT_LIST_TEXT } from './defaultList';
import { validateTemplate } from './scenarios/build';
import type { ScenarioTemplate } from './scenarios/types';

export type Grade = 'got' | 'close' | 'missed';
export const GRADES: Grade[] = ['got', 'close', 'missed'];

export interface Store {
  /** Always starts with the read-only default list. */
  lists(): DeckList[];
  saveList(l: DeckList): void;
  deleteList(id: string): void;
  activeListId(): string;
  setActiveList(id: string): void;
  grade(scenarioId: string): { grade: Grade; at: string } | undefined;
  setGrade(scenarioId: string, g: Grade): void;
  flag(scenarioId: string): { note: string; at: string } | undefined;
  setFlag(scenarioId: string, note: string): void;
  clearFlag(scenarioId: string): void;
  customScenarios(): ScenarioTemplate[];
  saveCustomScenario(t: ScenarioTemplate): void;
  deleteCustomScenario(id: string): void;
}

const KEYS = { lists: 'dt.v1.lists', active: 'dt.v1.active', grades: 'dt.v1.grades', flags: 'dt.v1.flags', custom: 'dt.v1.custom' };

export const DEFAULT_LIST: DeckList = { id: DEFAULT_LIST_ID, name: DEFAULT_LIST_NAME, text: DEFAULT_LIST_TEXT, customCards: [] };

/** Local time as "YYYY-MM-DD HH:mm". */
export function stamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === 'string';

function isCard(x: unknown): x is CardDef {
  return isObj(x) && isStr(x.name) && isStr(x.cost) && typeof x.mv === 'number' && Array.isArray(x.types) && isStr(x.text) && Array.isArray(x.tags);
}
function isList(x: unknown): x is DeckList {
  return isObj(x) && isStr(x.id) && x.id !== '' && isStr(x.name) && isStr(x.text) && Array.isArray(x.customCards) && x.customCards.every(isCard);
}

function defaultBackend(): Storage | null {
  try {
    const ls = globalThis.localStorage;
    return ls ?? null;
  } catch {
    return null;
  }
}

export function createStore(backend: Storage | null | undefined = defaultBackend()): Store {
  const cache = new Map<string, unknown>();

  function read<T>(key: string, fallback: T, clean: (raw: unknown) => T): T {
    if (cache.has(key)) return cache.get(key) as T;
    let value = fallback;
    try {
      const raw = backend?.getItem(key);
      if (raw != null) value = clean(JSON.parse(raw));
    } catch {
      value = fallback;
    }
    cache.set(key, value);
    return value;
  }
  function write(key: string, value: unknown): void {
    cache.set(key, value);
    try { backend?.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked: keep the in-memory copy */ }
  }

  const userLists = () => read<DeckList[]>(KEYS.lists, [], (r) => (Array.isArray(r) ? r.filter(isList).filter((l) => l.id !== DEFAULT_LIST_ID) : []));
  const grades = () => read<Record<string, { grade: Grade; at: string }>>(KEYS.grades, {}, (r) => {
    const out: Record<string, { grade: Grade; at: string }> = {};
    if (isObj(r)) for (const [k, v] of Object.entries(r)) if (isObj(v) && GRADES.includes(v.grade as Grade) && isStr(v.at)) out[k] = { grade: v.grade as Grade, at: v.at };
    return out;
  });
  const flags = () => read<Record<string, { note: string; at: string }>>(KEYS.flags, {}, (r) => {
    const out: Record<string, { note: string; at: string }> = {};
    if (isObj(r)) for (const [k, v] of Object.entries(r)) if (isObj(v) && isStr(v.note) && isStr(v.at)) out[k] = { note: v.note, at: v.at };
    return out;
  });
  const custom = () => read<ScenarioTemplate[]>(KEYS.custom, [], (r) => {
    if (!Array.isArray(r)) return [];
    const extra = userLists().flatMap((l) => l.customCards);
    return r.flatMap((t) => { const v = validateTemplate(t, extra); return v.ok ? [v.template] : []; });
  });

  return {
    lists: () => [DEFAULT_LIST, ...userLists()],
    saveList(l) {
      if (l.id === DEFAULT_LIST_ID) return;
      const ls = userLists();
      const i = ls.findIndex((x) => x.id === l.id);
      write(KEYS.lists, i >= 0 ? ls.map((x, j) => (j === i ? l : x)) : [...ls, l]);
    },
    deleteList(id) {
      if (id === DEFAULT_LIST_ID) return;
      write(KEYS.lists, userLists().filter((l) => l.id !== id));
    },
    activeListId() {
      const id = read<string>(KEYS.active, DEFAULT_LIST_ID, (r) => (isStr(r) ? r : DEFAULT_LIST_ID));
      return userLists().some((l) => l.id === id) ? id : DEFAULT_LIST_ID;
    },
    setActiveList: (id) => write(KEYS.active, id),
    grade: (id) => grades()[id],
    setGrade: (id, g) => write(KEYS.grades, { ...grades(), [id]: { grade: g, at: stamp() } }),
    flag: (id) => flags()[id],
    setFlag: (id, note) => write(KEYS.flags, { ...flags(), [id]: { note, at: stamp() } }),
    clearFlag(id) {
      const f = { ...flags() };
      delete f[id];
      write(KEYS.flags, f);
    },
    customScenarios: () => custom(),
    saveCustomScenario(t) {
      const cs = custom();
      const i = cs.findIndex((x) => x.id === t.id);
      write(KEYS.custom, i >= 0 ? cs.map((x, j) => (j === i ? t : x)) : [...cs, t]);
    },
    deleteCustomScenario: (id) => write(KEYS.custom, custom().filter((t) => t.id !== id)),
  };
}
