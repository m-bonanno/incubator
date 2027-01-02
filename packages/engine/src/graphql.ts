import { GhFailure, type Answer } from './gh.ts';

export interface Page<T> {
  readonly pageInfo: { readonly hasNextPage: boolean; readonly endCursor: string | null };
  readonly nodes: readonly T[];
}

export interface Fault {
  readonly type?: string;
  readonly path?: readonly (string | number)[];
  readonly extensions?: { readonly saml_failure?: unknown };
}

/** An organisation asks for its single sign-on. */
const isHidden = ({ extensions }: Fault) => extensions?.saml_failure === true;

/**
 * What a query gave. It is not whole when GitHub left out an organisation that asks for its single
 * sign-on: it says so in an error beside the data, or in a header alone. Any other error is a failure.
 */
export function partOf(answer: Answer): { readonly data: unknown; readonly whole: boolean } {
  const { data, errors = [] } = (answer.body ?? {}) as { data?: unknown; errors?: Fault[] };
  const others = errors.filter((error) => !isHidden(error));
  if (answer.status !== 200 || others.length > 0 || data === undefined || data === null) {
    throw new GhFailure('unexpected');
  }
  const partial = answer.headers.get('x-github-sso')?.startsWith('partial-results') ?? false;
  return { data, whole: errors.length === 0 && !partial };
}

/** Without the errors on `field`: what GitHub did not give there is missing, and the rest holds. */
export function withoutFaultsOn(field: string, answer: Answer): Answer {
  const { errors = [], ...body } = (answer.body ?? {}) as { errors?: readonly Fault[] };
  const others = errors.filter(({ path }) => !path?.includes(field));
  return { ...answer, body: others.length === 0 ? body : { ...body, errors: others } };
}

/** The repository that was asked for by its `node_id`. */
export function nodeOf(answer: Answer): object {
  const { data, errors } = (answer.body ?? {}) as {
    data?: { node?: object | null } | null;
    errors?: readonly Fault[];
  };
  const { node } = data ?? {};
  if (node && errors === undefined) return node;
  // GitHub does not tell a repository that is gone from one that the account may not see.
  const gone =
    node === null && (errors ?? []).every((error) => error.type === 'NOT_FOUND' || isHidden(error));
  throw new GhFailure(gone ? 'not found' : 'unexpected');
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
