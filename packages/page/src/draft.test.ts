import type { Draft } from '@monster-oven/core';
import { describe, expect, it } from 'vitest';
import { choicesOf, draftOf, redraft } from './draft.ts';
import { looked } from './fixtures/looked.ts';

const flow = (path: string, off = false) => ({
  path,
  name: path,
  off,
  sign: true,
  afterMerge: true,
});

describe('the first draft', () => {
  it('has what is supposed, no way chosen and no check ticked', () => {
    expect(draftOf(looked())).toEqual({
      ...{ base: 'main', checks: [], release: { how: 'never' }, names: 'free' },
    });
  });

  it('has no release when none can be supposed', () => {
    expect(draftOf(looked({}, { supposed: { base: 'main', names: 'free' } }))).toEqual({
      ...{ base: 'main', checks: [], names: 'free' },
    });
  });

  it('of a repository already added has what was confirmed and still holds', () => {
    const choices = {
      base: 'main',
      way: 'rebase',
      checks: ['Lint', 'Gone'],
      release: { how: 'by hand' },
      names: 'conventional',
    } as const;
    expect(draftOf(looked({}, { choices }))).toEqual({
      base: 'main',
      checks: ['Lint'],
      release: { how: 'by hand' },
      names: 'conventional',
    });
  });

  it('proposes how things are called to who confirmed before it was asked', () => {
    const choices = { base: 'main', checks: [], release: { how: 'never' } } as const;
    expect(draftOf(looked({}, { choices })).names).toBe('free');
  });

  it('has no base when the one confirmed is gone', () => {
    const now = looked({ base: { name: 'old', is: 'gone' } });
    expect(draftOf(now)).not.toHaveProperty('base');
  });
});

describe('the draft of a repository whose rules changed', () => {
  const choices = {
    base: 'main',
    way: 'squash',
    checks: ['Lint'],
    release: { how: 'never' },
    names: 'free',
  } as const;
  const { ways } = looked().facts;
  const release = {
    point: 'release',
    before: { how: 'never' },
    after: { is: 'possible', by: ['a.yml'] },
  } as const;
  const more = { list: ['squash', 'rebase'], whole: true } as const;

  it('has nothing chosen for the points that changed, and keeps the others', () => {
    expect(draftOf(looked({}, { choices, changes: [release] }))).toEqual({
      base: 'main',
      way: 'squash',
      checks: ['Lint'],
      names: 'free',
    });
    const now = looked(
      { ways: more },
      { choices, changes: [{ point: 'ways', before: ways, after: more }] },
    );
    expect(draftOf(now)).toEqual({
      ...{ base: 'main', checks: ['Lint'], release: { how: 'never' }, names: 'free' },
    });
  });

  it('keeps what was chosen since, unless they change once more', () => {
    const before = looked({}, { choices, changes: [release] });
    const draft = { ...draftOf(before), release: { how: 'by hand' } } as const;
    expect(redraft(draft, before, before)).toEqual(draft);
    const after = { is: 'possible', by: ['a.yml', 'b.yml'] } as const;
    const again = looked({}, { choices, changes: [{ ...release, after }] });
    expect(redraft(draft, before, again)).not.toHaveProperty('release');
  });
});

describe('the draft on another base', () => {
  const before = looked();
  const on = (facts: Parameters<typeof looked>[0], supposed = before.supposed) =>
    looked({ base: { name: 'dev', is: 'there' }, ...facts }, { supposed, offered: ['Lint'] });

  it('keeps what still holds', () => {
    const draft: Draft = {
      base: 'main',
      way: 'squash',
      checks: ['Lint'],
      release: { how: 'by hand' },
    };
    expect(redraft(draft, before, on({}))).toEqual({ ...draft, base: 'dev' });
  });

  it('chooses no more what does not hold there', () => {
    const draft: Draft = {
      base: 'main',
      way: 'squash',
      checks: ['Build', 'Lint'],
      release: { how: 'never' },
    };
    expect(
      redraft(draft, before, on({ ways: { list: ['merge', 'rebase'], whole: true } })),
    ).toEqual({ base: 'dev', checks: ['Lint'], release: { how: 'never' } });
  });

  it('supposes again the release that the person had not touched', () => {
    const release = { how: 'by itself', workflow: 'a.yml' } as const;
    const now = on(
      { workflows: { told: true, value: [flow('a.yml')] } },
      { base: 'main', release, names: 'free' },
    );
    expect(redraft(draftOf(before), before, now)).toMatchObject({ release });
  });

  it('keeps the release chosen by hand, but not a workflow that is off there', () => {
    const draft: Draft = {
      base: 'main',
      checks: [],
      release: { how: 'by itself', workflow: 'a.yml' },
    };
    const now = on({ workflows: { told: true, value: [flow('a.yml', true)] } });
    expect(redraft(draft, before, now).release).toEqual({ how: 'by itself' });
  });
});

describe('what is sent to be confirmed', () => {
  const release = { how: 'never' } as const;

  it('is nothing while something has to be chosen', () => {
    expect(choicesOf(draftOf(looked()), looked())).toBeUndefined();
  });

  it('is what was chosen', () => {
    const draft: Draft = { base: 'main', way: 'merge', checks: ['Lint'], release };
    expect(choicesOf(draft, looked())).toEqual(draft);
  });

  it('has no way when GitHub leaves one alone: nobody chose it', () => {
    const now = looked({ ways: { list: ['merge'], whole: true } });
    const draft: Draft = { base: 'main', way: 'merge', checks: [], release };
    expect(choicesOf(draft, now)).toEqual({ base: 'main', checks: [], release });
  });
});
