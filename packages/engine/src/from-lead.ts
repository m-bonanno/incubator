import type { Ended, FromLead, Proposed } from '@monster-oven/core';
import { LIMITS } from '../container/limits.ts';
import { fields, flag, id, list, oneOf, textOf, time, type Shape } from './shapes.ts';

const HOW: readonly Ended[] = [
  ...(['done', 'stopped', 'signed out', 'limit', 'no model'] as const),
  ...(['unreachable', 'no session', 'too long', 'unexpected'] as const),
];
const upTo = (most: number, item: (value: unknown) => boolean) => (value: unknown) =>
  list(item)(value) && (value as readonly unknown[]).length <= most;

const isAsked = fields({
  title: textOf(1, LIMITS.title),
  question: textOf(1, LIMITS.question),
  why: textOf(1, LIMITS.why),
  options: upTo(
    LIMITS.options,
    fields({ label: textOf(1, LIMITS.option), description: textOf(0, LIMITS.description) }),
  ),
});

const areIssues = upTo(
  LIMITS.issues,
  fields({
    title: textOf(1, LIMITS.issueTitle),
    body: textOf(1, LIMITS.body),
    after: upTo(LIMITS.issues, id),
  }),
);
/** An issue comes only after those before it, or they could not be created in their order. */
const isProposed = fields({
  title: textOf(1, LIMITS.title),
  issues: (value) =>
    areIssues(value) &&
    (value as Proposed['issues']).every(({ after }, at) => after.every((place) => place <= at)),
  existing: upTo(LIMITS.existing, fields({ number: id, why: textOf(1, LIMITS.why) })),
  none: textOf(0, LIMITS.why),
});

export const isReview = fields(
  {
    findings: upTo(
      LIMITS.findings,
      fields(
        {
          where: textOf(1, LIMITS.where),
          what: textOf(1, LIMITS.why),
          serious: flag,
          is: oneOf('fixed', 'left'),
          why: textOf(1, LIMITS.why),
        },
        { inPull: textOf(0, LIMITS.why) },
      ),
    ),
    notTried: textOf(0, LIMITS.why),
  },
  { notTriedInPull: textOf(0, LIMITS.why) },
);

export const isAnswered = fields({
  words: textOf(1, LIMITS.why),
  notTried: textOf(0, LIMITS.why),
  notTriedInPull: textOf(0, LIMITS.why),
});

const SHAPES: readonly ((value: unknown) => boolean)[] = [
  fields({ is: oneOf('ready') }),
  fields({ is: oneOf('refused'), why: oneOf('no skill', 'unexpected') }),
  fields({ is: oneOf('asked'), asked: isAsked }),
  fields({ is: oneOf('proposed'), proposed: isProposed }),
  fields({
    is: oneOf('gave up'),
    gaveUp: fields({ why: oneOf('no test', 'larger', 'blocked'), words: textOf(1, LIMITS.why) }),
  }),
  fields({ is: oneOf('reviewed'), review: isReview }),
  fields({
    is: oneOf('wrote'),
    written: fields({
      title: textOf(1, LIMITS.pullTitle),
      body: textOf(1, LIMITS.body),
      language: oneOf('it', 'en', 'other'),
    }),
  }),
  fields({ is: oneOf('answered'), answer: isAnswered }),
  fields({ is: oneOf('told why'), words: textOf(1, LIMITS.why) }),
  fields({ is: oneOf('solved'), words: textOf(1, LIMITS.why) }),
  fields({ is: oneOf('ended'), how: oneOf(...HOW) }, { until: time }),
];
const isSaid = ((value) => SHAPES.some((shape) => shape(value))) as Shape<FromLead>;

/** More than any line that is meant: what comes from a session is not believed. */
const LONGEST = 1024 * 1024;

/** Cuts in lines what the container writes, and drops what is not one of the things it can say. */
export function fromLead(hear: (said: FromLead) => void): (part: Buffer) => void {
  let parts: Buffer[] = [];
  let length = 0;
  let isTooLong = false;

  function takeLine(): void {
    const line = Buffer.concat(parts).toString();
    const isWhole = !isTooLong;
    [parts, length, isTooLong] = [[], 0, false];
    if (!isWhole) return;
    try {
      const said: unknown = JSON.parse(line);
      if (isSaid(said)) hear(said);
    } catch {
      // Not ours: a program in there wrote it.
    }
  }

  function add(part: Buffer): void {
    length += part.length;
    isTooLong ||= length > LONGEST;
    if (isTooLong) parts = [];
    else parts.push(part);
  }

  return (part) => {
    let from = 0;
    for (;;) {
      const end = part.indexOf('\n', from);
      if (end === -1) break;
      add(part.subarray(from, end));
      takeLine();
      from = end + 1;
    }
    add(part.subarray(from));
  };
}
