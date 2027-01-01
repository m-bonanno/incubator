import { createHash, randomUUID } from 'node:crypto';
import {
  bodyOf,
  findPrivate,
  isToConfirm,
  LONGEST_TEXT,
  type Asked,
  type CreationWaits,
  type Failure,
  type IdeaIssue,
  type IdeaNow,
  type IdeaState,
  type IdeaTrouble,
  type NewIdea,
  type PrivateFound,
  type Proposal,
  type Proposed,
  type State,
  type Unsent,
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
  /** Why the last try was not done: the journal keeps no more than that it was not. */
  readonly failures: Map<string, Failure | 'not created'>;
  /** Why GitHub could not say whether it is there, until it says it. */
  readonly unanswered: Map<string, Failure>;
  /** Since when each is being created, by the clock of `performance`. */
  readonly underWay: Map<string, number>;
}
export const createDrafts = (): Drafts => ({
  of: () => undefined,
  failures: new Map(),
  unanswered: new Map(),
  underWay: new Map(),
});

export interface Ideas {
  /** Goes on with what a stop left half way. */
  readonly start: () => void;
  readonly state: () => Pick<State, 'ideas' | 'unreadableIdeas' | 'newIdea'>;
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
  /** Its questions go on in another repository, with what was decided. */
  readonly move: (what: { readonly idea: string; readonly repository: number }) => Promise<void>;
  /** What the person has written and not sent is there when they come back. */
  readonly keep: (what: Unsent & { readonly idea: string }) => Promise<void>;
  readonly keepNew: (what: NewIdea) => Promise<void>;
  /** The repository was taken off: nothing of its ideas goes on. */
  readonly takenOff: (repository: number) => Promise<void>;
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
/** More than GitHub takes when all is well. */
const SLOW_MS = 5_000;
/** With these Claude can go on once its environment is ready. */
const UNTIL_READY: ReadonlySet<string> = new Set(['signed out', 'not ready']);
const NOT_LISTED = { why: 'not listed' } as const;

// Never the bare words of a person: what begins with `/` is a command for Claude Code.
const ANSWER = (answer: string) => `The person answers:\n\n${answer}`;
const ENOUGH =
  'The person says that enough was decided. Ask nothing more, and call `propose_issues` now. For what is still open take the answer that you recommend, and say in the issues that it is an assumption.';
const CHANGE = (words: string) =>
  `The person has read the issues, and asks for this change:\n\n${words}\n\nMake it, then call \`propose_issues\` again with all the issues.`;
const REMIND =
  'The person saw nothing: you ended without a tool. Call `ask` with one question, or `propose_issues`, now.';

function firstWords({ text, decided, proposal, owed }: KeptIdea): string {
  const before = decided.map(({ question, answer }) => `- ${question}\n  ${answer}`);
  const issues = proposal?.issues.map(({ title, body }) => `## ${title}\n\n${body}`) ?? [];
  return [
    `/${SKILL} ${text}`,
    ...(before.length === 0 ? [] : ['Decided already, do not ask it again:', ...before]),
    ...(issues.length === 0 ? [] : ['The issues that you have proposed:', ...issues]),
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
const bare = (idea: KeptIdea) =>
  without(idea, 'question', 'proposal', 'change', 'unsent', 'owed', 'trouble');
/** The issues to change stay until there are others. */
const toChange = ({ proposal, change }: KeptIdea) =>
  proposal && change !== undefined ? { proposal, change } : {};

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
  let { newIdea } = first;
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
    for (const { proposal, yes, trouble, repository } of kept.values()) {
      const issue = proposal?.issues.find(({ id }) => id === draft);
      if (!proposal || !issue || yes === undefined || issue.created) continue;
      const body = bodyOf(issue, proposal.issues);
      const isWanted = trouble ? false : (isListed(repository) ?? 'unreachable');
      return { title: issue.title, body, text: fingerprint(issue), since: yes, isWanted };
    }
    return undefined;
  };

  /** What is not written has not happened, for the person. */
  async function written(what: () => Promise<void>): Promise<void> {
    try {
      await what();
    } catch (error) {
      const { code = 'no code' } = error as NodeJS.ErrnoException;
      console.error(`An idea was not written: ${code}`);
      throw new Refusal('not saved');
    }
  }
  async function save(idea: KeptIdea): Promise<void> {
    await written(() => folder.write(idea));
    kept.set(idea.id, idea);
  }

  /** What follows from Claude, GitHub or the repositories holds also when the disk refuses it. */
  const note = (id: string, change: (now: KeptIdea) => KeptIdea): Promise<void> =>
    inTurn(async () => {
      const now = kept.get(id);
      // Thrown away meanwhile.
      if (!now || now.gone) return;
      const next = change(now);
      if (next !== now) await save(next).catch(() => kept.set(id, next));
    });
  const stoppedBy = (id: string, trouble: IdeaTrouble) =>
    note(id, (now) => (now.trouble ? now : { ...now, trouble }));

  const repositoryOf = (id: number) =>
    repositories.state().repositories.find((one) => one.id === id);
  /** Undefined while the file of the repositories cannot be read: they are not taken off. */
  const isListed = (id: number): boolean | undefined =>
    repositories.state().unreadable === undefined ? repositoryOf(id) !== undefined : undefined;
  function mustBeListed({ repository }: KeptIdea): void {
    const listed = isListed(repository);
    if (listed !== true) throw new Refusal(listed === false ? 'not listed' : 'unreadable');
  }

  function given(idea: KeptIdea, said: Given): KeptIdea {
    const next = { ...bare(idea), begun: true };
    if (said.is === 'asked') {
      const { asked } = said;
      return {
        ...next,
        ...toChange(idea),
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
    if (!repositoryNow) return { trouble: NOT_LISTED };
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
      isMeant: () => {
        const now = kept.get(id);
        if (now?.owed !== idea.owed || now?.gone || now?.trouble) return false;
        return isListed(repository) !== false;
      },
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
      if (said) await note(id, (now) => (now.owed === idea.owed ? given(now, said) : now));
      else if (isListed(idea.repository) === false) await stoppedBy(id, NOT_LISTED);
      else if (trouble) await stoppedBy(id, trouble);
      else if (how === 'no session' && idea.begun)
        await note(id, (now) => ({ ...now, begun: false }));
      else if (how === 'done' && !isReminded) {
        isReminded = true;
        await note(id, (now) => (now.trouble ? now : { ...now, begun: true, owed: REMIND }));
      } else await stoppedBy(id, troubleOf(turned));
    }
  }

  /** Each issue after the one before it, so that it can name its number. */
  async function createThem(id: string, isNewYes: boolean): Promise<void> {
    for (;;) {
      const idea = kept.get(id);
      if (idea?.yes === undefined || !idea.proposal || isStopped()) return;
      // Also when the program was killed before it could be told.
      if (isListed(idea.repository) === false) await stoppedBy(id, NOT_LISTED);
      const { repository } = idea;
      const draft = idea.proposal.issues.find(({ created }) => !created);
      if (!draft) {
        await note(id, (now) => ({
          ...without(now, 'yes', 'trouble', 'unsent'),
          ...{ text: '', decided: [] },
        }));
        await forget(idea);
        return;
      }
      const outcome = await outcomeOf(id, draft, isNewYes);
      if (outcome === undefined) return;
      if (typeof outcome === 'number') {
        const name = repositoryOf(repository)?.name ?? idea.name;
        const url = `https://github.com/${name}/issues/${String(outcome)}`;
        await note(id, (now) => withCreated(now, draft.id, { number: outcome, url }));
      } else {
        // One that was taken off meanwhile was not sent at all.
        const trouble = isListed(repository) === false ? NOT_LISTED : outcome;
        await note(id, (now) => ({ ...without(now, 'yes'), trouble: now.trouble ?? trouble }));
      }
    }
  }

  /** The number of the issue, or why it is not there. Undefined when the program closes. */
  async function outcomeOf(
    id: string,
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
      const { repository = 0, trouble } = kept.get(id) ?? {};
      if (trouble) return trouble;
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
      if (journal.memory().isVoid(decision, CREATE_ISSUE)) return NOT_LISTED;
      // The journal was set aside: the yes is still the person's, and GitHub is asked first.
      if (journal.state() === 'usable' && !journal.memory().hasDecision(decision)) {
        return outcomeOf(id, draft, isNewYes);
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

  async function owe(idea: KeptIdea, owed: string, more: Partial<KeptIdea> = {}): Promise<void> {
    await save({ ...bare(idea), ...toChange(idea), ...more, owed });
    goOn(idea.id, () => interview(idea.id));
  }

  function asked(id: string, question: string) {
    const idea = shown(id);
    if (idea.question?.id !== question) throw new Refusal('moved on');
    mustBeListed(idea);
    return { idea, question: idea.question };
  }

  function proposed(id: string, proposal: string) {
    const idea = shown(id);
    const isOpen = idea.yes === undefined && idea.proposal?.issues.every(({ created }) => !created);
    // Claude is changing it, or has a question on it first.
    const isChanging = isWorking(idea) || idea.question !== undefined;
    if (idea.proposal?.id !== proposal || isChanging) throw new Refusal('moved on');
    mustBeListed(idea);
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

  function waitOf({ issues }: Proposal): CreationWaits | undefined {
    const draft = issues.find(({ created }) => !created)?.id ?? '';
    const since = drafts.underWay.get(draft);
    if (since !== undefined) {
      return performance.now() - since > SLOW_MS ? { for: 'answer' } : undefined;
    }
    const open = journal.memory().open();
    if (!open.some(({ on }) => on.id === draft)) return undefined;
    const failure = drafts.unanswered.get(draft);
    return failure ? { for: 'github', failure } : { for: 'certainty' };
  }

  function nowOf(idea: KeptIdea): IdeaNow {
    const { id, question, proposal, yes, begun } = idea;
    const change = idea.change === undefined ? {} : { change: idea.change };
    if (isWorking(idea)) {
      return { is: 'working', waits: atWork !== id, first: !begun, ...change };
    }
    if (question) return { is: 'question', question };
    if (!proposal) return { is: 'held' };
    if (yes !== undefined) {
      const waits = waitOf(proposal);
      return { is: 'creating', proposal, ...(waits ? { waits } : {}) };
    }
    const isDone = proposal.issues.length > 0 && proposal.issues.every(({ created }) => created);
    if (isDone) return { is: 'created', proposal };
    return { is: 'to read', proposal, found: foundIn(idea), ...change };
  }

  /** Why it does not go on, as long as it holds. */
  function troubleNow({ repository, trouble }: KeptIdea): IdeaTrouble | undefined {
    if (isListed(repository) === false) return NOT_LISTED;
    if (trouble?.why === 'not listed') return undefined;
    const isReady = sessions.environment() === 'ready';
    return isReady && UNTIL_READY.has(trouble?.why ?? '') ? undefined : trouble;
  }

  function stateOf(idea: KeptIdea): IdeaState {
    const { id, repository, text, title, decided, unsent } = idea;
    const now = nowOf(idea);
    const trouble = now.is === 'created' ? undefined : troubleNow(idea);
    const name = repositoryOf(repository)?.name ?? idea.name;
    return {
      ...{ id, repository, name, text, decided, now },
      ...(title === undefined ? {} : { title }),
      ...(trouble ? { trouble } : {}),
      ...(unsent ? { unsent } : {}),
    };
  }

  /** Where an idea can have its questions. */
  function toAskIn(repository: number) {
    const one = repositoryOf(repository);
    if (!one) throw new Refusal('not listed');
    if (isToConfirm(one)) throw new Refusal('to confirm');
    return one;
  }

  return {
    start() {
      void sessions.endSignIn();
      if (kept.size === 0) return;
      void sessions.sweep();
      for (const idea of kept.values()) {
        if (idea.gone) void takeAway(idea);
        else if (idea.yes !== undefined) goOn(idea.id, () => createThem(idea.id, false));
        else if (idea.owed !== undefined) goOn(idea.id, () => interview(idea.id));
      }
    },

    state: () => ({
      ideas: [...kept.values()].filter(({ gone }) => !gone).map(stateOf),
      ...(whole ? {} : { unreadableIdeas: folder.path }),
      ...(newIdea ? { newIdea } : {}),
    }),

    begin: ({ id, repository, text }) =>
      inTurn(async () => {
        // The same press, twice.
        if (kept.has(id)) return;
        const one = toAskIn(repository);
        if (journal.state() !== 'usable') throw new Refusal('no journal');
        if (sessions.environment() !== 'ready') throw new Refusal('not ready');
        await save({
          ...{ id, repository, name: one.name, createdAt: Date.now(), text },
          ...{ decided: [], begun: false, owed: '' },
        });
        goOn(id, () => interview(id));
        if (newIdea?.id !== id) return;
        newIdea = undefined;
        await folder.writeNew(undefined).catch(() => undefined);
      }),

    answer: ({ idea: id, question: questionId, text }) =>
      inTurn(async () => {
        const { idea, question } = asked(id, questionId);
        const decided = [...idea.decided, { question: question.question, answer: text }];
        await owe(idea, ANSWER(text), { decided });
      }),

    enough: ({ idea: id, question }) =>
      inTurn(async () => {
        await owe(asked(id, question).idea, ENOUGH);
      }),

    change: ({ idea: id, proposal, text }) =>
      inTurn(async () => {
        const { idea, proposal: now, isOpen } = proposed(id, proposal);
        // Some are on GitHub already: what is left can only be created, or thrown away.
        if (!isOpen) throw new Refusal('moved on');
        await owe(idea, CHANGE(text), { proposal: now, change: text });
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
        await save({ ...bare(idea), proposal, yes: Date.now() });
        goOn(id, () => createThem(id, true));
      }),

    again: ({ idea: id }) =>
      inTurn(async () => {
        const idea = shown(id);
        if (idea.owed === undefined || !idea.trouble) return;
        mustBeListed(idea);
        await save(without(idea, 'trouble'));
        goOn(id, () => interview(id));
      }),

    move: ({ idea: id, repository }) =>
      inTurn(async () => {
        const idea = shown(id);
        const isThere = idea.proposal?.issues.some(({ created }) => created) === true;
        if (isThere || idea.yes !== undefined || isWorking(idea)) throw new Refusal('moved on');
        const { name } = toAskIn(repository);
        issuesOf.delete(id);
        await save({ ...bare(idea), repository, name, begun: false, owed: '' });
        goOn(id, () => interview(id));
      }),

    keep: ({ idea: id, at, text, chosen }) =>
      inTurn(async () => {
        const idea = kept.get(id);
        // It can come after what it was for.
        if (!idea || ![idea.question?.id, idea.proposal?.id].includes(at)) return;
        if (idea.yes !== undefined || nowOf(idea).is === 'created') return;
        const unsent = { at, text, ...(chosen === undefined ? {} : { chosen }) };
        const isNothing = text === '' && chosen === undefined;
        await save(isNothing ? without(idea, 'unsent') : { ...idea, unsent });
      }),

    keepNew: (what) =>
      inTurn(async () => {
        if (kept.has(what.id)) return;
        const next = what.text === '' ? undefined : what;
        await written(() => folder.writeNew(next));
        newIdea = next;
      }),

    async takenOff(repository) {
      for (const idea of [...kept.values()]) {
        if (idea.repository !== repository || idea.gone) continue;
        void sessions.end({ repository, session: idea.id }).catch(() => {
          console.error('A session was not ended');
        });
        if (idea.owed !== undefined || idea.yes !== undefined) await stoppedBy(idea.id, NOT_LISTED);
      }
    },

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

/** Something is owed to Claude, and nothing stops it. */
const isWorking = ({ owed, trouble }: KeptIdea) => owed !== undefined && !trouble;

function withCreated(
  idea: KeptIdea,
  draft: string,
  created: NonNullable<IdeaIssue['created']>,
): KeptIdea {
  const { proposal } = idea;
  if (!proposal) return idea;
  const issues = proposal.issues.map((one) => (one.id === draft ? { ...one, created } : one));
  return { ...idea, proposal: { ...proposal, issues } };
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
