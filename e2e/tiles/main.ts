// Every built-in card as a table tile, for e2e/names.mjs: one untapped and one tapped of each.
import '../../src/ui/styles.css';
import { CARD_DATA } from '../../src/cards/data';
import { fitNames } from '../../src/ui/fitNames';
import { tile } from '../../src/ui/tile';

const zone = document.getElementById('tiles')!;
const names = [...new Set(CARD_DATA.map((c) => c.name))];
names.forEach((name, i) => {
  for (const tapped of [false, true]) zone.append(tile({ id: `${i}${tapped ? 't' : ''}`, name, tapped }, { extra: [], onTap: () => {} }));
});
fitNames(zone);
document.body.dataset.ready = 'true';
