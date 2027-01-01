import { describe, expect, it, vi } from 'vitest';
import type { Call } from './calls.ts';
import type { Answer, Gh } from './gh.ts';
import { readMine } from './read-mine.ts';

const node = (databaseId: number, change: object = {}) => ({
  id: `R_${String(databaseId)}`,
  databaseId,
  nameWithOwner: `acme/made-up-${String(databaseId)}`,
  isPrivate: true,
  isArchived: false,
  isEmpty: false,
  hasIssuesEnabled: true,
  hasPullRequestsEnabled: true,
  viewerPermission: 'ADMIN',
  defaultBranchRef: { name: 'main' },
  ...change,
});

function pretend(
  pages: Readonly<Record<string, unknown>>,
  headers: Readonly<Record<string, string>> = {},
) {
  const ask = vi.fn((call: Call): Promise<Answer> => {
    const { variables } = JSON.parse(call.input ?? '') as { variables: { after: string | null } };
    return Promise.resolve({
      status: 200,
      headers: new Map(Object.entries(headers)),
      body: pages[variables.after ?? 'first'],
    });
  });
  const gh: Gh = {
    ask,
    fetch: () => Promise.reject(new Error('not asked')),
    close: () => undefined,
  };
  return { gh, ask };
}

const page = (nodes: unknown[], endCursor: string | null = null) => ({
  data: {
    viewer: { repositories: { pageInfo: { hasNextPage: endCursor !== null, endCursor }, nodes } },
  },
});

describe("the person's repositories", () => {
  it('are read to the last page', async () => {
    const { gh, ask } = pretend({
      first: page([node(1), node(2, { isArchived: true, isPrivate: false })], 'made-up-cursor'),
      'made-up-cursor': page([node(3, { defaultBranchRef: null, isEmpty: true })]),
    });
    const { list, whole } = await readMine(gh);
    expect(whole).toBe(true);
    expect(list).toEqual([
      {
        id: 1,
        nodeId: 'R_1',
        name: 'acme/made-up-1',
        isPrivate: true,
        isArchived: false,
        isEmpty: false,
        hasIssues: true,
        hasPullRequests: true,
        permission: 'ADMIN',
        defaultBranch: 'main',
      },
      expect.objectContaining({ id: 2, isArchived: true, isPrivate: false }),
      expect.objectContaining({ id: 3, isEmpty: true, defaultBranch: undefined }),
    ]);
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('are not a part given as the whole, when the way to the next page is missing', async () => {
    const lost = { hasNextPage: true, endCursor: null };
    const first = { data: { viewer: { repositories: { pageInfo: lost, nodes: [node(1)] } } } };
    await expect(readMine(pretend({ first }).gh)).rejects.toMatchObject({ kind: 'unexpected' });
  });

  describe('when an organisation asks for its single sign-on', () => {
    const hidden = { type: 'FORBIDDEN', extensions: { saml_failure: true }, message: 'made up' };
    const partial = { 'x-github-sso': 'partial-results; organizations=1,2' };

    it.each<[string, object, Record<string, string>]>([
      ['an error beside them', { ...page([node(1), null]), errors: [hidden] }, {}],
      ['a header alone', page([node(1)]), partial],
    ])('are those that can be read, and not the whole, by %s', async (_, first, headers) => {
      const { list, whole } = await readMine(pretend({ first }, headers).gh);
      expect(list.map(({ id }) => id)).toEqual([1]);
      expect(whole).toBe(false);
    });

    it('are not the whole when one page alone says so', async () => {
      const first = { ...page([node(1)], 'made-up-cursor'), errors: [hidden] };
      const { list, whole } = await readMine(
        pretend({ first, 'made-up-cursor': page([node(2)]) }).gh,
      );
      expect(list.map(({ id }) => id)).toEqual([1, 2]);
      expect(whole).toBe(false);
    });

    it.each([
      ['another error too', { ...page([node(1)]), errors: [hidden, { message: 'made up' }] }],
      ['nothing to read', { data: null, errors: [hidden] }],
    ])('are not taken from an answer with %s', async (_, first) => {
      await expect(readMine(pretend({ first }).gh)).rejects.toMatchObject({ kind: 'unexpected' });
    });
  });

  it.each([
    ['a repository missing, and no reason', page([node(1), null])],
    ['an error in place of a part', { data: null, errors: [{ message: 'made up' }] }],
    ['a part and an error', { ...page([node(1)]), errors: [{ message: 'made up' }] }],
    ['another shape', []],
  ])('are not taken from an answer with %s', async (_, body) => {
    await expect(readMine(pretend({ first: body }).gh)).rejects.toMatchObject({
      kind: 'unexpected',
    });
  });
});
