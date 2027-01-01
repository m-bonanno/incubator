import { createHash, randomUUID } from 'node:crypto';
import {
  bodyOf,
  findPrivate,
  isToConfirm,
  LONGEST_TEXT,
  type Asked,
  type Failure,
  type IdeaIssue,
  type IdeaNow,
  type IdeaState,
  type IdeaTrouble,
  type PrivateFound,
  type Proposed,
  type State,
} from '@monster-oven/core';
import type { Acts } from './acts.ts';
import * as calls from './calls.ts';
import { GhFailure, type Gh } from './gh.ts';
import type { IdeasFolder, KeptIdea } from './ideas-file.ts';
import { CREATE_ISSUE, failureOf, newestIssues, type Issue, type ToCreate } from './issues.ts';
import type { Journal } from './journal.ts';
import { Refusal, type Repositories } from './repositories.ts';
import type { Sessions, Turned } from './sessions.ts';

/** What the act that creates an issue asks of the ideas, which are made after it. */
export interface Drafts {
  of: (draft: string) => ToCreate | undefined;
  readonly failures: Map<string, Failure | 'not created'>;
}
export const createDrafts = (): Drafts => ({ of: () => undefined, failures: new Map() });

export interface Ideas {
  /** Goes on with what a stop left half way. */
  readonly start: () => void;
  readonly state: () => Pick<State, 'ideas' | 'unreadableIdeas'>;
  readonly begin: (what: {
    readonly id: string;
    readonly repository: number;
    readonly text: string;
  }) => Promise<void>;
  readonly answer: (
    what: OfQuestion & {
      /** In the person's words, or those of an option. */ readonly text: string;
    },
  ) => Promise<void>;
  /** The person has decided enough: the issues come without this answer. */
  readonly enough: (what: OfQuestion) => Promise<void>;
  readonly change: (what: OfProposal & { readonly text: string }) => Promise<void>;
  readonly create: (what: OfProposal & { readonly notPrivate: boolean }) => Promise<void>;
  readonly again: (what: { readonly idea: string }) => Promise<void>;
  /** Also for one whose issues are all there: nothing of it stays on the computer. */
  readonly throwAway: (what: { readonly idea: string }) => Promise<void>;
  readonly stop: () => void;
}
interface OfQuestion {
  readonly idea: string;
  readonly question: string;
}
interface OfProposal {
  readonly idea: string;
  readonly proposal: string;
}

/** Opus for the interview (decision 32): the newest that Claude Code knows. */
const MODEL = 'opus';
const SKILL = 'grill-me';
const LOOK_EVERY_MS = 100;

// Never the bare words of a person: what begins with `/` is a command for Claude Code.
const ANSWER = (answer: string) => `The person answers:\n\n${answer}`;
const ENOUGH =
  'The person says that enough was decided. Ask nothing more, and call `propose_issues` now. For what is still open take the answer that you recommend, and say in the issues that it is an assumption.';
const CHANGE = (words: string) =>
  `The person has read the issues, and asks for this change:\n\n${words}\n\nMake it, then call \`propose_issues\` again with all the issues.`;
const REMIND =
  'The person saw nothing: you ended without a tool. Call `ask` with one question, or `propose_issues`, now.';

function firstWords({ text, decided, owed }: KeptIdea): string {
  const before = decided.map(({ question, answer }) => `- ${question}\n  ${answer}`);
  return [
    `/${SKILL} ${text}`,
    ...(before.length === 0 ? [] : ['Decided already, do not ask it again:', ...before]),
    ...(owed === undefined || owed === '' ? [] : [owed]),
  ].join('\n\n');
}

const MOST_OF_BODY = 300;
const MOST_MATERIAL = 40_000;
function materialOf(name: string, issues: readonly Issue[] | undefined): string {
  if (!issues) return `The issues of ${name} could not be read now.`;
  if (issues.length === 0) return `${name} has no issues yet.`;
  const lines = issues.map(({ number, open, title, body }) => {
    const words = body.replaceAll(/\s+/g, ' ').trim().slice(0, MOST_OF_BODY);
    const more = open && words !== '' ? `: ${words}` : '';
    return `#${String(number)} (${open ? 'open' : 'closed'}) ${title}${more}`;
  });
  return `The issues of ${name}, the newest first:\n${lines.join('\n')}`.slice(0, MOST_MATERIAL);
}

const fingerprint = ({ title, body, after }: IdeaIssue) =>
  createHash('sha256')
    .update(JSON.stringify([title, body, after]))
    .digest('hex');

const without = <K extends keyof KeptIdea>(
  idea: KeptIdea,
  ...names: readonly K[]
): Omit<KeptIdea, K> =>
  Object.fromEntries(
    Object.entries(idea).filter(([name]) => !(names as readonly string[]).includes(name)),
  ) as unknown as Omit<KeptIdea, K>;
/** With nothing that the page waits for. */
const bare = (idea: KeptIdea) => without(idea, 'question', 'proposal', 'owed', 'trouble');

export async function createIdeas(options: {
  readonly folder: IdeasFolder;
  readonly gh: Gh;
  readonly repositories: Pick<Repositories, 'state'>;
  readonly journal: Pick<Journal, 'memory' | 'state'>;
  readonly acts: Pick<Acts, 'decide'>;
  readonly sessions: Sessions;
  readonly drafts: Drafts;
  /** The names of the computer and of its person, which no issue should have. */
  readonly own: readonly string[];
}): Promise<Ideas> {
  const { folder, gh, repositories, journal, acts, sessions, drafts, own } = options;
  const first = await folder.read();
  const kept = new Map(first.ideas.map((idea) => [idea.id, idea]));
  const { whole } = first;
  let stopped = false;
  /** What goes on by itself, for each idea: one thing after the other. */
  const works = new Map<string, Promise<void>>();
  let last: Promise<unknown> = Promise.resolve();
  /** Each change of an idea sees the one before it: two presses, or a press while Claude answers. */
  function inTurn(change: () => Promise<void>): Promise<void> {
    const done = last.then(change);
    last = done.catch(() => undefined);
    return done;
  }
  /** The one that Claude works on: the others wait for its place. */
  let atWork: string | undefined;
  const issuesOf = new Map<string, readonly Issue[]>();
  // A function, so that each wait is followed by a fresh look.
  const isStopped = () => stopped;

  drafts.of = (draft) => {
    for (const { proposal, yes } of kept.values()) {
      const issue = proposal?.issues.find(({ id }) => id === draft);
      if (!proposal || !issue || yes === undefined || issue.created) continue;
      const body = bodyOf(issue, proposal.issues);
      return { title: issue.title, body, text: fingerprint(issue), since: yes };
    }
    return undefined;
  };

  /** What is not written has not happened, for the person. */
  async function save(idea: KeptIdea): Promise<void> {
    try {
      await folder.write(idea);
    } catch (error) {
      const { code = 'no code' } = error as NodeJS.ErrnoException;
      console.error(`An idea was not written: ${code}`);
      throw new Refusal('not saved');
    }
    kept.set(idea.id, idea);
  }

  /** What Claude or GitHub gave is not lost when the disk refuses it. */
  const note = (idea: KeptIdea): Promise<void> =>
    inTurn(async () => {
      // Thrown away meanwhile.
      if (!kept.has(idea.id) || kept.get(idea.id)?.gone) return;
      await save(idea).catch(() => kept.set(idea.id, idea));
    });

  const repositoryOf = (id: number) =>
    repositories.state().repositories.find((one) => one.id === id);

  function given(idea: KeptIdea, said: Given): KeptIdea {
    const next = { ...bare(idea), begun: true };
    if (said.is === 'asked') {
      const { asked } = said;
      return {
        ...next,
        title: idea.title ?? asked.title,
        question: { ...asked, id: randomUUID() },
      };
    }
    const { title, issues, existing, none } = said.proposed;
    const known = new Map(issuesOf.get(idea.id)?.map((one) => [one.number, one]));
    return {
      ...next,
      title,
      proposal: {
        id: randomUUID(),
        issues: issues.map((issue) => ({ ...issue, id: randomUUID() })),
        // A number that GitHub did not give is not shown: Claude can be wrong.
        existing: existing.flatMap(({ number, why }) => {
          const one = known.get(number);
          return one ? [{ number, why, title: one.title, url: one.url, open: one.open }] : [];
        }),
        none,
      },
    };
  }

  /** One turn of its session, and what it gave. */
  async function turnOf(idea: KeptIdea) {
    const { id, repository, name, begun } = idea;
    const repositoryNow = repositoryOf(repository);
    if (!repositoryNow) return { trouble: { why: 'not listed' } as const };
    const { base } = repositoryNow.profile.choices;
    let said: Given | undefined;
    let trouble: IdeaTrouble | undefined;

    async function material(): Promise<string> {
      try {
        issuesOf.set(id, await newestIssues(gh, repository));
      } catch (error) {
        // To begin without them could write an issue that is there already.
        if (!begun) throw troubled(error);
      }
      return materialOf(name, issuesOf.get(id));
    }
    async function files(): Promise<Buffer> {
      let archive: Buffer | 'too large';
      try {
        archive = await gh.fetch(calls.files(repository, base));
      } catch (error) {
        throw troubled(error);
      }
      if (archive !== 'too large') return archive;
      trouble = { why: 'too large' };
      throw new Error('too large');
    }
    function troubled(error: unknown): unknown {
      if (error instanceof GhFailure) trouble = { why: 'github', failure: failureOf(error) };
      return error;
    }

    const turned: Turned = await sessions.turn({
      ...{ repository, session: id, model: MODEL, skill: SKILL },
      text: begun ? (idea.owed ?? REMIND) : firstWords(idea),
      material,
      ...(begun ? {} : { files }),
      isMeant: () => kept.get(id)?.owed !== undefined && !kept.get(id)?.gone,
      onWork: () => (atWork = id),
      onSaid: (one) => {
        if (one.is === 'asked' || one.is === 'proposed') said ??= one;
      },
    });
    if (atWork === id) atWork = undefined;
    return { said, turned, trouble };
  }

  /** Says to Claude what is owed, until there is something for the person. */
  async function interview(id: string): Promise<void> {
    let isReminded = false;
    for (;;) {
      const idea = kept.get(id);
      if (idea?.owed === undefined || idea.gone || idea.trouble || isStopped()) return;
      const { said, turned, trouble } = await turnOf(idea);
      // The program is closing: it goes on at the next start.
      if (isStopped()) return;
      const how = turned?.how;
      // A question that is there is good, however its turn ended.
      if (said) await note(given(idea, said));
      else if (trouble) await note({ ...idea, trouble });
      else if (how === 'no session' && idea.begun) await note({ ...idea, begun: false });
      else if (how === 'done' && !isReminded) {
        isReminded = true;
        await note({ ...idea, begun: true, owed: REMIND });
      } else await note({ ...idea, trouble: troubleOf(turned) });
    }
  }

  /** Each issue after the one before it, so that it can name its number. */
  async function createThem(id: string, isNewYes: boolean): Promise<void> {
    for (;;) {
      const idea = kept.get(id);
      if (idea?.yes === undefined || !idea.proposal || isStopped()) return;
      const { proposal, repository, name } = idea;
      const draft = proposal.issues.find(({ created }) => !created);
      if (!draft) {
        await note({ ...without(idea, 'yes'), text: '', decided: [] });
        await forget(idea);
        return;
      }
      const outcome = await outcomeOf(repository, draft, isNewYes);
      if (outcome === undefined) return;
      if (typeof outcome === 'number') {
        const created = {
          number: outcome,
          url: `https://github.com/${repositoryOf(repository)?.name ?? name}/issues/${String(outcome)}`,
        };
        const issues = proposal.issues.map((one) => (one === draft ? { ...one, created } : one));
        await note({ ...idea, proposal: { ...proposal, issues } });
      } else await note({ ...without(idea, 'yes'), trouble: outcome });
    }
  }

  /** The number of the issue, or why it is not there. Undefined when the program closes. */
  async function outcomeOf(
    repository: number,
    draft: IdeaIssue,
    isNewYes: boolean,
  ): Promise<number | IdeaTrouble | undefined> {
    const ended = (decision: string) =>
      journal
        .memory()
        .actsFor(decision)
        .find(({ outcome }) => outcome === 'done' || outcome === 'failed');
    let decision = journal
      .memory()
      .decisions()
      .findLast(({ kind, on }) => kind === CREATE_ISSUE && on.id === draft.id)?.decision;
    const isSpent =
      decision !== undefined &&
      (journal.memory().isVoid(decision, CREATE_ISSUE) ||
        (isNewYes && ended(decision)?.outcome === 'failed'));
    if (decision === undefined || isSpent) {
      decision = randomUUID();
      const on = { repository, what: 'task', id: draft.id } as const;
      const text = fingerprint(draft);
      if (!acts.decide({ entry: 'decision', decision, kind: CREATE_ISSUE, on, text })) {
        return { why: 'not written' };
      }
    }
    while (!isStopped()) {
      const act = ended(decision);
      if (act?.outcome === 'failed') {
        const failure = drafts.failures.get(draft.id) ?? 'not created';
        return failure === 'not created' ? { why: failure } : { why: 'github', failure };
      }
      if (act) return Number(act.found?.issue);
      // The journal was set aside: the yes is still the person's, and GitHub is asked first.
      if (journal.state() === 'usable' && !journal.memory().hasDecision(decision)) {
        return outcomeOf(repository, draft, isNewYes);
      }
      await new Promise((resolve) => setTimeout(resolve, LOOK_EVERY_MS).unref());
    }
    return undefined;
  }

  async function forget({ id, repository }: KeptIdea): Promise<void> {
    await sessions.forget({ repository, session: id }).catch(() => {
      console.error('A session was not forgotten');
    });
  }

  /** Its file goes last: until then the next start knows that its session is still there. */
  async function takeAway(idea: KeptIdea): Promise<void> {
    const isForgotten = await sessions
      .forget({ repository: idea.repository, session: idea.id })
      .then(
        () => true,
        () => false,
      );
    if (!isForgotten) return;
    await folder.remove(idea.id).catch(() => undefined);
    kept.delete(idea.id);
    issuesOf.delete(idea.id);
  }

  /** One thing at a time for each idea. */
  function goOn(id: string, work: () => Promise<void>): void {
    const before = works.get(id) ?? Promise.resolve();
    const now = before.then(work).catch((error: unknown) => {
      console.error(`An idea did not go on: ${error instanceof Error ? error.name : 'unknown'}`);
    });
    works.set(id, now);
  }

  function shown(id: string): KeptIdea {
    const idea = kept.get(id);
    if (!idea || idea.gone) throw new Refusal('moved on');
    return idea;
  }

  async function owe(idea: KeptIdea, owed: string, decided = idea.decided): Promise<void> {
    await save({ ...bare(idea), decided, owed });
    goOn(idea.id, () => interview(idea.id));
  }

  function asked(id: string, question: string) {
    const idea = shown(id);
    if (idea.question?.id !== question) throw new Refusal('moved on');
    return { idea, question: idea.question };
  }

  function proposed(id: string, proposal: string) {
    const idea = shown(id);
    const isOpen = idea.yes === undefined && idea.proposal?.issues.every(({ created }) => !created);
    if (idea.proposal?.id !== proposal) throw new Refusal('moved on');
    return { idea, proposal: idea.proposal, isOpen };
  }

  function foundIn({
    name,
    proposal,
  }: KeptIdea): Readonly<Record<string, readonly PrivateFound[]>> {
    // A person's name is often in that of their repositories, where everybody sees it.
    const notPublic = own.filter((one) => !name.toLowerCase().includes(one.toLowerCase()));
    return Object.fromEntries(
      (proposal?.issues ?? [])
        .map(({ id, title, body }) => [id, findPrivate(`${title}\n${body}`, notPublic)] as const)
        .filter(([, found]) => found.length > 0),
    );
  }

  function nowOf(idea: KeptIdea): IdeaNow {
    const { id, question, proposal, owed, trouble, yes, begun } = idea;
    if (owed !== undefined) {
      return trouble ? { is: 'held' } : { is: 'working', waits: atWork !== id, first: !begun };
    }
    if (question) return { is: 'question', question };
    if (!proposal) return { is: 'held' };
    if (yes !== undefined) return { is: 'creating', proposal };
    const isDone = proposal.issues.length > 0 && proposal.issues.every(({ created }) => created);
    return isDone ? { is: 'created', proposal } : { is: 'to read', proposal, found: foundIn(idea) };
  }

  return {
    start() {
      if (kept.size === 0) return;
      void sessions.sweep();
      for (const idea of kept.values()) {
        if (idea.gone) void takeAway(idea);
        else if (idea.yes !== undefined) goOn(idea.id, () => createThem(idea.id, false));
        else if (idea.owed !== undefined) goOn(idea.id, () => interview(idea.id));
      }
    },

    state: () => ({
      ideas: [...kept.values()]
        .filter(({ gone }) => !gone)
        .map((idea): IdeaState => ({
          id: idea.id,
          repository: idea.repository,
          text: idea.text,
          ...(idea.title === undefined ? {} : { title: idea.title }),
          decided: idea.decided,
          now: nowOf(idea),
          ...(idea.trouble ? { trouble: idea.trouble } : {}),
        })),
      ...(whole ? {} : { unreadableIdeas: folder.path }),
    }),

    begin: ({ id, repository, text }) =>
      inTurn(async () => {
        // The same press, twice.
        if (kept.has(id)) return;
        const one = repositoryOf(repository);
        if (!one) throw new Refusal('not listed');
        if (isToConfirm(one)) throw new Refusal('to confirm');
        if (journal.state() !== 'usable') throw new Refusal('no journal');
        if (sessions.environment() !== 'ready') throw new Refusal('not ready');
        await save({
          ...{ id, repository, name: one.name, createdAt: Date.now(), text },
          ...{ decided: [], begun: false, owed: '' },
        });
        goOn(id, () => interview(id));
      }),

    answer: ({ idea: id, question: questionId, text }) =>
      inTurn(async () => {
        const { idea, question } = asked(id, questionId);
        const decided = [...idea.decided, { question: question.question, answer: text }];
        await owe(idea, ANSWER(text), decided);
      }),

    enough: ({ idea: id, question }) =>
      inTurn(async () => {
        await owe(asked(id, question).idea, ENOUGH);
      }),

    change: ({ idea: id, proposal, text }) =>
      inTurn(async () => {
        const { idea, isOpen } = proposed(id, proposal);
        // Some are on GitHub already: what is left can only be created, or thrown away.
        if (!isOpen) throw new Refusal('moved on');
        await owe(idea, CHANGE(text));
      }),

    create: ({ idea: id, proposal: proposalId, notPrivate }) =>
      inTurn(async () => {
        const { idea, proposal } = proposed(id, proposalId);
        if (idea.yes !== undefined) return;
        if (proposal.issues.length === 0) throw new Refusal('moved on');
        if (!notPrivate && Object.keys(foundIn(idea)).length > 0) {
          throw new Refusal('private');
        }
        if (journal.state() !== 'usable') throw new Refusal('no journal');
        await save({ ...without(idea, 'trouble'), yes: Date.now() });
        goOn(id, () => createThem(id, true));
      }),

    again: ({ idea: id }) =>
      inTurn(async () => {
        const idea = shown(id);
        if (idea.owed === undefined || !idea.trouble) return;
        await save(without(idea, 'trouble'));
        goOn(id, () => interview(id));
      }),

    throwAway: ({ idea: id }) =>
      inTurn(async () => {
        const idea = kept.get(id);
        if (!idea || idea.gone) return;
        // An issue can be on its way: it would be there with nobody who knows it.
        if (idea.yes !== undefined) throw new Refusal('moved on');
        const { repository, name, createdAt } = idea;
        const gone: KeptIdea = {
          ...{ id, repository, name, createdAt, text: '', decided: [], begun: false, gone: true },
        };
        await save(gone);
        void takeAway(gone);
      }),

    stop() {
      stopped = true;
    },
  };
}

type Given =
  | { readonly is: 'asked'; readonly asked: Asked }
  | { readonly is: 'proposed'; readonly proposed: Proposed };

function troubleOf(turned: Turned | undefined): IdeaTrouble {
  const { how = 'unexpected', until } = turned ?? {};
  if (how === 'done') return { why: 'no question' };
  if (how === 'stopped') return { why: 'unexpected' };
  return { why: how, ...(until === undefined ? {} : { until }) };
}

/** What a person can send of their own. */
export const isWords = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= LONGEST_TEXT;
