import type { MergeTrouble } from '@monster-oven/core';
import { describe, expect, it } from 'vitest';
import { pull } from './fixtures/open.ts';
import { italian } from './languages/italian.ts';
import { stopOf, type Stop } from './stop-words.ts';

const url = 'https://github.com/acme/shop/pull/62';
const red = { is: 'red', failed: [{ name: 'Tests', word: 'FAILURE' }] } as const;
const waiting = { is: 'waiting', running: ['Tests'], notStarted: [] } as const;
type Does = NonNullable<Stop['button']>['does'];

describe('what the person can do about one that is not merged', () => {
  it.each<[MergeTrouble['why'], Does | undefined, string | undefined, Parameters<typeof pull>[1]?]>(
    [
      ['other commit', 'again', `${url}/commits`],
      ['its state', undefined, `${url}/checks`, { state: red }],
      ['its state', 'again', undefined, { state: waiting }],
      ['its state', undefined, url, { conflict: 'yes' }],
      ['its state', 'again', undefined, { conflict: 'not known yet' }],
      ['an update', undefined, url],
      ['to confirm', 'rules', undefined],
      ['not told', 'again', undefined],
      ['your approval', undefined, url],
      ['who can write', undefined, undefined],
      ['refused', undefined, url],
      ['cut', 'again', undefined],
    ],
  )('is right: %s, %s', (why, does, href, change) => {
    const stop = stopOf(italian, { why } as MergeTrouble, {
      ...{ url, repository: 'shop', base: 'develop' },
      pull: pull(62, change),
    });
    expect([stop.button?.does, stop.link?.href]).toEqual([does, href]);
  });
});
