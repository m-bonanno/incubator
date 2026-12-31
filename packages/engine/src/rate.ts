import type { Answer } from './gh.ts';

/** One of GitHub's two hourly limits, after a read. */
export interface Rate {
  readonly cost: number;
  readonly remaining: number;
  readonly limit: number;
  readonly resetsAt: number;
}

/** What a read took of the two limits. Not there where GitHub does not say it. */
export interface Spent {
  readonly graphql?: Rate | undefined;
  readonly rest?: Rate | undefined;
}

export function graphqlRate(body: unknown): Rate | undefined {
  const { rateLimit } =
    (body as { data?: { rateLimit?: Omit<Rate, 'resetsAt'> & { resetAt: string } } }).data ?? {};
  if (!rateLimit) return undefined;
  const { cost, remaining, limit, resetAt } = rateLimit;
  return { cost, remaining, limit, resetsAt: Date.parse(resetAt) };
}

/** Each answer costs one, whatever it says. They can come back in any order. */
export function restRate(answers: readonly Answer[]): Rate | undefined {
  const all = (name: string) =>
    answers.map(({ headers }) => Number(headers.get(`x-ratelimit-${name}`)));
  const [remaining, limit, reset] = [
    Math.min(...all('remaining')),
    Math.max(...all('limit')),
    Math.max(...all('reset')),
  ];
  if (!(remaining >= 0 && limit > 0 && reset > 0)) return undefined;
  return { cost: answers.length, remaining, limit, resetsAt: reset * 1000 };
}

/** What two reads took, one after the other. */
export function bothOf(one: Spent, other: Spent): Spent {
  const sum = (a: Rate | undefined, b: Rate | undefined) =>
    a && b ? { ...b, cost: a.cost + b.cost } : (b ?? a);
  return { graphql: sum(one.graphql, other.graphql), rest: sum(one.rest, other.rest) };
}
