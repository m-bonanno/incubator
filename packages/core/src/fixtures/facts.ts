import type { Facts, Workflow } from '../profile.ts';

/** A made-up repository, for the tests: each changes what it speaks of. */
export function facts(change: Partial<Facts> = {}): Facts {
  return {
    base: { name: 'main', is: 'there' },
    defaultBranch: 'main',
    protection: 'some',
    ways: { list: ['squash', 'merge'], whole: true },
    checks: { list: [{ name: 'Tests' }, { name: 'Build', app: 15368 }], whole: true },
    approvals: { count: 1, whole: true },
    upToDate: { told: true, value: false },
    unhandled: { list: [], whole: true },
    account: 'administrator',
    workflows: { told: true, value: [] },
    releaseFiles: [],
    tags: 0,
    releases: 0,
    ...change,
  };
}

export function workflow(file: string, change: Partial<Workflow> = {}): Workflow {
  return {
    path: `.github/workflows/${file}`,
    name: file,
    off: false,
    sign: false,
    afterMerge: false,
    ...change,
  };
}
