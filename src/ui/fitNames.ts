const MIN_SCALE = 0.75;
const STEP = 0.05;

/**
 * Shrinks each tile name that sticks out of its tile until its longest word fits, measured by the
 * browser on the device's own font. Never below 75%; a word still too long then wraps where it must.
 */
export function fitNames(root: ParentNode): void {
  for (const el of root.querySelectorAll<HTMLElement>('.tile-name')) {
    el.style.removeProperty('--name-scale');
    el.classList.remove('name-wrap');
    let scale = 1;
    while (el.scrollWidth > el.clientWidth && scale > MIN_SCALE) {
      scale = Math.max(MIN_SCALE, Math.round((scale - STEP) * 100) / 100);
      el.style.setProperty('--name-scale', String(scale));
    }
    if (el.scrollWidth > el.clientWidth) el.classList.add('name-wrap');
  }
}
