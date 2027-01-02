import type { Choices, Facts, Profile } from '@monster-oven/core';

/** What comes from a file or from a request is looked at field by field before it is believed. */
export type Shape<T> = (value: unknown) => value is T;
type Any = (value: unknown) => boolean;

const isTree = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const text = (value: unknown): value is string => typeof value === 'string';
/** Of a text that is written by others, or by the person. */
export const textOf =
  (least: number, most: number): Any =>
  (value) =>
    text(value) && value.trim().length >= least && value.length <= most;
export const flag: Any = (value) => typeof value === 'boolean';
export const isCount: Any = (value) => Number.isSafeInteger(value) && Number(value) >= 0;
export const id = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) > 0;
export const oneOf =
  (...values: readonly unknown[]): Any =>
  (value) =>
    values.includes(value);
export const uuid: Any = (value) =>
  text(value) && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value);
/** The name of a commit. */
export const isSha: Any = (value) => text(value) && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(value);
/** In milliseconds. */
export const time: Any = (value) => Number.isSafeInteger(value) && Number(value) > 0;
const either =
  (...shapes: readonly Any[]): Any =>
  (value) =>
    shapes.some((shape) => shape(value));
export const list =
  (item: Any): Any =>
  (value) =>
    Array.isArray(value) && value.every(item);

/** With all that is needed, and with nothing that is not known. */
export function fields(needed: Readonly<Record<string, Any>>, more: typeof needed = {}): Any {
  return (value) =>
    isTree(value) &&
    Object.entries(needed).every(([name, shape]) => shape(value[name])) &&
    Object.entries(value).every(
      ([name, one]) =>
        Object.hasOwn(needed, name) || (Object.hasOwn(more, name) && more[name]?.(one) === true),
    );
}

const told = (value: Any) =>
  either(fields({ told: oneOf(true), value }), fields({ told: oneOf(false) }));
const partly = (value: Any) => fields({ list: list(value), whole: flag });
const way = oneOf('squash', 'merge', 'rebase');

const FACTS: Readonly<Record<keyof Facts, Any>> = {
  base: either(
    fields({ name: text, is: oneOf('there', 'gone') }),
    fields({ name: text, is: oneOf('renamed'), to: text }),
  ),
  defaultBranch: text,
  protection: oneOf('none', 'some', 'partly hidden', 'not offered', 'unknown'),
  ways: partly(way),
  checks: partly(fields({ name: text }, { app: id })),
  approvals: fields({ count: isCount, whole: flag }),
  upToDate: told(flag),
  unhandled: partly(
    fields(
      { source: oneOf('ruleset', 'classic'), rule: text },
      { setting: text, value: () => true },
    ),
  ),
  account: oneOf('administrator', 'write', 'none'),
  workflows: told(
    list(fields({ path: text, name: text, off: flag, sign: flag, afterMerge: flag })),
  ),
  releaseFiles: list(text),
  tags: isCount,
  releases: isCount,
};

export const isChoices = fields(
  {
    base: text,
    checks: list(text),
    release: either(
      fields({ how: oneOf('by itself'), workflow: text }),
      fields({ how: oneOf('by hand', 'never') }),
    ),
  },
  { way, names: oneOf('conventional', 'free') },
) as Shape<Choices>;

export const isFacts = fields(FACTS) as Shape<Facts>;

export const isProfile = fields({
  facts: isFacts,
  choices: isChoices,
}) as Shape<Profile>;
