import { INTERACTIONS, INTERACTION_IDS } from '../interactions';
import { seedFromCode } from '../scenarios/random';
import type { InteractionId } from '../state';
import type { App } from './app';
import { h } from './dom';
import { footer, screenHeader } from './home';

// Screen state that survives re-renders while the page is open.
type PassChoice = 'random' | 'no' | 'yes';
const ui = { pass: 'random' as PassChoice, picked: new Set<InteractionId>(), spotError: '' };

export function resetSpotState(): void {
  Object.assign(ui, { pass: 'random', picked: new Set<InteractionId>(), spotError: '' });
}

export function renderSpot(root: HTMLElement, app: App): void {
  const rerender = () => app.render();
  const stepSelect = h('select', {
    id: 'spot-pass', 'aria-label': 'Turn',
    onchange: (e: Event) => { ui.pass = (e.target as HTMLSelectElement).value as PassChoice; },
  },
  h('option', { value: 'random', selected: ui.pass === 'random' }, 'Random'),
  h('option', { value: 'no', selected: ui.pass === 'no' }, 'Win this turn'),
  h('option', { value: 'yes', selected: ui.pass === 'yes' }, 'May pass the turn'));
  const chips = INTERACTION_IDS.filter((id) => id !== 'none').map((id) => {
    const on = ui.picked.has(id);
    return h('button', {
      class: `chip${on ? ' on' : ''}`, 'aria-pressed': String(on), title: INTERACTIONS[id].text,
      onclick: () => { if (on) ui.picked.delete(id); else ui.picked.add(id); rerender(); },
    }, INTERACTIONS[id].label);
  });
  const codeInput = h('input', { id: 'spot-code', class: 'code', placeholder: 'e.g. 3k9x2a', autocomplete: 'off', 'aria-label': 'Spot code' }) as HTMLInputElement;
  const deal = (seed: number) => {
    const err = app.startSpot(seed, { pass: ui.pass === 'random' ? 'random' : ui.pass === 'yes', interaction: ui.picked.size ? [...ui.picked] : 'random' });
    ui.spotError = err ?? '';
    if (err) rerender();
  };

  root.append(
    screenHeader(app, 'Random spot'),
    h('main', { class: 'spot' },
      h('section', { class: 'panel spot-panel' },
        h('p', { class: 'hint' }, `A hand dealt from ${app.list.name}, with Doomsday and the mana to cast it. You check these yourself.`),
        h('div', { class: 'row' }, stepSelect),
        h('div', { class: 'chips', role: 'group', 'aria-label': 'Opponent interaction (none picked = random)' }, chips),
        h('p', { class: 'hint small' }, ui.picked.size ? 'Opponent has the interaction you picked.' : 'No interaction picked: it will be random.'),
        h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => deal(randomSeed()) }, 'Deal a random spot')),
        h('div', { class: 'row' }, codeInput, h('button', {
          onclick: () => {
            const seed = seedFromCode(codeInput.value);
            if (seed === undefined) { ui.spotError = 'That code isn\'t valid: codes are 1 to 7 letters and digits.'; rerender(); return; }
            deal(seed);
          },
        }, 'Replay code')),
        ui.spotError ? h('p', { class: 'error', role: 'alert' }, ui.spotError) : null,
      ),
    ),
    footer(),
  );
}

function randomSeed(): number {
  try {
    return crypto.getRandomValues(new Uint32Array(1))[0]!;
  } catch {
    return Math.floor(Math.random() * 0xffffffff);
  }
}
