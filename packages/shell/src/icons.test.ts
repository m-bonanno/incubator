import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const ICONS = join(import.meta.dirname, '../icons');
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');

/** A PNG says its width at byte 16 and its height at byte 20. */
function sizeOf(png: Buffer): readonly number[] {
  expect(png.subarray(0, PNG.length)).toEqual(PNG);
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

it('has a picture of its own for each size at which Windows shows it', async () => {
  const ico = await readFile(join(ICONS, 'icon.ico'));
  const sizes = Array.from({ length: ico.readUInt16LE(4) }, (_, index) => {
    const entry = 6 + 16 * index;
    return sizeOf(ico.subarray(ico.readUInt32LE(entry + 12)));
  });
  expect(sizes).toEqual([16, 20, 24, 32, 40, 48, 64, 256].map((size) => [size, size]));
});

it('has one large picture for the other systems', async () => {
  expect(sizeOf(await readFile(join(ICONS, 'icon.png')))).toEqual([256, 256]);
});
