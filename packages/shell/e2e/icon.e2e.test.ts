import { afterEach, expect, it } from 'vitest';
import { cleanUp, openApp } from './open-app.ts';
import { iconsOf, type WindowIcon } from './window-icon.ts';

afterEach(cleanUp);

/** The colours of docs/brand/README.md, at points of one colour at every size and in both versions. */
function expectTheMonster(icon: WindowIcon): void {
  const near = (x: number, y: number, colour: readonly number[]) => {
    icon.at(x, y).forEach((value, part) => {
      expect(Math.abs(value - (colour[part] ?? 0)), `at ${String([x, y])}`).toBeLessThan(25);
    });
  };
  near(36, 84, [0xf2, 0x60, 0x2f, 255]);
  near(60, 108, [0x3f, 0x7a, 0xb5, 255]);
  near(64, 49, [0xff, 0xff, 0xff, 255]);
  expect(icon.at(2, 2)[3]).toBe(0);
}

it('gives its window the monster, not the picture of Electron', async () => {
  const app = await openApp();
  await (await app.page()).getByText('Aggiungi il primo repository').waitFor();
  const icons = await iconsOf(app);
  expect(icons).toHaveLength(process.platform === 'win32' ? 2 : 1);
  icons.forEach(expectTheMonster);
});

it('keeps the monster on the window that says why it stopped', async () => {
  const app = await openApp({ engine: 'failing-engine.ts', env: { TEST_ENGINE_WHILE: '.' } });
  await (await app.page()).getByText('Il motore non è partito').waitFor();
  const icons = await iconsOf(app);
  expect(icons).not.toHaveLength(0);
  icons.forEach(expectTheMonster);
});
