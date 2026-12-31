import { describe, expect, it } from 'vitest';
import { facts, workflow } from './fixtures/facts.ts';
import type { Facts, Workflow } from './profile.ts';
import { canRelease, supposeRelease } from './release.ts';

const having = (workflows: Workflow[], change: Partial<Facts> = {}) =>
  facts({ workflows: { told: true, value: workflows }, ...change });

const gates = workflow('gates.yml', { name: 'Gates', afterMerge: true });
const release = workflow('release.yml', { name: 'Release', sign: true, afterMerge: true });
const ci = workflow('ci.yml', { name: 'CI', sign: true, afterMerge: true });

describe('what can release', () => {
  it('is each workflow with a sign that is on, and each file of a tool', () => {
    expect(
      canRelease(
        having([gates, release, { ...ci, off: true }], { releaseFiles: ['.releaserc.json'] }),
      ),
    ).toEqual(new Set([release.path, '.releaserc.json']));
  });

  it('is only the files when the workflows are not told', () => {
    const untold = facts({ workflows: { told: false }, releaseFiles: ['.changeset'] });
    expect(canRelease(untold)).toEqual(new Set(['.changeset']));
  });
});

describe('the release that is supposed', () => {
  it.each<[string, Facts, ReturnType<typeof supposeRelease>]>([
    [
      'by itself, with the workflow that says so in its name before the others',
      having([gates, ci, release]),
      { how: 'by itself', workflow: release.path },
    ],
    [
      'by itself, with the one that says so in the name of its file',
      having([ci, workflow('publish.yml', { name: 'Ship', sign: true, afterMerge: true })]),
      { how: 'by itself', workflow: '.github/workflows/publish.yml' },
    ],
    ['by itself, with any other', having([gates, ci]), { how: 'by itself', workflow: ci.path }],
    ['by hand, when it is off', having([{ ...release, off: true }]), { how: 'by hand' }],
    [
      'by hand, when no merge starts it',
      having([{ ...ci, afterMerge: false }]),
      { how: 'by hand' },
    ],
    ['by hand, with a file only', having([gates], { releaseFiles: ['.x'] }), { how: 'by hand' }],
    ['by hand, with a tag only', having([gates], { tags: 1 }), { how: 'by hand' }],
    ['by hand, with a release only', having([], { releases: 1 }), { how: 'by hand' }],
    ['never, with no sign', having([gates]), { how: 'never' }],
    ['nothing, when the workflows are not told', facts({ workflows: { told: false } }), undefined],
  ])('is %s', (_, told, supposed) => {
    expect(supposeRelease(told)).toEqual(supposed);
  });
});
