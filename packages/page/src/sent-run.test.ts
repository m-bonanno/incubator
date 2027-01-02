import { describe, expect, it } from 'vitest';
import { added, merged, open, pull } from './fixtures/open.ts';
import { runIn } from './fixtures/run.ts';
import { sentOf } from './sent-run.ts';

const URL = 'https://github.com/acme/shop/pull/300';
const opened = { is: 'opened', number: 300, url: URL } as const;
const listed = (...pulls: Parameters<typeof pull>[]) => [
  added(1, 'acme/shop', {
    open: open(
      [],
      pulls.map((one) => pull(...one)),
    ),
    merged: [],
  }),
];

describe('a work that is not in the state any more, and whose page is open', () => {
  it('is on GitHub when the page had seen its pull request', () => {
    const run = runIn(opened);
    expect(sentOf(run, listed())).toBe(run);
  });

  it('is on GitHub when it was going there, and GitHub has the pull request that closes it', () => {
    const run = runIn({ is: 'sending' });
    expect(sentOf(run, listed([300, { mine: true, closes: [12] }]))).toEqual({
      ...run,
      now: opened,
    });
    const release = { is: 'never' } as const;
    const done = [
      added(1, 'acme/shop', { merged: [merged(300, release, { mine: true, closes: [12] })] }),
    ];
    expect(sentOf(run, done)).toEqual({ ...run, now: opened });
  });

  it('is on GitHub when it was the pull request itself that was updated', () => {
    const run = runIn({ is: 'sending' }, { number: 300, ofPull: true });
    expect(sentOf(run, listed([300]))).toEqual({ ...run, now: opened });
  });

  it('is gone when it was not going out, or when nothing of it is there', () => {
    const its = listed([300, { mine: true, closes: [12] }]);
    for (const is of ['ready', 'at work', 'stopped'] as const)
      expect(sentOf(runIn({ is }), its)).toBeUndefined();
    const run = runIn({ is: 'sending' });
    expect(sentOf(run, listed([300, { mine: true, closes: [13] }]))).toBeUndefined();
    expect(sentOf(run, listed([300, { closes: [12] }]))).toBeUndefined();
    expect(sentOf(run, [])).toBeUndefined();
  });
});
