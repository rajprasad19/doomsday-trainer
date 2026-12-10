import { describe, expect, test } from 'vitest';
import { DEFAULT_LIST_ID } from '../src/defaultList';
import { STARTER_SCENARIOS } from '../src/scenarios/starter';
import { createStore } from '../src/storage';

class MemStorage implements Storage {
  data = new Map<string, string>();
  get length() { return this.data.size; }
  clear() { this.data.clear(); }
  getItem(k: string) { return this.data.get(k) ?? null; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  removeItem(k: string) { this.data.delete(k); }
  setItem(k: string, v: string) { this.data.set(k, v); }
}

class ThrowingStorage extends MemStorage {
  override getItem(): string | null { throw new Error('denied'); }
  override setItem(): void { throw new Error('quota'); }
}

const myList = { id: 'mine', name: 'Mine', text: '4 Doomsday', customCards: [] };

describe('createStore', () => {
  test('works with null backend (in memory)', () => {
    const s = createStore(null);
    s.saveList(myList);
    expect(s.lists().map((l) => l.id)).toEqual([DEFAULT_LIST_ID, 'mine']);
  });

  test('backend that throws on getItem/setItem still works for the session', () => {
    const s = createStore(new ThrowingStorage());
    s.setGrade('s01', 'got');
    expect(s.grade('s01')?.grade).toBe('got');
  });

  test('corrupt JSON in any key → defaults', () => {
    const b = new MemStorage();
    for (const k of ['dt.v1.lists', 'dt.v1.active', 'dt.v1.grades', 'dt.v1.flags', 'dt.v1.custom']) b.setItem(k, '{not json');
    const s = createStore(b);
    expect(s.lists().map((l) => l.id)).toEqual([DEFAULT_LIST_ID]);
    expect(s.activeListId()).toBe(DEFAULT_LIST_ID);
    expect(s.grade('s01')).toBeUndefined();
    expect(s.customScenarios()).toEqual([]);
  });

  test('wrong-shaped JSON → defaults', () => {
    const b = new MemStorage();
    b.setItem('dt.v1.lists', JSON.stringify([{ id: 3 }, myList]));
    b.setItem('dt.v1.grades', JSON.stringify({ s01: { grade: 'great', at: 'x' }, s02: { grade: 'missed', at: '2026-12-09 10:00' } }));
    const s = createStore(b);
    expect(s.lists().map((l) => l.id)).toEqual([DEFAULT_LIST_ID, 'mine']);
    expect(s.grade('s01')).toBeUndefined();
    expect(s.grade('s02')?.grade).toBe('missed');
  });

  test('default list always first and undeletable', () => {
    const s = createStore(new MemStorage());
    s.deleteList(DEFAULT_LIST_ID);
    s.saveList({ ...myList, id: DEFAULT_LIST_ID, text: 'hijack' });
    expect(s.lists()[0]?.id).toBe(DEFAULT_LIST_ID);
    expect(s.lists()[0]?.text).not.toBe('hijack');
  });

  test('saveList persists across stores and updates in place', () => {
    const b = new MemStorage();
    createStore(b).saveList(myList);
    const s = createStore(b);
    s.saveList({ ...myList, name: 'Renamed' });
    expect(createStore(b).lists().map((l) => l.name)).toEqual([expect.any(String), 'Renamed']);
  });

  test('active id pointing to deleted list → default', () => {
    const b = new MemStorage();
    const s = createStore(b);
    s.saveList(myList);
    s.setActiveList('mine');
    expect(createStore(b).activeListId()).toBe('mine');
    s.deleteList('mine');
    expect(createStore(b).activeListId()).toBe(DEFAULT_LIST_ID);
    b.setItem('dt.v1.active', JSON.stringify('ghost'));
    expect(createStore(b).activeListId()).toBe(DEFAULT_LIST_ID);
  });

  test('grades and flags round-trip with a local timestamp', () => {
    const b = new MemStorage();
    const s = createStore(b);
    s.setGrade('spot:abc', 'close');
    s.setFlag('s03', 'line 4 looks wrong');
    const t = createStore(b);
    expect(t.grade('spot:abc')).toEqual({ grade: 'close', at: expect.stringMatching(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/) });
    expect(t.flag('s03')?.note).toBe('line 4 looks wrong');
    t.clearFlag('s03');
    expect(createStore(b).flag('s03')).toBeUndefined();
  });

  test('custom scenarios failing validateTemplate are dropped on load', () => {
    const b = new MemStorage();
    const good = { ...STARTER_SCENARIOS[0]!, id: 'c1', title: 'Mine' };
    b.setItem('dt.v1.custom', JSON.stringify([good, { ...good, id: 'c2', hand: ['Not A Card'] }]));
    const s = createStore(b);
    expect(s.customScenarios().map((t) => t.id)).toEqual(['c1']);
    s.deleteCustomScenario('c1');
    expect(createStore(b).customScenarios()).toEqual([]);
  });
});
