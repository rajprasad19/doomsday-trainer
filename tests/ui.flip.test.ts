// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { capture, play } from '../src/ui/flip';

/** Place `[data-id]` elements at fixed rects (jsdom has no layout). */
function stub(el: HTMLElement, x: number, y: number) {
  el.getBoundingClientRect = () => ({ x, y, left: x, top: y, width: 62, height: 80, right: x + 62, bottom: y + 80, toJSON: () => ({}) }) as DOMRect;
}
function setMotion(reduce: boolean) {
  window.matchMedia = ((q: string) => ({ matches: reduce && q.includes('reduce'), media: q })) as unknown as typeof window.matchMedia;
}
afterEach(() => { document.body.innerHTML = ''; });

function scene() {
  const root = document.createElement('div');
  root.innerHTML = '<button data-id="a"></button><button data-id="b"></button>';
  document.body.append(root);
  const [a, b] = [...root.querySelectorAll<HTMLElement>('[data-id]')];
  stub(a!, 0, 0);
  stub(b!, 100, 0);
  const before = capture(root);
  // Redraw: a moves down 200px, b stays.
  root.innerHTML = '<button data-id="a"></button><button data-id="b"></button>';
  const [a2, b2] = [...root.querySelectorAll<HTMLElement>('[data-id]')];
  stub(a2!, 0, 200);
  stub(b2!, 100, 0);
  return { root, before, a2: a2!, b2: b2! };
}

test('a moved element starts from where it was; an unmoved one does not move', () => {
  setMotion(false);
  const { root, before, a2, b2 } = scene();
  play(root, before);
  expect(a2.style.transform).toBe('translate(0px, -200px)');
  expect(b2.style.transform).toBe('');
});

test('reduced motion: no transform at all', () => {
  setMotion(true);
  const { root, before, a2 } = scene();
  play(root, before);
  expect(a2.style.transform).toBe('');
});

test('capture reads every [data-id]', () => {
  setMotion(false);
  const { before } = scene();
  expect([...before.keys()]).toEqual(['a', 'b']);
});
