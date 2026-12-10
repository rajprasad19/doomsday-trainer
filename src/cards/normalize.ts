/** Loose key for card names: front face only, no case, accents, apostrophes or punctuation. */
export function normalizeName(s: string): string {
  const front = s.split('//')[0] ?? '';
  return front
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
