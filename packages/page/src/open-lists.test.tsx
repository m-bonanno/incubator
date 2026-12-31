import type { RepositoryState } from '@monster-oven/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { added, AT, issue, open, pull } from './fixtures/open.ts';
import { shown } from './fixtures/shown.ts';
import { OpenIssues, OpenPulls } from './open-lists.tsx';

beforeEach(() => {
  vi.useFakeTimers({ now: AT });
});
afterEach(() => {
  vi.useRealTimers();
});

const issues = (...repositories: RepositoryState[]) =>
  shown(<OpenIssues repositories={repositories} />);
const pulls = (...repositories: RepositoryState[]) =>
  shown(<OpenPulls repositories={repositories} />);
const one = (change: Parameters<typeof pull>[1]) =>
  pulls(added(1, 'acme/shop', { open: open([], [pull(62, change)]) })).text;

describe('the open issues', () => {
  it('are links with their number, under the name of their repository, with the time', () => {
    const { html, text } = issues(
      added(1, 'acme/shop', { open: open([issue(25, 'Fix <b>it</b>'), issue(24, 'Add it')]) }),
      added(2, 'acme/site', { open: open([issue(3, 'Draw it')]) }),
    );
    expect(text).toBe(
      'acme/shop Fix <b>it</b> #25 Add it #24 Letto alle 14:32 acme/site Draw it #3 Letto alle 14:32',
    );
    expect(html).toMatch(/<a[^>]* href="https:\/\/github.com\/acme\/shop\/issues\/25"/);
    expect(html.match(/target="_blank"/g)).toHaveLength(3);
  });

  it('says how many there are when not all are shown', () => {
    const some = open([issue(25, 'Fix it')], [], {
      issues: { total: 1118, list: [issue(25, 'A')] },
    });
    expect(issues(added(1, 'acme/shop', { open: some })).text).toContain('Le più nuove: 1 di 1118');
  });
});

describe('what is said to be empty', () => {
  const none = added(1, 'acme/shop', { open: open() });

  it('is a station of which every repository was read and has none', () => {
    expect(issues(none, added(2, 'acme/site', { open: open() })).text).toBe(
      'Vuota Letto alle 14:32',
    );
    expect(pulls(none).text).toBe('Vuota Letto alle 14:32');
  });

  it('is never what was not read', () => {
    for (const { text } of [
      issues(none, added(2, 'acme/site')),
      pulls(none, added(2, 'acme/site')),
    ]) {
      expect(text).not.toContain('Vuota');
      expect(text).toMatch(/acme\/shop Nessuna .* aperta Letto alle 14:32/);
      expect(text).toContain('acme/site Non ancora letto');
    }
  });
});

describe('the open pull requests', () => {
  it('have their author, their state, and by which rules', () => {
    expect(one({})).toBe(
      'Secondo le regole che hai confermato: se cambiano su GitHub, qui non si vede ancora. ' +
        'acme/shop Change 62 PR 62, di made-up-person Verde Letto alle 14:32',
    );
  });

  it('say that they are a draft, in conflict, or of an account that is gone', () => {
    expect(one({ draft: true })).toContain('Bozza');
    expect(one({ conflict: 'yes' })).toContain('In conflitto');
    expect(one({ conflict: 'not known yet' })).toContain('Conflitto: non si sa ancora');
    expect(one({})).not.toMatch(/Bozza|conflitto/i);
    expect(one({ author: undefined })).toContain('PR 62, account cancellato');
  });

  it('have no state when they go into another branch', () => {
    const text = one({ base: 'next', state: undefined });
    expect(text).toContain('Va nel ramo next: i suoi controlli non si guardano');
    expect(text).not.toMatch(/Verde|Secondo le regole/);
  });
});
