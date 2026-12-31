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

function pretend(pages: Readonly<Record<string, unknown>>) {
  const ask = vi.fn((call: Call): Promise<Answer> => {
    const { variables } = JSON.parse(call.input ?? '') as { variables: { after: string | null } };
    return Promise.resolve({
      status: 200,
      headers: new Map(),
      body: pages[variables.after ?? 'first'],
    });
  });
  const gh: Gh = { ask, close: () => undefined };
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
    expect(await readMine(gh)).toEqual([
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

  it.each([
    ['an error in place of a part', { data: null, errors: [{ message: 'made up' }] }],
    ['a part and an error', { ...page([node(1)]), errors: [{ message: 'made up' }] }],
    ['another shape', []],
  ])('are not taken from an answer with %s', async (_, body) => {
    await expect(readMine(pretend({ first: body }).gh)).rejects.toMatchObject({
      kind: 'unexpected',
    });
  });
});
