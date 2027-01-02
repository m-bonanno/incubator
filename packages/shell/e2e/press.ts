import { setTimeout as wait } from 'node:timers/promises';
import type { Locator, Page } from 'playwright-core';

export type Role = Parameters<Page['getByRole']>[0];

/** Not Vitest's `expect.poll`: a session that tries the app presses with this too, with no test. */
export async function until(check: () => Promise<boolean>, otherwise: string): Promise<void> {
  const end = Date.now() + 10_000;
  for (;;) {
    let cause: unknown;
    try {
      if (await check()) return;
    } catch (error) {
      // As when the page is drawn again meanwhile.
      cause = error;
    }
    if (Date.now() > end) throw new Error(otherwise, { cause });
    await wait(50);
  }
}

/**
 * As a person does: with the mouse, at the place where it is drawn, once it can be pressed, and only
 * if it is what is seen there. Playwright finds a thing in the accessibility tree, where one that is
 * drawn behind another is open all the same. Of two with the same name it is the last one drawn.
 * Gives the place.
 */
export async function pressWhereDrawn(
  within: Page | Locator,
  role: Role,
  name: string | RegExp,
): Promise<{ readonly x: number; readonly y: number }> {
  const page = 'mouse' in within ? within : within.page();
  const one = within.getByRole(role, { name, exact: true }).last();
  await one.waitFor();
  await until(() => one.isEnabled(), `"${String(name)}" is off`);
  await one.scrollIntoViewIfNeeded();
  let at = { x: 0, y: 0 };
  const isSeen = async () => {
    const box = await one.boundingBox();
    if (!box) return false;
    at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    return one.evaluate(
      (element, { x, y }) => element.contains(document.elementFromPoint(x, y)),
      at,
    );
  };
  // Not at once: what was open before it can be still going away.
  await until(isSeen, `"${String(name)}" is covered by something else`);
  await page.mouse.click(at.x, at.y);
  return at;
}

/** In the box at the top of the first page, where what waits for the person has its button. */
export const atTop = (page: Page, name: string | RegExp, box = 'Tocca a te'): Locator =>
  page.getByRole('region', { name: box, exact: true }).getByRole('button', { name, exact: true });
