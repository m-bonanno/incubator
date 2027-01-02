import * as calls from './calls.ts';
import type { Gh } from './gh.ts';
import { nodeOf, type Fault } from './graphql.ts';
import type { Ids } from './read-profile.ts';

interface Node {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly url: string;
  readonly state: string;
  readonly viewerDidAuthor: boolean;
  readonly author: { readonly login: string } | null;
}

export interface ReadIssue {
  readonly nodeId: string;
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly url: string;
  readonly mine: boolean;
  readonly author?: string;
}

/** GitHub changes the ends of the lines by itself: that is not another text. */
export const plain = (body: string): string => body.replaceAll('\r\n', '\n');

/** An issue as it is now. Undefined when it is closed, or not there. */
export async function readIssue(
  gh: Pick<Gh, 'ask'>,
  { id, nodeId }: Ids,
  number: number,
): Promise<ReadIssue | undefined> {
  const answer = await gh.ask(calls.issue(nodeId, number));
  const { data, errors = [] } = (answer.body ?? {}) as {
    data?: { node?: { issue?: unknown } | null };
    errors?: readonly Fault[];
  };
  const isMissing = ({ type, path }: Fault) => type === 'NOT_FOUND' && path?.[1] === 'issue';
  if (data?.node?.issue === null && errors.every(isMissing)) return undefined;

  const node = nodeOf(answer) as { readonly databaseId: number; readonly issue: Node };
  const { id: own, title, body, url, state, viewerDidAuthor: mine, author } = node.issue;
  if (node.databaseId !== id || state !== 'OPEN') return undefined;
  return {
    ...{ nodeId: own, number, title, body: plain(body), url, mine },
    ...(author ? { author: author.login } : {}),
  };
}
