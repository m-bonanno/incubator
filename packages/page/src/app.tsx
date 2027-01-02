import {
  hasPlace,
  type ChangedFile,
  isSameIssue,
  isToConfirm,
  whyNotStart,
  type IssueRef,
  type NextIssue,
  type NewIdea as IdeaDraft,
  type RepositoryState,
  type RunState,
  type State,
} from '@monster-oven/core';
import { useBreakpoints } from '@viraui/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AddRepository, ProfilePage, type One } from './add-repository.tsx';
import {
  beginIdea,
  beginRun,
  changesOf,
  confirmChecks,
  issueToTriage,
  lookAtChecks,
  lookAtPull,
  keepNewIdea,
  keepHint,
  keepUnsent,
  keepWritten,
  markIssue,
  mergePull,
  moveIssue,
  readIssue,
  remove,
  retryJournal,
  setJournalAside,
  solvePull,
  stopChecks,
  toEnvironment,
  toIdea,
  toRun,
  tryChecks,
  type Answer,
  type EnvironmentAct,
} from './ask.ts';
import { Factory, type FactoryProps } from './factory.tsx';
import { IdeaPage } from './idea-page.tsx';
import type { Issue } from './to-start.ts';
import { IssueReader, type Choice } from './issue-page.tsx';
import { createKeeper, hintPlace } from './keeper.ts';
import { draftFor, NewIdea } from './new-idea.tsx';
import { PullReader } from './pull-page.tsx';
import { readState } from './read-state.ts';
import { waitingIn } from './next-order.ts';
import { newsKey } from './releases.ts';
import { pullsThatClose } from './open-words.ts';
import { RunReader } from './run-page.tsx';
import { sentOf } from './sent-run.ts';
import { namesOf } from './shown-repositories.ts';
import { StartPage } from './start-page.tsx';
import { solvingOf } from './stop-words.ts';
import { TrialReader } from './trial-page.tsx';
import type { Problem } from './words.ts';

const EVERY_MS = 2_000;

type Back = NonNullable<FactoryProps['back']>;

type Shown =
  | { readonly page: 'stations'; readonly back?: Back; readonly put?: Issue }
  | { readonly page: 'adding' }
  | { readonly page: 'profile'; readonly one: One; readonly from?: Shown }
  | { readonly page: 'checks'; readonly id: number; readonly from: Shown }
  /** `asks` for the repository, when it is not known where the person is. */
  | { readonly page: 'new idea'; readonly asks: boolean }
  | { readonly page: 'issue'; readonly issue: Issue }
  /** With `choice` the person has just read it, and it is marked when they say yes. */
  | {
      readonly page: 'start';
      readonly issue: NextIssue;
      readonly choice?: Choice;
      readonly from?: Shown;
    }
  /** There is one work at the most for an issue. */
  | { readonly page: 'run'; readonly issue: IssueRef }
  | { readonly page: 'pull'; readonly pull: IssueRef }
  | { readonly page: 'idea'; readonly id: string };

const oneOf = (one: RepositoryState): One => ({
  ...{ id: one.id, name: one.name, toConfirm: isToConfirm(one) },
});
const emptyDraft = (): IdeaDraft => ({ id: crypto.randomUUID(), text: '' });

export function App({
  first,
  version,
}: {
  readonly first: State | undefined;
  readonly version: string | undefined;
}) {
  const [state, setState] = useState(first);
  const [shown, setShown] = useState<Shown>({ page: 'stations' });
  const [chosen, setChosen] = useState<number>();
  const [trialSeen, setTrialSeen] = useState<number>();
  const [releasesSeen, setReleasesSeen] = useState<ReadonlySet<string>>(new Set());
  // Here, so that it is still there when the person leaves its page and comes back. Undefined
  // until its page is opened: it can be one that was written before the app was closed.
  const [draft, setDraft] = useState<IdeaDraft>();
  const [keeper] = useState(createKeeper);
  const wide = useBreakpoints('wide');
  const asked = useRef(0);
  const taken = useRef(0);
  const ofIssue = shown.page === 'run' || shown.page === 'start' ? shown.issue : undefined;
  const ofState = ofIssue && state?.runs.find((one) => isSameIssue(one, ofIssue));
  // As its page showed it last: what went out leaves the state while the person reads that.
  const [last, setLast] = useState<RunState>();
  if (ofState && ofState !== last) setLast(ofState);
  const before = last && ofIssue && isSameIssue(last, ofIssue) ? last : undefined;
  const isLeft = shown.page === 'run' && !ofState;
  const sent = isLeft && before && state ? sentOf(before, state.repositories) : undefined;
  const run = ofState ?? sent;
  // Its lines go away with it: they are read while they are still there.
  const lines = useRef<{ readonly id: string; readonly answer: Answer<readonly ChangedFile[]> }>(
    undefined,
  );
  const goingOut = run && ['sending', 'opened'].includes(run.now.is) ? run.id : undefined;
  useEffect(() => {
    if (goingOut === undefined) return;
    void changesOf(goingOut).then((answer) => {
      if (!('problem' in answer)) lines.current = { id: goingOut, answer };
    });
  }, [goingOut]);

  const refresh = useCallback(async () => {
    asked.current += 1;
    const turn = asked.current;
    const next = await readState();
    // One that was asked for before an act does not hide what the act did. But not only the last is
    // taken: when each takes longer than the time to the next, none would ever be.
    if (turn > taken.current) {
      taken.current = turn;
      setState((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    }
    return next;
  }, []);

  useEffect(() => {
    const timer = setInterval(() => void refresh(), EVERY_MS);
    return () => {
      clearInterval(timer);
    };
  }, [refresh]);

  async function leave(back: number | 'added') {
    await refresh();
    setShown({ page: 'stations', back });
  }

  /** The state says what it did. */
  async function done(act: Promise<Answer<undefined>>): Promise<Problem | undefined> {
    const answer = await act;
    await refresh();
    return 'problem' in answer ? answer.problem : undefined;
  }

  const onEnvironment = (act: EnvironmentAct) => {
    void toEnvironment(act).then(refresh);
  };
  /** With words of the page after what the person has begun to write. */
  const toNewIdea = (repository?: number, text?: string) => {
    const before = draft ?? state?.newIdea ?? emptyDraft();
    const written =
      text === undefined || before.text.includes(text)
        ? before
        : { ...before, text: [before.text, text].filter((one) => one !== '').join('\n\n') };
    const repositories = state?.repositories ?? [];
    const only = repositories.length === 1 ? repositories[0]?.id : undefined;
    const here = repository ?? chosen ?? only;
    const next = draftFor(written, repositories, here);
    const its = text === undefined || before.text !== '' ? next : { ...next, repository };
    setDraft(its);
    // What was begun for another repository is not turned over to this one in silence.
    setShown({ page: 'new idea', asks: here === undefined || its.repository !== here });
  };
  const toStations = (back: 'idea' | { readonly run: IssueRef } | { readonly pull: IssueRef }) => {
    setShown({ page: 'stations', back });
  };

  if (shown.page === 'new idea' && state && draft) {
    const { repositories, environment } = state;
    return (
      <NewIdea
        repositories={repositories}
        names={namesOf(repositories)}
        environment={environment}
        draft={draft}
        asks={shown.asks}
        onDraft={(next) => {
          setDraft(next);
          keeper.keep(next.id, next, keepNewIdea);
        }}
        onEnvironment={onEnvironment}
        onBegin={async () => {
          const { id, repository, text } = draft;
          if (repository === undefined) return undefined;
          const answer = await beginIdea({ id, repository, text });
          await refresh();
          if ('problem' in answer) return answer.problem;
          setDraft(undefined);
          setShown({ page: 'idea', id });
          return undefined;
        }}
        onBack={() => {
          toStations('idea');
        }}
      />
    );
  }
  const idea = shown.page === 'idea' && state?.ideas.find(({ id }) => id === shown.id);
  if (idea && state) {
    return (
      <IdeaPage
        idea={idea}
        repositories={state.repositories}
        names={namesOf(state.repositories)}
        environment={state.environment}
        unsent={keeper.unsentOf(idea)}
        onEnvironment={onEnvironment}
        onUnsent={(unsent) => {
          keeper.keep(unsent.at, unsent, (last) => keepUnsent(idea.id, last));
        }}
        onAdd={() => {
          setShown({ page: 'adding' });
        }}
        onAct={(act) => done(toIdea(idea.id, act))}
        onBack={() => {
          toStations('idea');
        }}
      />
    );
  }

  if (shown.page === 'issue' && state) {
    const { issue } = shown;
    const leaveIssue = () => {
      setShown({ page: 'stations', back: issue });
    };
    return (
      <IssueReader
        issue={issue}
        next={waitingIn(state.next, state.runs)}
        changed={state.changedIssues}
        names={namesOf(state.repositories)}
        atWork={state.runs.find(({ now }) => hasPlace(now))?.title}
        onStart={(one, choice) => {
          setShown({ page: 'start', issue: one, choice, from: shown });
        }}
        onLook={async () => {
          const answer = await readIssue(issue);
          // A text that changed has sent it back to triage.
          await refresh();
          return answer;
        }}
        onChoose={async (what) => {
          const answer = await markIssue(what);
          await refresh();
          if ('problem' in answer) return answer.problem;
          const isNew = !state.next.some((one) => isSameIssue(one, issue));
          setShown({ page: 'stations', back: issue, ...(isNew && { put: issue }) });
          return undefined;
        }}
        onBack={leaveIssue}
      />
    );
  }

  const pulled = shown.page === 'pull' ? shown.pull : undefined;
  const ofPull = pulled && state?.repositories.find(({ id }) => id === pulled.repository);
  if (pulled && ofPull && state) {
    const names = namesOf(state.repositories);
    return (
      <PullReader
        key={`${String(pulled.repository)} ${String(pulled.number)}`}
        repository={ofPull}
        name={names.get(ofPull.id) ?? ofPull.name}
        names={names}
        number={pulled.number}
        merges={state.merges}
        solving={solvingOf(state, pulled)}
        environment={state.environment}
        onEnvironment={onEnvironment}
        onSolve={async (account) => {
          const problem = await done(solvePull(pulled, account));
          if (!problem) setShown({ page: 'run', issue: pulled });
          return problem;
        }}
        onLook={() => lookAtPull(pulled)}
        onMerge={({ pull: { commit }, round, account }) =>
          done(mergePull(pulled, { commit, round, account }))
        }
        onRules={() => {
          const { id, name } = ofPull;
          setShown({ page: 'profile', one: { id, name, toConfirm: isToConfirm(ofPull) } });
        }}
        onIdea={(text) => {
          toNewIdea(ofPull.id, text);
        }}
        onBack={() => {
          const merged = ofPull.merged?.find(({ number }) => number === pulled.number);
          if (merged) setReleasesSeen((seen) => new Set([...seen, newsKey(ofPull, merged)]));
          toStations({ pull: pulled });
        }}
      />
    );
  }

  // The one that was just started too, whatever the page learns first.
  if (state && run && (shown.page === 'run' || run.now.is !== 'stopped')) {
    return (
      <RunReader
        key={run.id}
        run={run}
        name={namesOf(state.repositories).get(run.repository) ?? run.name}
        environment={state.environment}
        onEnvironment={onEnvironment}
        onChanges={async () => {
          const answer = await changesOf(run.id);
          const kept = lines.current;
          return 'problem' in answer && kept?.id === run.id ? kept.answer : answer;
        }}
        onSince={() => changesOf(run.id, true)}
        written={keeper.writtenOf(run)}
        onWritten={(text) => {
          keeper.keep(run.id, { at: run.asked?.length ?? 0, text }, (last) =>
            keepWritten(run.id, last),
          );
        }}
        hint={keeper.hintOf(run)}
        onHint={(text) => {
          keeper.keep(hintPlace(run.id), text, (last) => keepHint(run.id, last));
        }}
        isBusy={state.runs.some(
          ({ id, now: { is } }) => id !== run.id && (is === 'at work' || is === 'waiting'),
        )}
        onIdea={(text) => {
          toNewIdea(run.repository, text);
        }}
        onAct={(act) => {
          const isHeard = toRun(run.id, act).then((answer) => {
            // The engine has put it where it goes, and other words can be in its place.
            const isOver = act.act === 'ask' || act.act === 'back';
            if (isOver && !('problem' in answer)) keeper.forget(run.id);
            if (!('problem' in answer)) keeper.forget(hintPlace(run.id));
            return answer;
          });
          return done(isHeard);
        }}
        onBack={() => {
          const { now, repository } = run;
          const isListed = now.is === 'opened' && sent !== undefined;
          toStations(isListed ? { pull: { repository, number: now.number } } : { run });
        }}
      />
    );
  }

  if (shown.page === 'start' && state) {
    const { choice, from } = shown;
    const issue = state.next.find((one) => isSameIssue(one, shown.issue));
    const { repository: id, size } = choice ? shown.issue : (issue ?? shown.issue);
    const repository = state.repositories.find((one) => one.id === id);
    return (
      <StartPage
        issue={issue ?? shown.issue}
        name={namesOf(state.repositories).get(id) ?? '?'}
        isNext={issue !== undefined}
        isRead={choice !== undefined}
        whyNot={whyNotStart({ ...state, size, repository })}
        closedBy={pullsThatClose(state.repositories, shown.issue)}
        there={run}
        environment={state.environment}
        onBegin={async (way) => {
          if (choice) {
            const refused = await done(markIssue(choice));
            if (refused) return refused;
            // It is in "Next" from here on, also if it does not start.
            setShown({ page: 'start', issue: shown.issue, ...(from && { from }) });
          }
          const problem = await done(beginRun(shown.issue, way));
          if (!problem) setShown({ page: 'run', issue: shown.issue });
          return problem;
        }}
        onRead={() => {
          setShown({ page: 'issue', issue: shown.issue });
        }}
        onChecks={() => {
          setShown({ page: 'checks', id, from: shown });
        }}
        onProfile={() => {
          if (repository) setShown({ page: 'profile', one: oneOf(repository), from: shown });
        }}
        onEnvironment={onEnvironment}
        onBack={() => {
          setShown(from ?? { page: 'stations', back: shown.issue });
        }}
      />
    );
  }

  const tried = shown.page === 'checks' && state?.repositories.find(({ id }) => id === shown.id);
  if (tried && state) {
    const { id } = tried;
    return (
      <TrialReader
        repository={tried}
        name={namesOf(state.repositories).get(id) ?? tried.name}
        trial={state.trial}
        cut={state.cutTrial}
        environment={state.environment}
        ofIssue={shown.from.page === 'start'}
        onLook={() => lookAtChecks(id)}
        onConfirm={(names) => done(confirmChecks(id, names))}
        onTry={() => done(tryChecks(id))}
        onStop={() => done(stopChecks())}
        onEnvironment={onEnvironment}
        onBack={() => {
          const { trial } = state;
          if (trial?.repository === id && trial.is === 'over') setTrialSeen(trial.at);
          setShown(shown.from);
        }}
      />
    );
  }

  if (shown.page === 'adding') {
    return (
      <AddRepository
        onLeave={() => {
          setShown({ page: 'stations', back: 'add' });
        }}
        onAdded={(id) => {
          setChosen(id);
          void leave('added');
        }}
      />
    );
  }
  if (shown.page === 'profile') {
    const { one, from } = shown;
    const toFrom = () => {
      setShown(from ?? { page: 'stations', back: one.id });
    };
    const own = state?.repositories.find(({ id }) => id === one.id)?.ownChecks;
    return (
      <ProfilePage
        one={one}
        added
        own={{
          names: own ?? [],
          onOpen() {
            setShown({ page: 'checks', id: one.id, from: shown });
          },
        }}
        onBack={toFrom}
        onConfirmed={() => {
          void (from ? refresh().then(toFrom) : leave(one.id));
        }}
      />
    );
  }
  // Where the page of a work or of an idea goes when it is not there any more.
  const ofGone =
    shown.page === 'run' ? (before?.ofPull ? { pull: shown.issue } : shown.issue) : 'idea';
  return (
    <Factory
      state={state}
      version={version}
      wide={wide}
      chosen={chosen}
      onChoose={(id) => {
        setChosen(id);
        // Or the focus would go back to its menu each time it is chosen.
        setShown({ page: 'stations' });
      }}
      back={shown.page === 'stations' ? shown.back : ofGone}
      put={shown.page === 'stations' ? shown.put : undefined}
      onNewIdea={() => {
        toNewIdea();
      }}
      onIdea={(id) => {
        setShown({ page: 'idea', id });
      }}
      onAdd={() => {
        setShown({ page: 'adding' });
      }}
      issues={{
        onRead(issue) {
          setShown({ page: 'issue', issue });
        },
        onStart(issue) {
          setShown({ page: 'start', issue });
        },
        onMove: (issue, after) => done(moveIssue(issue, after)),
        onTriage: (issue) => done(issueToTriage(issue)),
      }}
      onRun={(issue) => {
        setShown({ page: 'run', issue });
      }}
      seen={releasesSeen}
      onPull={(pull) => {
        setShown({ page: 'pull', pull });
      }}
      onProfile={(repository) => {
        setShown({ page: 'profile', one: oneOf(repository) });
      }}
      onChecks={(id) => {
        setShown({ page: 'checks', id, from: { page: 'stations', back: id } });
      }}
      trialSeen={trialSeen}
      onTrial={(id) => {
        setShown({ page: 'checks', id, from: { page: 'stations', back: 'trial' } });
      }}
      onRemove={(id) => done(remove(id))}
      onJournal={async (act) => {
        await (act === 'set aside' ? setJournalAside() : retryJournal());
        // Not the answer: it can have been well before the press.
        return (await refresh())?.journal === 'usable';
      }}
    />
  );
}
