import type { Listed } from '@monster-oven/core';
import * as calls from './calls.ts';
import { GhFailure, type Gh } from './gh.ts';
import { everyPage, partOf, type Page } from './graphql.ts';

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

/**
 * Every repository that the account owns, collaborates on or has through an organisation. Not whole:
 * an organisation asks for its single sign-on, and its repositories may be missing.
 */
export async function readMine(
  gh: Gh,
): Promise<{ readonly list: readonly Mine[]; readonly whole: boolean }> {
  const wholes: boolean[] = [];
  const nodes = await everyPage(async (after) => {
    const part = partOf(await gh.ask(calls.mine(after)));
    const { viewer } = part.data as { viewer: { repositories: Page<Node | null> } };
    wholes.push(part.whole);
    return viewer.repositories;
  });
  const whole = wholes.every(Boolean);
  const there = nodes.filter((node) => node !== null);
  if (whole && there.length < nodes.length) throw new GhFailure('unexpected');
  const list = there.map((node) => ({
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
  return { list, whole };
}
