import type { Background } from '../cards/background';

/** Put Doomsday's art behind the pages and the table (styles.css tints it), or take it away. */
export function applyBackground(el: HTMLElement, bg: Background | undefined): void {
  if (bg) el.style.setProperty('--doomsday-art', `url("${bg.image}")`);
  else el.style.removeProperty('--doomsday-art');
}
