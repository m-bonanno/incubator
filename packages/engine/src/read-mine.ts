import type { Listed } from '@monster-oven/core';
import * as calls from './calls.ts';
import type { Gh } from './gh.ts';
import { dataOf, everyPage, type Page } from './graphql.ts';

export interface Mine extends Listed {
  readonly nodeId: string;
  /** Undefined for an empty repository. */
  readonly defaultBranch: string | undefined;
}

interface Node {
  readonly id: string;
  readonly databaseId: number;
  readonly nameWithOwner: string;
  readonly isPrivate: boolean;
  readonly isArchived: boolean;
  readonly isEmpty: boolean;
  readonly hasIssuesEnabled: boolean;
  readonly hasPullRequestsEnabled: boolean;
  readonly viewerPermission: string;
  readonly defaultBranchRef: { readonly name: string } | null;
}

/** Every repository that the account owns, collaborates on or has through an organisation. */
export async function readMine(gh: Gh): Promise<Mine[]> {
  const nodes = await everyPage(async (after) => {
    const data = dataOf(await gh.ask(calls.mine(after)));
    return (data as { viewer: { repositories: Page<Node> } }).viewer.repositories;
  });
  return nodes.map((node) => ({
    id: node.databaseId,
    nodeId: node.id,
    name: node.nameWithOwner,
    isPrivate: node.isPrivate,
    isArchived: node.isArchived,
    isEmpty: node.isEmpty,
    hasIssues: node.hasIssuesEnabled,
    hasPullRequests: node.hasPullRequestsEnabled,
    permission: node.viewerPermission,
    defaultBranch: node.defaultBranchRef?.name,
  }));
}
