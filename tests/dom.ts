// Shared helpers for jsdom UI tests.
import { createStore, type Store } from '../src/storage';

export interface Dom { root: HTMLElement; store: Store }

/** Fresh page, empty hash and an in-memory store. jsdom has no scrollTo, so stub it. */
export function freshDom(): Dom {
  document.body.innerHTML = '<div id="app"></div>';
  window.location.hash = '';
  window.scrollTo = () => {};
  return { root: document.getElementById('app')!, store: createStore(null) };
}

export function all(root: ParentNode, sel: string): HTMLElement[] { return [...root.querySelectorAll<HTMLElement>(sel)]; }

export function one(root: ParentNode, sel: string): HTMLElement {
  const el = root.querySelector<HTMLElement>(sel);
  if (!el) throw new Error(`no element for ${sel}`);
  return el;
}

export function buttonIn(within: ParentNode, text: string): HTMLButtonElement {
  const b = [...within.querySelectorAll('button')].find((x) => x.textContent?.trim() === text);
  if (!b) throw new Error(`no button "${text}"`);
  return b;
}

export function type(el: HTMLElement, value: string): void {
  (el as HTMLInputElement).value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
