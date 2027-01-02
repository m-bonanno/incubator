import { existsSync } from 'node:fs';
import { appendFile, copyFile, link, mkdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { Remote } from '../../../engine/src/fixtures/made-up-remote.cjs';
import type { Told } from '../../../engine/src/outgoing.ts';
import { writeWhole } from '../../../engine/src/whole-file.ts';
import type {
  Answered,
  Asked,
  Ended,
  GaveUp,
  Proposed,
  ReadChange,
  Review,
  Written,
} from '@monster-oven/core';

const WINDOWS = process.platform === 'win32';

/** Two folders, each the whole PATH of an app: one has the stand-ins for `gh` and `wslc`, one none. */
export async function makePaths(folder: string): Promise<{ with: string; without: string }> {
  const paths = { with: join(folder, 'with-gh'), without: join(folder, 'without-gh') };
  for (const path of Object.values(paths)) {
    await mkdir(path);
    // Its own folder, /usr/bin, can hold the real `gh`.
    if (!WINDOWS) await symlink('/usr/bin/setpriv', join(path, 'setpriv'));
  }
  const gh = join(paths.with, WINDOWS ? 'gh.exe' : 'gh');
  const wslc = join(paths.with, WINDOWS ? 'wslc.exe' : 'wslc');
  for (const program of [gh, wslc]) {
    await link(process.execPath, program).catch(() => copyFile(process.execPath, program));
  }
  return paths;
}

/** `gh` as it exits, an answer of GitHub, or none ever. */
export type Reply =
  | { readonly status?: number; readonly headers?: Record<string, string>; readonly body: object }
  | { readonly exit: number; readonly stderr?: string }
  | { readonly never: true }
  /** Those that the app creates, which are there from then on. */
  | { readonly issues: true }
  /** The merge of a pull request, and whether it is merged. */
  | { readonly merges: true }
  /** Under the name `remote`: what is there and can be written, as it was at first. */
  | { readonly remote: Remote };

/** By the address, or by the query's name and what it is asked of. `*` is for every call. */
export type Scenario = Readonly<Record<string, Reply>>;

export interface Called {
  readonly args: readonly string[];
  readonly input?: string;
  readonly variables: Readonly<Record<string, string>>;
}

const require = createRequire(import.meta.url);

/** Of each app's data, the folders of its stand-ins. */
const folders = new Map<string, Set<string>>();
const addFolder = (userData: string, folder: string) =>
  folders.set(userData, new Set(folders.get(userData)).add(folder));

/** When the app asked its stand-ins for each thing, and when each ended, in their order. */
export async function whenAsked(userData: string): Promise<string[]> {
  const all = [...(folders.get(userData) ?? [])].map((folder) =>
    readFile(join(folder, 'when.log'), 'utf8').catch(() => ''),
  );
  return (await Promise.all(all)).join('').split('\n').filter(Boolean).sort();
}

/** How the closed environment is, and what each step of a trial does there, by its name. */
export interface Closed {
  readonly prepared?: boolean;
  readonly signedIn?: boolean;
  readonly trial?: Readonly<
    Record<string, { readonly code?: number; readonly prints?: string; readonly waits?: boolean }>
  >;
  /** How long each step of a trial takes. */
  readonly trialMs?: number;
  /** The checks that are red, by the tree of the files that they are tried on. */
  readonly red?: Readonly<Record<string, readonly string[]>>;
  /** The objects of git of a change that goes out. */
  readonly outgoing?: Told;
  /** What each turn of the review, of the text, and of why it stopped gives. */
  readonly others?: {
    readonly review?: readonly ('nothing ever' | (Review & { readonly change?: ReadChange }))[];
    readonly text?: readonly ('nothing ever' | Written)[];
    readonly why?: readonly ('nothing ever' | { readonly words: string })[];
  };
  /** Each session has all that Claude gives, from the first: else they go on from one to another. */
  readonly forEach?: boolean;
  /** With `forEach`: what each turn of an issue at work gives, by its task. The last one stays. */
  readonly work?: Readonly<Partial<Record<'1.1' | '1.2' | '1.3' | '1.4', readonly Gives[]>>>;
}

/** What a turn of the made-up Claude ends with. */
export type Gives =
  | Asked
  | Proposed
  | 'nothing ever'
  /** What it left in its files. */
  | { readonly change: ReadChange }
  /** To what the person has asked for, with what it changed for it, if anything. */
  | { readonly answer: Answered; readonly change?: ReadChange }
  | { readonly gaveUp: GaveUp }
  | { readonly how: Ended };

/** The closed environment of an app, with what a made-up Claude gives at each of its turns. */
export async function prepareClaude(
  folder: string,
  userData: string,
  gives: readonly Gives[],
  says: Closed = {},
): Promise<{
  /** All that was said to Claude, but to those that are in `others`. */
  readonly heard: () => Promise<string[]>;
  readonly heardByOthers: () => Promise<{ readonly does: string; readonly text: string }[]>;
  /** The language that each turn was told to speak to the person in, or `none`. */
  readonly languages: () => Promise<string[]>;
  /** Can be called while the app runs. */
  readonly says: (next: Closed) => Promise<void>;
}> {
  const { prepare } = require('../../../engine/src/fixtures/pretend-wslc.cjs') as {
    prepare: (folder: string, cwd: string) => void;
  };
  prepare(folder, userData);
  addFolder(userData, folder);
  const session = join(import.meta.dirname, 'interview.cjs');
  /** What a session that is given a change finds in its copy. */
  const treesOf = (all: readonly Gives[]) =>
    Object.fromEntries(
      all.flatMap((one) =>
        typeof one === 'object' && 'change' in one ? [[one.change.tree, one.change]] : [],
      ),
    );
  const write = (next: Closed) => {
    const trees = treesOf([...gives, ...Object.values(next.work ?? {}).flat()]);
    return writeWhole(join(folder, 'says.json'), { trees, ...next, session });
  };
  const linesOf = async (name: string) =>
    (await readFile(join(folder, name), 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as unknown);
  await write(says);
  await writeFile(join(folder, 'gives.json'), JSON.stringify(gives));
  await writeFile(join(folder, 'heard.jsonl'), '');
  await writeFile(join(folder, 'others.jsonl'), '');
  await writeFile(join(folder, 'languages.jsonl'), '');
  return {
    says: write,
    heard: () => linesOf('heard.jsonl') as Promise<string[]>,
    languages: () => linesOf('languages.jsonl') as Promise<string[]>,
    heardByOthers: () =>
      linesOf('others.jsonl') as ReturnType<
        Awaited<ReturnType<typeof prepareClaude>>['heardByOthers']
      >,
  };
}

export interface StandIn {
  readonly folder: string;
  /** Can be called while the app runs. */
  readonly says: (scenario: Scenario) => Promise<void>;
  readonly calls: () => Promise<Called[]>;
  /** What was written on it until now. */
  readonly remote: () => Promise<Remote>;
  /** The issues that the app has created, the newest first. */
  readonly created: () => Promise<Created[]>;
  readonly merged: () => Promise<Merged[]>;
}

export interface Created {
  readonly number: number;
  readonly title: string;
  readonly body: string;
}

/** A pull request that the app has merged. */
export interface Merged {
  readonly number: number;
  readonly commit: string;
  /** The commit that the merge made. */
  readonly made: string;
  /** In milliseconds. */
  readonly at: number;
}

/** `folder` is outside the app's data, which must hold nothing of a scenario. */
export async function prepareStandIn(
  folder: string,
  userData: string,
  scenario: Scenario,
): Promise<StandIn> {
  const says = (next: Scenario) => writeWhole(join(folder, 'scenario.json'), next);
  addFolder(userData, folder);
  await says(scenario);
  // Kept, when it is the folder of an app that was open before.
  await appendFile(join(folder, 'calls.jsonl'), '');
  await writeFile(
    join(userData, 'api.js'),
    `require(${JSON.stringify(join(import.meta.dirname, 'api.cjs'))})(${JSON.stringify(folder)});\n`,
  );
  async function listIn(name: string): Promise<unknown> {
    const file = join(folder, name);
    return existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : [];
  }
  return {
    folder,
    says,
    remote: async () => JSON.parse(await readFile(join(folder, 'remote.json'), 'utf8')) as Remote,
    created: async () => (await listIn('issues.json')) as Created[],
    merged: async () => (await listIn('merges.json')) as Merged[],
    calls: async () =>
      (await readFile(join(folder, 'calls.jsonl'), 'utf8'))
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Called),
  };
}
