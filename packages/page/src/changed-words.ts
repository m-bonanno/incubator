import {
  checkKey,
  type Change,
  type Release,
  type RequiredCheck,
  type Unhandled,
} from '@monster-oven/core';
import type { Words } from './languages/english.ts';
import { atLeast, fileOf, ruleName } from './words.ts';

export interface ChangedWords {
  readonly name: string;
  readonly before: string;
  readonly now: string;
}

const listed = (names: readonly string[], none: string) => names.join(', ') || none;

function checksNow(
  { form, changed }: Words,
  before: readonly RequiredCheck[],
  now: readonly RequiredCheck[],
): readonly string[] {
  const [had, has] = [before, now].map((list) => new Set(list.map(checkKey)));
  const added = now.filter((one) => !had?.has(checkKey(one)));
  const gone = before.filter((one) => !has?.has(checkKey(one)));
  const names = (list: typeof added, others: typeof added) =>
    list
      .map(({ name, app }) =>
        app !== undefined && others.some((other) => other.name === name)
          ? `${name} (${form.app(app)})`
          : name,
      )
      .join(', ');
  return [
    ...(added.length > 0 ? [changed.added(names(added, gone))] : []),
    ...(gone.length > 0 ? [changed.gone(names(gone, added))] : []),
  ];
}

function unhandledNow(
  words: Words,
  before: readonly Unhandled[],
  now: readonly Unhandled[],
): readonly string[] {
  const keyOf = ({ source, rule, setting }: Unhandled) => [source, rule, setting].join();
  const [had, has] = [before, now].map((list) => new Set(list.map(keyOf)));
  const values = new Set(before.map((one) => JSON.stringify(one)));
  const say = (list: readonly Unhandled[], as: (names: string) => string) =>
    list.length > 0 ? [as(list.map((one) => ruleName(words, one)).join(', '))] : [];
  const { added, gone, otherValue } = words.changed;
  return [
    ...say(
      now.filter((one) => !had?.has(keyOf(one))),
      added,
    ),
    ...say(
      before.filter((one) => !has?.has(keyOf(one))),
      gone,
    ),
    ...say(
      now.filter((one) => had?.has(keyOf(one)) && !values.has(JSON.stringify(one))),
      otherValue,
    ),
  ];
}

function releaseWords({ form }: Words, release: Release): string {
  const how = form.releases[release.how];
  return 'workflow' in release ? `${how}: ${fileOf({ path: release.workflow })}` : how;
}

/** One change, with what was confirmed and what GitHub says now. */
export function changedWords(words: Words, change: Change): ChangedWords {
  const { form, changed } = words;
  switch (change.point) {
    case 'base': {
      const { before, after } = change;
      const now = after.is === 'renamed' ? changed.baseRenamed(after.to) : changed.baseGone;
      return { name: form.base, before: before.name, now };
    }
    case 'defaultBranch':
      return { name: changed.defaultBranch, before: change.before, now: change.after };
    case 'ways': {
      const [before = '', now = ''] = [change.before, change.after].map(({ list }) =>
        listed(
          list.map((way) => form.ways[way]),
          form.noWay,
        ),
      );
      return { name: form.way, before, now };
    }
    case 'checks': {
      const { before, after } = change;
      const count = ({ list, whole }: typeof after) =>
        atLeast(form, { count: list.length, whole }, form.noChecks);
      const now = [count(after), ...checksNow(words, before.list, after.list)];
      return { name: form.requiredChecks, before: count(before), now: now.join('. ') };
    }
    case 'approvals': {
      const { before, after } = change;
      return {
        name: form.approvals,
        before: atLeast(form, before, form.noApprovals),
        now: atLeast(form, after, form.noApprovals),
      };
    }
    case 'upToDate': {
      const say = (told: typeof change.after) =>
        told.told ? (told.value ? form.yes : form.no) : form.unknown;
      return { name: form.upToDate, before: say(change.before), now: say(change.after) };
    }
    case 'account': {
      const { before, after } = change;
      return { name: form.account, before: form.accounts[before], now: form.accounts[after] };
    }
    case 'unhandled': {
      const { before, after } = change;
      const names = [...new Set(before.list.map((one) => ruleName(words, one)))];
      return {
        name: form.notHandled,
        before: listed(names, before.whole ? form.noWay : form.unknown),
        now:
          after.list.length === 0
            ? form.noWay
            : listed(
                [unhandledNow(words, before.list, after.list).join('. ')].filter(Boolean),
                listed(names, form.noWay),
              ),
      };
    }
    case 'release': {
      const { before, after } = change;
      let now = changed.workflowGone;
      if (after.is === 'off') now = changed.workflowOff;
      if (after.is === 'possible') {
        now = changed.canRelease(after.by.map((path) => fileOf({ path })).join(', '));
      }
      return { name: form.release, before: releaseWords(words, before), now };
    }
  }
}
