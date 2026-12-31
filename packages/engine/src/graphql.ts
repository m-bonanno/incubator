import { GhFailure, type Answer } from './gh.ts';

export interface Page<T> {
  readonly pageInfo: { readonly hasNextPage: boolean; readonly endCursor: string | null };
  readonly nodes: readonly T[];
}

interface Told {
  readonly data?: unknown;
  readonly errors?: readonly { readonly extensions?: { readonly saml_failure?: unknown } }[];
}

/**
 * What a query gave. It is not whole when GitHub left out an organisation that asks for its single
 * sign-on: it says so in an error beside the data, or in a header alone. Any other error is a failure.
 */
export function partOf(answer: Answer): { readonly data: unknown; readonly whole: boolean } {
  const { data, errors = [] } = (answer.body ?? {}) as Told;
  const others = errors.filter(({ extensions }) => extensions?.saml_failure !== true);
  if (answer.status !== 200 || others.length > 0 || data === undefined || data === null) {
    throw new GhFailure('unexpected');
  }
  const partial = answer.headers.get('x-github-sso')?.startsWith('partial-results') ?? false;
  return { data, whole: errors.length === 0 && !partial };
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
