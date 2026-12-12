/** The page background: Doomsday's art from its oldest printing, softened, as a WebP data URI. */
export interface Background { image: string; artist: string; set: string }

// Written by `npm run fetch-art` (the Card art workflow); absent, the pages keep their flat colours.
const files = import.meta.glob<Background>('./background.generated.json', { eager: true, import: 'default' });

export function background(): Background | undefined {
  return files['./background.generated.json'];
}
