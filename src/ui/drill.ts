import type { App } from './app';
import { h } from './dom';

// Placeholder until Task 10 builds the sandbox.
export function renderDrill(root: HTMLElement, app: App): void {
  const d = app.drill!;
  root.append(
    h('header', { class: 'top' }, h('button', { class: 'back', onclick: () => app.go('home') }, '← Drills'), h('h1', {}, d.title)),
    h('main', {}, h('p', { class: 'brief' }, d.brief)),
  );
}
