import type { Locator, Page } from 'playwright-core';
import { afterEach, describe, expect, it } from 'vitest';
import {
  answered,
  checksRule,
  mineOf,
  repository,
  type MadeUp,
} from '../../engine/src/fixtures/made-up-github.ts';
import { cleanUp, NARROW, openApp, pageOf, WIDE } from './open-app.ts';

afterEach(cleanUp);

const SHOP: MadeUp = {
  id: 7,
  name: 'acme/made-up-shop',
  ways: ['squash'],
  branches: { main: { rules: [checksRule(['Tests'])] } },
  open: {
    issues: ['Repair the gate'],
    pulls: [{ title: 'Apply paper', checks: [answered('Tests')] }],
  },
};

async function start(size: typeof WIDE): Promise<Page> {
  const app = await openApp({ github: { mine: mineOf(SHOP), ...repository(SHOP) } });
  return pageOf(app, size);
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const leftOf = (one: Locator) => one.evaluate((element) => element.getBoundingClientRect().left);

/** How far the lowest and the highest letters a font can have go out of the frame. */
const cutBy = (one: Locator) =>
  one.evaluate((element) => {
    const text = document.createRange();
    text.selectNodeContents(element);
    const offset = parseFloat(getComputedStyle(element).outlineOffset);
    return Math.round(
      text.getBoundingClientRect().bottom - element.getBoundingClientRect().bottom - offset,
    );
  });

describe.each([
  ['wide', WIDE],
  ['narrow', NARROW],
])('in a %s window', (_, size) => {
  it('has each label above the edge of its field, and no title cut by its frame', async () => {
    const page = await start(size);
    await button(page, 'Aggiungi un repository').press('Enter');
    const search = page.getByPlaceholder('Cerca per nome');
    await search.waitFor();
    const title = page.getByRole('heading', { level: 1 });
    expect(await cutBy(title)).toBeLessThanOrEqual(0);
    const frame = search.locator('xpath=ancestor-or-self::*[contains(@class, "ControlGroup")][1]');
    const label = page.getByText('Repository', { exact: true });
    expect(await leftOf(label)).toBe(await leftOf(frame));
    expect(await leftOf(page.getByText('Scrivi una parte del nome'))).toBe(await leftOf(frame));

    await search.fill('shop');
    await page.getByRole('option', { name: 'made-up-shop' }).click();
    await button(page, 'Conferma e aggiungi').press('Enter');
    await page.getByRole('link', { name: 'Repair the gate' }).waitFor();
    expect(await title.evaluate((one) => one === document.activeElement)).toBe(true);
    expect(await cutBy(title)).toBeLessThanOrEqual(0);
    for (const name of ['Repair the gate', 'Apply paper'])
      expect(await cutBy(page.getByRole('link', { name }))).toBeLessThanOrEqual(0);

    await button(page, 'Nuova idea').press('Enter');
    const fields = [
      ['Repository', page.getByRole('combobox', { name: 'Repository' })],
      ['La tua idea', page.getByRole('textbox', { name: 'La tua idea' })],
    ] as const;
    for (const [name, field] of fields)
      expect(await leftOf(page.getByText(name, { exact: true }))).toBe(await leftOf(field));
  });
});
