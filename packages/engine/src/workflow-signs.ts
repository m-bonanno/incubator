import { RELEASE_WORDS, type Workflow } from '@monster-oven/core';
import { parse } from 'yaml';

/** An entry of `.github/workflows`, as GitHub gives it: a folder has no text. */
export interface Entry {
  readonly name: string;
  readonly object: { readonly text?: string | null; readonly isTruncated?: boolean } | null;
}

type Read = Omit<Workflow, 'off'>;

interface Token {
  readonly takes: (letter: string) => boolean;
  readonly optional: boolean;
  readonly many: boolean;
}

function classOf(inside: string): (letter: string) => boolean {
  const ranges = [...inside.matchAll(/(.)-(.)|(.)/gsu)].map(
    ([, from, to, one]) => [from ?? one ?? '', to ?? one ?? ''] as const,
  );
  return (letter) => ranges.some(([from, to]) => from <= letter && letter <= to);
}

function tokensOf(pattern: string): Token[] {
  const tokens: Token[] = [];
  for (const [part] of pattern.matchAll(/\\.|\*+|\[[^\]]+\]|./gsu)) {
    const last = tokens.at(-1);
    if (part.startsWith('*')) {
      const any = part.length > 1;
      tokens.push({ takes: (letter) => any || letter !== '/', optional: true, many: true });
    } else if (last && part === '?') tokens[tokens.length - 1] = { ...last, optional: true };
    else if (last && part === '+') tokens[tokens.length - 1] = { ...last, many: true };
    else if (part.length > 2) {
      tokens.push({ takes: classOf(part.slice(1, -1)), optional: false, many: false });
    } else {
      const wanted = part.at(-1);
      tokens.push({ takes: (letter) => letter === wanted, optional: false, many: false });
    }
  }
  return tokens;
}

/** Walked one letter at a time, not as a RegExp: one made to be slow would stop the engine. */
function matches(pattern: string, name: string): boolean {
  const tokens = tokensOf(pattern);
  const skipping = (from: Iterable<number>) => {
    const places = new Set(from);
    // The set grows while it is walked.
    for (const place of places) if (tokens[place]?.optional) places.add(place + 1);
    return places;
  };
  let places = skipping([0]);
  for (const letter of name) {
    const next = [...places].flatMap((place) => {
      const token = tokens[place];
      if (!token?.takes(letter)) return [];
      return token.many ? [place, place + 1] : [place + 1];
    });
    places = skipping(next);
  }
  return places.has(tokens.length);
}

/** `!` takes out, and the last pattern that matches wins. */
export function letsThrough(patterns: readonly string[], name: string): boolean {
  let through = false;
  for (const pattern of patterns) {
    const takesOut = pattern.startsWith('!');
    if (matches(takesOut ? pattern.slice(1) : pattern, name)) through = !takesOut;
  }
  return through;
}

type Tree = Readonly<Record<string, unknown>>;

const isTree = (value: unknown): value is Tree =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const listOf = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).filter((one) => typeof one === 'string');

/** `on` can be one name, a list, or names with what narrows them. */
function triggersOf(on: unknown): Tree {
  return isTree(on) ? on : Object.fromEntries(listOf(on).map((name) => [name, null]));
}

/** A script has comments of its own, which the reading of the file does not leave out. */
const withoutComments = (text: string) =>
  text.includes('\n') ? text.replace(/(^|\s)#.*$/gm, '$1') : text;

function says(value: unknown): boolean {
  if (typeof value === 'string') return RELEASE_WORDS.test(withoutComments(value));
  if (Array.isArray(value)) return value.some(says);
  return (
    isTree(value) &&
    Object.entries(value).some(([key, one]) => RELEASE_WORDS.test(key) || says(one))
  );
}

function startsFor(trigger: unknown, base: string): boolean {
  if (!isTree(trigger)) return true;
  if ('branches' in trigger) return letsThrough(listOf(trigger.branches), base);
  if ('branches-ignore' in trigger) return !letsThrough(listOf(trigger['branches-ignore']), base);
  return !('tags' in trigger || 'tags-ignore' in trigger);
}

function readText(text: string, base: string) {
  const file: unknown = parse(text, { logLevel: 'error' });
  if (!isTree(file)) return { sign: false, afterMerge: false };
  const { on, ...rest } = file;
  const triggers = triggersOf(on);
  const { push } = triggers;
  return {
    ...(typeof file.name === 'string' && file.name !== '' ? { name: file.name } : {}),
    sign: 'release' in triggers || (isTree(push) && 'tags' in push) || says(rest),
    afterMerge: ['push', 'workflow_run'].some(
      (name) => name in triggers && startsFor(triggers[name], base),
    ),
  };
}

/** Undefined when it is not a workflow. A file that cannot be read whole is judged by its name. */
export function readWorkflow({ name, object }: Entry, base: string): Read | undefined {
  if (!/\.ya?ml$/.test(name) || object?.text === undefined) return undefined;
  const byName = {
    path: `.github/workflows/${name}`,
    name,
    sign: RELEASE_WORDS.test(name),
    afterMerge: false,
  };
  if (object.text === null || object.isTruncated === true) return byName;
  try {
    const read = readText(object.text, base);
    return { ...byName, ...read, sign: byName.sign || read.sign };
  } catch {
    return byName;
  }
}
