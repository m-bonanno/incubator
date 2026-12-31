import { GhFailure, type Answer } from './gh.ts';

export interface Page<T> {
  readonly pageInfo: { readonly hasNextPage: boolean; readonly endCursor: string | null };
  readonly nodes: readonly T[];
}

/** What a query gave, when it gave all that was asked. */
export function dataOf(answer: Answer): unknown {
  const { data, errors } = (answer.body ?? {}) as { data?: unknown; errors?: unknown };
  if (answer.status !== 200 || errors !== undefined || data === undefined || data === null) {
    throw new GhFailure('unexpected');
  }
  return data;
}

/** Follows the pages to the last one. */
export async function everyPage<T>(
  read: (after: string | undefined) => Promise<Page<T>>,
): Promise<T[]> {
  const all: T[] = [];
  let after: string | undefined;
  do {
    const { nodes, pageInfo } = await read(after);
    all.push(...nodes);
    after = pageInfo.endCursor ?? undefined;
    if (!pageInfo.hasNextPage) return all;
  } while (after !== undefined);
  // GitHub says that there is more, and not where: a part is never given as the whole.
  throw new GhFailure('unexpected');
}
