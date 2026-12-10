// Runs in the page: every tile whose name has a word split across lines, sticks out of the tile,
// or is taller than the tile. A break at a hyphen or a soft hyphen is a break between words.
export function brokenNames() {
  const found = [];
  for (const t of document.querySelectorAll('.tile')) {
    const el = t.querySelector('.tile-name');
    const text = el.firstChild;
    const where = `${t.dataset.name}${t.classList.contains('tapped') ? ' (tapped)' : ''}`;
    if (el.scrollWidth > el.clientWidth + 0.5) found.push(`${where}: sticks out (${el.scrollWidth} > ${el.clientWidth})`);
    const s = text.textContent;
    for (const m of s.matchAll(/[^\s\u00AD-]+/g)) {
      // The line a letter ends up on. A letter just after a break also reports a box on the line
      // before (the hyphen drawn there), so take its lowest box.
      const line = (i) => {
        const r = document.createRange();
        r.setStart(text, i);
        r.setEnd(text, i + 1);
        return Math.max(...[...r.getClientRects()].map((x) => Math.round(x.top)));
      };
      const lines = new Set([line(m.index), line(m.index + m[0].length - 1)]);
      if (lines.size > 1) found.push(`${where}: "${m[0]}" split across lines`);
    }
    const bar = el.getBoundingClientRect();
    if (bar.top < t.getBoundingClientRect().top) found.push(`${where}: name taller than the tile`);
  }
  return found;
}
