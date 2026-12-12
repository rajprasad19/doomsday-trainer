// Readability over the Doomsday background: WCAG contrast of each text colour against every pixel of the
// art once it is tinted, the way the browser layers a translucent colour over an image (in sRGB).

export type RGB = [number, number, number];

export const AA = 4.5;
/** The weakest tint the page may use, whatever the art allows. */
export const MIN_TINT = 60;

export function hex(c: string): RGB {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c.trim());
  if (!m) throw new Error(`not a #rrggbb colour: ${c}`);
  return [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)];
}

const channel = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export function luminance([r, g, b]: RGB): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** `tint` at opacity `alpha` (0–1) over `pixel`. */
export function tintOver(pixel: RGB, tint: RGB, alpha: number): RGB {
  return [0, 1, 2].map((i) => alpha * tint[i]! + (1 - alpha) * pixel[i]!) as RGB;
}

/**
 * The lowest contrast `text` has against any pixel (RGB triples) under the tint. With `highlight`, white at
 * that opacity may also lie on top (the table's soft lamp light), and the worse of the two counts.
 */
export function worstContrast(pixels: Uint8Array, tint: RGB, alpha: number, text: RGB, highlight = 0): number {
  const white: RGB = [255, 255, 255];
  const textLum = luminance(text);
  let worst = Infinity;
  for (let i = 0; i + 2 < pixels.length; i += 3) {
    const under = tintOver([pixels[i]!, pixels[i + 1]!, pixels[i + 2]!], tint, alpha);
    for (const bg of highlight ? [under, tintOver(under, white, highlight)] : [under]) {
      const l = luminance(bg);
      const ratio = (Math.max(l, textLum) + 0.05) / (Math.min(l, textLum) + 0.05);
      if (ratio < worst) worst = ratio;
    }
  }
  return worst;
}

/** The smallest whole-percent tint, from MIN_TINT up, at which every text colour reaches AA; undefined if none. */
export function lowestTint(pixels: Uint8Array, tint: RGB, texts: RGB[], highlight = 0): number | undefined {
  for (let p = MIN_TINT; p <= 100; p++) {
    if (texts.every((t) => worstContrast(pixels, tint, p / 100, t, highlight) >= AA)) return p;
  }
  return undefined;
}

export interface Theme {
  page: Record<'light' | 'dark', { bg: RGB; texts: Record<'ink' | 'muted' | 'accent', RGB> }>;
  mat: { felt: RGB; texts: Record<'felt-ink' | 'felt-muted' | 'felt-gold', RGB>; highlight: number };
  tints: { page: number; mat: number };
}

/** The colours and tints the background check needs, read from styles.css so the two can't drift apart. */
export function readTheme(css: string): Theme {
  const pair = (name: string): [RGB, RGB] => {
    const m = new RegExp(`--${name}:\\s*light-dark\\((#[0-9a-f]{6}),\\s*(#[0-9a-f]{6})\\)`, 'i').exec(css);
    if (!m) throw new Error(`styles.css: no light-dark --${name}`);
    return [hex(m[1]!), hex(m[2]!)];
  };
  const one = (name: string): RGB => {
    const m = new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(css);
    if (!m) throw new Error(`styles.css: no --${name}`);
    return hex(m[1]!);
  };
  const percent = (name: string): number => {
    const m = new RegExp(`--${name}:\\s*(\\d+)%`).exec(css);
    if (!m) throw new Error(`styles.css: no --${name}`);
    return Number(m[1]) / 100;
  };
  const lamp = /\.mat\s*\{[^}]*radial-gradient\([^;]*rgba\(255,\s*255,\s*255,\s*([\d.]+)\)/.exec(css);
  if (!lamp) throw new Error('styles.css: no white highlight on .mat');
  const side = (i: 0 | 1) => ({
    bg: pair('bg')[i],
    texts: { ink: pair('ink')[i], muted: pair('muted')[i], accent: pair('accent')[i] },
  });
  return {
    page: { light: side(0), dark: side(1) },
    mat: { felt: one('felt'), texts: { 'felt-ink': one('felt-ink'), 'felt-muted': one('felt-muted'), 'felt-gold': one('felt-gold') }, highlight: Number(lamp[1]) },
    tints: { page: percent('art-tint-page'), mat: percent('art-tint-mat') },
  };
}
