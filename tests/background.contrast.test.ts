import { existsSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, test } from 'vitest';
import { AA, lowestTint, readTheme, worstContrast, type RGB } from '../scripts/contrast.ts';

// Every text colour that sits straight on a tinted background must reach AA over every pixel of the real art.
// The art only exists once the Card art workflow has run, which also runs this file before it commits.
const FILE = new URL('../src/cards/background.generated.json', import.meta.url);
const CSS = new URL('../src/ui/styles.css', import.meta.url);

async function pixels(): Promise<Uint8Array> {
  const { image } = JSON.parse(readFileSync(FILE, 'utf8')) as { image: string };
  const raw = await sharp(Buffer.from(image.split(',')[1]!, 'base64')).removeAlpha().raw().toBuffer();
  // Each distinct colour once: blurred art repeats a lot, and the worst pixel is the same either way.
  const seen = new Set<number>();
  for (let i = 0; i + 2 < raw.length; i += 3) seen.add((raw[i]! << 16) | (raw[i + 1]! << 8) | raw[i + 2]!);
  return Uint8Array.from([...seen].flatMap((c) => [c >> 16, (c >> 8) & 255, c & 255]));
}

describe.skipIf(!existsSync(FILE))('the Doomsday background stays readable', { timeout: 60_000 }, () => {
  const theme = readTheme(readFileSync(CSS, 'utf8'));
  const report = (name: string, ratios: Record<string, number>, lowest: number | undefined) =>
    `${name}: ${Object.entries(ratios).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}; lowest passing tint: ${lowest === undefined ? 'none' : `${lowest}%`}`;

  for (const mode of ['light', 'dark'] as const) {
    test(`the pages (${mode} theme) at --art-tint-page`, async () => {
      const px = await pixels();
      const { bg, texts } = theme.page[mode];
      const ratios = Object.fromEntries(Object.entries(texts).map(([k, c]) => [k, worstContrast(px, bg, theme.tints.page, c)]));
      const ok = Object.values(ratios).every((r) => r >= AA);
      expect(ok, report(`page ${mode}`, ratios, ok ? undefined : lowestTint(px, bg, Object.values(texts) as RGB[]))).toBe(true);
    });
  }

  test('the table at --art-tint-mat, with and without its lamp highlight', async () => {
    const px = await pixels();
    const { felt, texts, highlight } = theme.mat;
    const ratios = Object.fromEntries(Object.entries(texts).map(([k, c]) => [k, worstContrast(px, felt, theme.tints.mat, c, highlight)]));
    const ok = Object.values(ratios).every((r) => r >= AA);
    expect(ok, report('table', ratios, ok ? undefined : lowestTint(px, felt, Object.values(texts) as RGB[], highlight))).toBe(true);
  });
});
