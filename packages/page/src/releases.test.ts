import type { MergedPull, ReleaseState } from '@monster-oven/core';
import { describe, expect, it } from 'vitest';
import { facts } from '../../core/src/fixtures/facts.ts';
import { added, AT, merged } from './fixtures/open.ts';
import {
  expectedOf,
  lastFailed,
  lastMinutes,
  newsOf,
  otherMerge,
  replacedBy,
  shortOf,
} from './releases.ts';

const MINUTE = 60_000;
const url = 'https://github.com/acme/shop/actions/runs/1';
const out = (name: string, at = AT, byItsRun = true): ReleaseState => ({
  is: 'out',
  version: { name, url: `https://github.com/acme/shop/releases/tag/${name}`, at },
  ...(byItsRun && { byItsRun }),
});
const atWork: ReleaseState = { is: 'at work', url, since: AT };
const failed: ReleaseState = { is: 'failed', url, at: AT };
const cancelled: ReleaseState = { is: 'cancelled', url };
const nothing: ReleaseState = { is: 'nothing', url };

const shop = (list: readonly MergedPull[]) =>
  added(1, 'acme/shop', {
    merged: list,
    profile: {
      facts: facts({ releaseFiles: ['.releaserc.json'] }),
      choices: {
        ...{ base: 'develop', way: 'squash', checks: [] },
        release: { how: 'by itself', workflow: '.github/workflows/release.yml' },
      },
    },
  });

it('names a version without the letter of its tag', () => {
  expect(['v1.5.0-beta.2', '2.1.0', 'vine-1'].map(shortOf)).toEqual([
    ...['1.5.0-beta.2', '2.1.0', 'vine-1'],
  ]);
});

describe('what usually comes out of one that is merged', () => {
  it.each<[string, string, readonly ReleaseState[], string]>([
    ['a beta', 'feat: a', [atWork, out('v1.0.0-beta.1')], 'beta'],
    ['a version', 'fix: a', [atWork, out('v1.0.0')], 'version'],
    ['nothing', 'docs: a', [atWork, out('v1.0.0')], 'nothing'],
    ['not known', 'fix: a', [atWork], 'not known'],
    [
      'a beta, also when a version of another branch holds the last one',
      'fix: a',
      [atWork, out('v1.0.0', AT, false), out('v1.0.0-beta.1')],
      'beta',
    ],
    [
      'not known, with a version of another branch alone',
      'fix: a',
      [out('v1.0.0', AT, false)],
      'not known',
    ],
  ])('is %s', (_, title, releases, what) => {
    const list = releases.map((release, at) => merged(9 - at, release, { title }));
    expect(expectedOf(shop(list), merged(9, atWork, { title }))).toBe(what);
  });
});

it('does not trust the title where the commits of the branch decide', () => {
  const one = merged(9, atWork, { title: 'docs: a' });
  const { profile, ...rest } = shop([one, merged(8, out('v1.0.0'))]);
  const choices = { ...profile.choices, way: 'rebase' } as const;
  expect(expectedOf({ ...rest, profile: { ...profile, choices } }, one)).toBe('not known');
});

describe('what took the place of a release that was cancelled', () => {
  const one = merged(5, cancelled, { at: AT });
  const later = (release: ReleaseState) => merged(6, release, { at: AT + MINUTE });
  const older = merged(4, atWork, { at: AT - MINUTE });

  it('is a newer one, at work or failed', () => {
    for (const release of [atWork, failed]) {
      expect(replacedBy(shop([later(release), one]), one)?.number).toBe(6);
    }
  });

  it('is not an older one, nor one that says nothing of it', () => {
    expect(replacedBy(shop([later({ is: 'not started' }), one, older]), one)).toBeUndefined();
  });
});

describe('the last release', () => {
  it.each<[string, readonly ReleaseState[], number | undefined]>([
    ['failed', [failed, out('v1.0.0')], 9],
    ['failed, and the one after was cancelled', [cancelled, failed], 8],
    ['came out after one that failed', [out('v1.0.0'), failed], undefined],
    ['is at work', [atWork, failed], undefined],
    ['is not there', [], undefined],
  ])('%s', (_, releases, number) => {
    const list = releases.map((release, at) => merged(9 - at, release));
    expect(lastFailed(shop(list))?.number).toBe(number);
  });

  it('took the time from the last merge that it holds', () => {
    const list = [
      merged(9, atWork, { at: AT }),
      merged(8, out('v1.0.0-beta.2', AT + 4 * MINUTE), { at: AT }),
      merged(7, out('v1.0.0-beta.2', AT + 4 * MINUTE), { at: AT - 60 * MINUTE }),
    ];
    expect(lastMinutes(shop(list))).toBe(4);
    expect(lastMinutes(shop([merged(9, atWork)]))).toBeUndefined();
  });

  it('can take less than a minute, and only its own release counts', () => {
    expect(lastMinutes(shop([merged(8, out('v1.0.0', AT + 28_000), { at: AT })]))).toBe(0);
    const late = out('v1.0.0', AT + 90 * MINUTE, false);
    expect(lastMinutes(shop([merged(8, late, { at: AT })]))).toBeUndefined();
    const own = merged(7, out('v1.0.0-beta.1', AT), { at: AT - 3 * MINUTE });
    expect(lastMinutes(shop([merged(8, late, { at: AT }), own]))).toBe(3);
  });
});

describe('the news of a repository', () => {
  const HOUR = 60 * MINUTE;
  const number = (list: readonly MergedPull[], seen: readonly string[] = []) =>
    newsOf(shop(list), AT, new Set(seen))?.number;

  it('is the last release when it is just out, and not one at work or failed', () => {
    const after = (release: ReleaseState) =>
      number([merged(9, nothing), merged(8, release), merged(7, out('v0.9.0'))]);
    expect(after(out('v1.0.0'))).toBe(8);
    for (const release of [atWork, failed]) expect(after(release)).toBeUndefined();
  });

  it('is none for a version that the person has seen, or that is half a day old', () => {
    expect(number([merged(8, out('v1.0.0'))], ['1 v1.0.0'])).toBeUndefined();
    expect(number([merged(8, out('v1.0.0', AT - 13 * HOUR)), merged(7, failed)])).toBeUndefined();
  });

  it('is none where nothing was merged, or nothing is known', () => {
    expect(number([])).toBeUndefined();
    expect(newsOf(added(1, 'acme/shop'), AT, new Set())).toBeUndefined();
  });
});

it('waits for another merge of its repository, and for one elsewhere that GitHub tells of', () => {
  const own = { repository: 1, number: 62 };
  const merging = { is: 'merging', commit: 'made-up' } as const;
  const lost = { ...merging, unanswered: { kind: 'not found' } } as const;
  const same = { ...lost, repository: 1, number: 61 };
  const elsewhere = { ...merging, repository: 2, number: 62 };
  expect(otherMerge([{ ...merging, ...own }], own)).toBeUndefined();
  expect(otherMerge([{ ...lost, repository: 2, number: 62 }], own)).toBeUndefined();
  expect(otherMerge([same], own)).toBe(same);
  expect(otherMerge([elsewhere], own)).toBe(elsewhere);
});
