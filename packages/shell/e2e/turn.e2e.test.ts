import { setTimeout as wait } from 'node:timers/promises';
import { expect, it } from 'vitest';
import { takeTurn } from './turn.ts';

it('gives the turn to one at a time, in the order they came', async () => {
  const name = `made-up-${String(process.pid)}`;
  const had: string[] = [];
  const waits: string[] = [];
  const first = await takeTurn(name);
  const then = async (who: string) => {
    const leave = await takeTurn(name, () => waits.push(who));
    had.push(who);
    await wait(50);
    had.push(`${who} leaves`);
    leave();
  };
  const second = then('second');
  await expect.poll(() => waits).toEqual(['second']);
  const third = then('third');
  await expect.poll(() => waits).toEqual(['second', 'third']);
  expect(had).toEqual([]);

  first();
  await Promise.all([second, third]);
  expect(had).toEqual(['second', 'second leaves', 'third', 'third leaves']);
  (await takeTurn(name))();
});
