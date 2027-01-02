import { describe, expect, it } from 'vitest';
import { marked } from './fixtures/open.ts';
import { runIn } from './fixtures/run.ts';
import { before, placeIn, step, visible, waitingIn } from './next-order.ts';

const ORDER = [marked(1), marked(2, { repository: 2 }), marked(3), marked(4)];
const SHOP = ORDER.filter(({ repository }) => repository === 1);

describe('the place of an issue', () => {
  it('is counted from one, and is none for one that is not there', () => {
    expect([placeIn(ORDER, marked(3)), placeIn(ORDER, marked(9))]).toEqual([3, 0]);
    expect([before(ORDER, marked(3))?.number, before(ORDER, marked(1))]).toEqual([2, null]);
  });
});

describe('those that wait', () => {
  it('are not those that Claude does, until they are stopped', () => {
    const runs = [runIn({ is: 'at work' }, { number: 1 }), runIn({ is: 'stopped' }, { number: 3 })];
    expect(waitingIn(ORDER, runs).map(({ number }) => number)).toEqual([2, 3, 4]);
  });
});

describe('a step', () => {
  it.each([
    [3, 'up', ORDER, 1],
    [3, 'down', ORDER, 4],
    [3, 'up', SHOP, null],
    [1, 'down', SHOP, 3],
    [1, 'up', ORDER, undefined],
    [4, 'down', ORDER, undefined],
  ] as const)('of %i %s goes after the right one', (number, way, shown, after) => {
    const one = step(ORDER, shown, marked(number), way);
    expect(one === null ? null : one?.number).toBe(after);
  });
});

it('shows the characters that cannot be seen, and leaves the others', () => {
  expect(visible('a\u200bb\u202ec\u{e0041}')).toBe('a⟨U+200B⟩b⟨U+202E⟩c⟨U+E0041⟩');
  const plain = 'Caffè\n\t- [ ] <b>uno</b> <!-- due --> 👩‍💻 می‌خواهم';
  expect(visible(plain)).toBe(plain);
});
