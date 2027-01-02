import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, it } from 'vitest';

// Electron makes the name of the data folder from it, and the volumes of the works have the mark of
// that folder in their names: with another name the person's repositories and works are not found.
it('keeps the name that the folder of the data is made from', async () => {
  const text = await readFile(join(import.meta.dirname, '../package.json'), 'utf8');
  expect(JSON.parse(text)).toMatchObject({ productName: 'Monster Oven' });
});
