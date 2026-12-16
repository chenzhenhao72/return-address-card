import { writeFile } from 'node:fs/promises';
import { renderPNG } from '../index.mjs';
import * as fixtures from './fixtures.mjs';

for (const [name, input] of Object.entries(fixtures)) {
  const png = await renderPNG(input);
  await writeFile(new URL(name + '.png', import.meta.url), png);
}
