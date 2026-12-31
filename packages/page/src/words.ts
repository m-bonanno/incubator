import {
  supposeRelease,
  type Facts,
  type FailureKind,
  type Offered,
  type Refused,
  type Unhandled,
  type Workflow,
} from '@monster-oven/core';
import type { Words } from './languages/english.ts';

export const lineOf = (words: Words, { name, whyNot }: Offered): string =>
  whyNot === undefined ? name : `${name} — ${words.choose.whyNot[whyNot]}`;

/** Why the engine gave no answer, or not the one that was asked for. */
export interface Problem {
  readonly kind: FailureKind | Refused | 'broken';
  readonly until?: number;
}

export const problem = (words: Words, { kind, until }: Problem): string =>
  kind === 'limit' ? words.problemLimit(until) : words.problem[kind];

export const protectionMissing = (
  words: Words,
  protection: Facts['protection'],
): string | undefined => (protection === 'some' ? undefined : words.form.protection[protection]);

export const fileOf = ({ path }: Pick<Workflow, 'path'>): string =>
  path.slice(path.lastIndexOf('/') + 1);

/** What the release was supposed from, in the order in which it is supposed. */
export function signsOf({ form: { signs: say } }: Words, facts: Facts): string {
  const { workflows, releaseFiles, tags, releases } = facts;
  if (!workflows.told) return say.notTold;
  const signs = workflows.value.filter(({ sign }) => sign);
  const on = signs.filter(({ off }) => !off);
  const supposed = supposeRelease(facts);
  const byItself = on.find(
    ({ path }) => supposed?.how === 'by itself' && supposed.workflow === path,
  );
  if (byItself) return say.byItself(fileOf(byItself));
  const [first] = on;
  if (first) return say.notByMerge(fileOf(first));
  const [off] = signs;
  if (off) return say.off(fileOf(off));

  const none = workflows.value.length === 0 ? `${say.noWorkflow} ` : '';
  const [file] = releaseFiles;
  if (file !== undefined) return `${none}${say.tool(file)}`;
  if (tags + releases > 0) return `${none}${say.released}`;
  return `${none}${say.none}`;
}

/** A number that GitHub told, or as much of it as is known. */
export function atLeast(
  form: Words['form'],
  { count, whole }: { readonly count: number; readonly whole: boolean },
  none: string,
): string {
  if (count === 0) return whole ? none : form.unknown;
  return whole ? String(count) : form.atLeast(count);
}

export function ruleName({ form }: Words, { rule, setting }: Unhandled): string {
  const known: Readonly<Partial<Record<string, string>>> = form.rules;
  const own = setting ?? rule;
  return known[own] ?? own;
}

const NEVER_STOPS_A_MERGE = new Set([
  'creation',
  'deletion',
  'non_fast_forward',
  'copilot_code_review',
]);

/** One line for each rule or setting, and what follows from them. */
export function notHandled(words: Words, list: readonly Unhandled[]): string[] {
  const { form } = words;
  const lines = list.map((one) => {
    const name = ruleName(words, one);
    return one.setting === undefined ? form.ruleNotHandled(name) : form.settingNotHandled(name);
  });
  const stops = list.some(({ rule }) => !NEVER_STOPS_A_MERGE.has(rule));
  return [...new Set(lines), ...(stops ? [form.mayRefuse] : [])];
}
