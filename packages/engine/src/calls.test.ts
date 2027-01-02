import { describe, expect, it } from 'vitest';
import * as calls from './calls.ts';
import type { Call } from './calls.ts';

const NAMES = ['{owner}', '{branch}', 'a/b', '@file', '--method', '; rm -rf', '$(made-up)', '-f'];

const every = (text: string): Call[] => [
  calls.branch(7, text),
  calls.protection(7, text),
  calls.rules(7, text, 2),
  calls.workflows(7, 2),
  calls.ruleset(7, 3),
  calls.files(7, text),
  calls.newestIssues(7),
  calls.issuesSince(7, 1),
  calls.mine(text),
  calls.profile(text, text),
  calls.branches(text, text),
  calls.open(text, [text]),
  calls.issue(text, 7),
  calls.seenChecks(text, text),
  calls.manifest(text, text),
  calls.tree(7, text),
  calls.folder(7, text),
  calls.compare(7, text, text),
  calls.commit(7, text),
  calls.bareCommit(7, text),
  calls.begun(7, text, text),
  calls.sent(text, text),
  calls.pull(text, 7),
  calls.pullEnd(7, 8),
  calls.merged(text, text),
  calls.mergeResult(7, 8, text),
];

/** All that can be written on GitHub. */
const writing = (text: string): Call[] => [
  calls.createIssue(7, text, text),
  calls.createBranch(7, text, text),
  calls.createCommit({ branch: text, after: text, title: text, files: [] }),
  calls.openPull(7, { title: text, body: text, head: text, base: text }),
  calls.createBlob(7, Buffer.from(text)),
  calls.createTree(7, text, [{ path: text, blob: text }]),
  calls.createMerge(7, { message: text, tree: text, parents: [text] }),
  calls.moveBranch(7, text, text),
  calls.mergePull(7, 8, { commit: text, way: 'squash', round: false }),
];

describe('the closed list of calls', () => {
  it('has all of them in this test', () => {
    const made = Object.values(calls).filter((value) => typeof value === 'function');
    const all = [...every('made-up'), ...writing('made-up')];
    expect(all).toHaveLength(made.length);
    expect(new Set(all.map(({ name }) => name)).size).toBe(made.length);
  });

  it.each(NAMES)('only reads, and gives gh nothing of %s as an argument', (text) => {
    for (const { args, input } of every(text)) {
      expect(args.slice(0, 1)).toEqual(['api']);
      expect(args).toEqual(expect.arrayContaining(['--include', '--hostname', 'github.com']));
      // The whole list of the flags: so neither `--method`, `-X`, `-f`, `-F` nor `--jq`.
      expect(args.filter((arg) => arg.startsWith('-'))).toEqual(
        input === undefined
          ? ['--include', '--hostname']
          : ['--include', '--hostname', '--input', '-'],
      );
      expect(args).not.toContain('auth');
      expect(args).not.toContain(text);

      if (input === undefined) {
        const address = args.at(-1) ?? '';
        expect(address).toMatch(/^repositories\/7\/[\w./%?=&$()*'!~-]+$/);
        if (encodeURIComponent(text) !== text) expect(address).not.toContain(text);
        continue;
      }
      const { query, variables } = JSON.parse(input) as { query: string; variables: unknown };
      expect(query).toMatch(/^(query|fragment)\b/);
      expect(query).not.toMatch(/mutation/i);
      expect(query).not.toContain(text);
      expect(query).toContain('rateLimit{cost remaining limit resetAt}');
      expect(JSON.stringify(variables)).toContain(text);
    }
  });

  it.each(NAMES)(
    'writes these nine and nothing else, with nothing of %s as an argument',
    (text) => {
      const post = (path: string) => [
        ...['api', '--include', '--hostname', 'github.com'],
        ...['--method', 'POST', '--input', '-', `repositories/7/${path}`],
      ];
      const graphql = ['api', 'graphql', '--include', '--hostname', 'github.com', '--input', '-'];
      expect(writing(text).map(({ name, args }) => [name, args])).toEqual([
        ['create issue', post('issues')],
        ['create branch', post('git/refs')],
        ['create commit', graphql],
        ['open pull', post('pulls')],
        ['create blob', post('git/blobs')],
        ['create tree', post('git/trees')],
        ['create merge', post('git/commits')],
        [
          'move branch',
          post(`git/refs/heads/${text.split('/').map(encodeURIComponent).join('/')}`).map((arg) =>
            arg === 'POST' ? 'PATCH' : arg,
          ),
        ],
        [
          'merge pull',
          [...post('pulls/8/merge-async')].map((arg) => (arg === 'POST' ? 'PUT' : arg)),
        ],
      ]);
    },
  );

  it('writes a branch, which never moves one that is there', () => {
    const { input = '' } = calls.createBranch(7, 'fix/made-up', 'abc');
    expect(JSON.parse(input)).toEqual({ ref: 'refs/heads/fix/made-up', sha: 'abc' });
  });

  it('writes a commit after the one that is expected, and only there', () => {
    const files = [{ path: 'a.ts', bytes: Buffer.from([0, 255]) }, { path: 'b.ts' }];
    const { input = '' } = calls.createCommit({
      ...{ branch: 'REF_1', after: 'abc', title: 'fix: made up', files },
    });
    const { query, variables } = JSON.parse(input) as { query: string; variables: unknown };
    expect(query.match(/\b(?:create|update|delete|merge|add)\w+(?=\()/g)).toEqual([
      ...['createCommit', 'createCommitOnBranch'],
    ]);
    expect(variables).toEqual({
      input: {
        branch: { id: 'REF_1' },
        expectedHeadOid: 'abc',
        message: { headline: 'fix: made up' },
        fileChanges: {
          additions: [{ path: 'a.ts', contents: 'AP8=' }],
          deletions: [{ path: 'b.ts' }],
        },
      },
    });
  });

  it('opens a pull request with what it is given, and nothing that it is not', () => {
    const what = { title: 'fix: made up', body: 'Closes #7', head: 'fix/made-up', base: 'main' };
    const { input = '' } = calls.openPull(7, { ...what, draft: true } as typeof what);
    expect(JSON.parse(input)).toEqual(what);
  });

  it('moves a branch without ever forcing it', () => {
    const { args, input = '' } = calls.moveBranch(7, 'fix/made-up', 'abc');
    expect(args.at(-1)).toBe('repositories/7/git/refs/heads/fix/made-up');
    expect(JSON.parse(input)).toEqual({ sha: 'abc', force: false });
  });

  it('makes files on those that are there, and takes away only the ones that are named', () => {
    const files = [{ path: 'a.ts', blob: 'abc' }, { path: 'b.ts' }];
    const { input = '' } = calls.createTree(7, 'def', files);
    expect(JSON.parse(input)).toEqual({
      base_tree: 'def',
      tree: [
        { path: 'a.ts', mode: '100644', type: 'blob', sha: 'abc' },
        { path: 'b.ts', mode: '100644', type: 'blob', sha: null },
      ],
    });
  });

  it('merges only the commit that it is given, and goes round a rule only when it is told', () => {
    const asked = (round: boolean) => calls.mergePull(7, 8, { commit: 'a', way: 'squash', round });
    expect(asked(false).args).toEqual([
      ...['api', '--include', '--hostname', 'github.com'],
      ...['--method', 'PUT', '--input', '-', 'repositories/7/pulls/8/merge-async'],
    ]);
    const input = { sha: 'a', merge_method: 'squash', merge_action: 'direct_merge' };
    expect(JSON.parse(asked(false).input ?? '')).toEqual({ ...input, bypass_rules: false });
    expect(JSON.parse(asked(true).input ?? '')).toEqual({ ...input, bypass_rules: true });
    expect(() => calls.mergePull(7, 0, { commit: 'a', way: 'merge', round: false })).toThrow();
  });

  it('asks for what changed since a time', () => {
    expect(calls.issuesSince(7, 0).args.at(-1)).toBe(
      'repositories/7/issues?state=all&sort=created&direction=desc&per_page=100&since=1970-01-01T00%3A00%3A00.000Z',
    );
  });

  it('puts a name in an address encoded, and asks for whole pages', () => {
    expect(calls.branch(7, 'docs/6-the-flow').args.at(-1)).toBe(
      'repositories/7/branches/docs%2F6-the-flow',
    );
    expect(calls.protection(7, 'a/b').args.at(-1)).toBe('repositories/7/branches/a%2Fb/protection');
    expect(calls.rules(7, 'a/b', 3).args.at(-1)).toBe(
      'repositories/7/rules/branches/a%2Fb?per_page=100&page=3',
    );
    expect(calls.workflows(7, 1).args.at(-1)).toBe(
      'repositories/7/actions/workflows?per_page=100&page=1',
    );
  });

  it.each([1.5, -1, 0, Number.NaN, 2 ** 53, '7/../../user' as unknown as number])(
    'refuses the number %s',
    (id) => {
      expect(() => calls.branch(id, 'made-up')).toThrow('number');
      expect(() => calls.protection(id, 'made-up')).toThrow('number');
      expect(() => calls.rules(id, 'made-up', 1)).toThrow('number');
      expect(() => calls.workflows(id, 1)).toThrow('number');
    },
  );
});
