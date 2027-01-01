import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  Decided,
  IdeaQuestion,
  IdeaTrouble,
  NewIdea,
  Proposal,
  Unsent,
} from '@monster-oven/core';
import { fields, flag, id, list, oneOf, text, time, uuid, type Shape } from './shapes.ts';
import { codeOf, writeWhole } from './whole-file.ts';

/** An idea, as it is kept to be taken up again. It has what was said, so it is apart from the rest. */
export interface KeptIdea {
  /** Also of its session. */
  readonly id: string;
  readonly repository: number;
  readonly name: string;
  readonly createdAt: number;
  readonly text: string;
  readonly title?: string;
  readonly decided: readonly Decided[];
  /** Its session has answered once, so it can be taken up again. */
  readonly begun: boolean;
  /** What is still to be said to Claude. */
  readonly owed?: string;
  readonly question?: IdeaQuestion;
  readonly proposal?: Proposal;
  /** What the person asked to change in the proposal, which stays until there is a new one. */
  readonly change?: string;
  readonly unsent?: Unsent;
  /** With it nothing goes on by itself. */
  readonly trouble?: IdeaTrouble;
  /** The person's yes, when it was given and not all the issues are there. */
  readonly yes?: number;
  /** Thrown away: its session is still to be forgotten. */
  readonly gone?: true;
}

/** Who uses it writes one thing at a time. */
export interface IdeasFolder {
  readonly path: string;
  /** `whole` is false when one could not be read: it is left where it is. */
  read(): Promise<{
    readonly ideas: readonly KeptIdea[];
    readonly whole: boolean;
    readonly newIdea?: NewIdea;
  }>;
  write(idea: KeptIdea): Promise<void>;
  remove(idea: string): Promise<void>;
  /** What is being written, before it is an idea. Undefined takes it away. */
  writeNew(idea: NewIdea | undefined): Promise<void>;
}

const VERSION = 1;
const isIssue = fields(
  { id: uuid, title: text, body: text, after: list(id) },
  { created: fields({ number: id, url: text }) },
);
const isOurs = fields({
  version: oneOf(VERSION),
  idea: fields(
    {
      ...{ id: uuid, repository: id, name: text, createdAt: time, text, begun: flag },
      decided: list(fields({ question: text, answer: text })),
    },
    {
      ...{ title: text, owed: text, change: text, yes: time, gone: oneOf(true) },
      unsent: fields({ at: uuid, text }, { chosen: text }),
      question: fields({
        ...{ id: uuid, title: text, question: text, why: text },
        options: list(fields({ label: text, description: text })),
      }),
      proposal: fields({
        ...{ id: uuid, issues: list(isIssue), none: text },
        existing: list(fields({ number: id, title: text, url: text, open: flag, why: text })),
      }),
      trouble: fields(
        { why: text },
        { until: time, failure: fields({ kind: text }, { until: time }) },
      ),
    },
  ),
}) as (value: unknown) => value is { readonly idea: KeptIdea };
const isNew = fields({
  version: oneOf(VERSION),
  newIdea: fields({ id: uuid, text }, { repository: id }),
}) as Shape<{ readonly newIdea: NewIdea }>;

export function openIdeasFolder(dataDir: string): IdeasFolder {
  const path = join(dataDir, 'ideas');
  const fileOf = (idea: string) => join(path, `${idea}.json`);
  const ofNew = join(path, 'new-idea.unsent');

  async function readNew(): Promise<{ readonly newIdea?: NewIdea }> {
    try {
      const content: unknown = JSON.parse(await readFile(ofNew, 'utf8'));
      return isNew(content) ? { newIdea: content.newIdea } : {};
    } catch {
      return {};
    }
  }

  return {
    path,
    async read() {
      let names: readonly string[];
      try {
        names = await readdir(path);
      } catch (error) {
        return { ideas: [], whole: codeOf(error) === 'ENOENT' };
      }
      const ideas: KeptIdea[] = [];
      let whole = true;
      for (const name of names) {
        const file = join(path, name);
        // Left by a crash: what it holds was never told to be saved.
        if (name.endsWith('.new')) await rm(file, { force: true });
        if (!name.endsWith('.json')) continue;
        try {
          const content: unknown = JSON.parse(await readFile(file, 'utf8'));
          if (isOurs(content)) ideas.push(content.idea);
          else whole = false;
        } catch {
          whole = false;
        }
      }
      ideas.sort((one, other) => one.createdAt - other.createdAt);
      return { ideas, whole, ...(await readNew()) };
    },
    async write(idea) {
      await mkdir(path, { recursive: true, mode: 0o700 });
      await writeWhole(fileOf(idea.id), { version: VERSION, idea });
    },
    remove: (idea) => rm(fileOf(idea), { force: true, maxRetries: 5 }),
    async writeNew(idea) {
      if (!idea) return rm(ofNew, { force: true, maxRetries: 5 });
      await mkdir(path, { recursive: true, mode: 0o700 });
      await writeWhole(ofNew, { version: VERSION, newIdea: idea });
    },
  };
}
