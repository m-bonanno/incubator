import {
  isSameIssue,
  isToConfirm,
  whyNotStart,
  type IssueRef,
  type NextIssue,
  type NewIdea as IdeaDraft,
  type RepositoryState,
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
  keepNewIdea,
  keepUnsent,
  markIssue,
  moveIssue,
  readIssue,
  remove,
  retryJournal,
  setJournalAside,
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
import type { Issue } from './issue-lists.tsx';
import { IssueReader } from './issue-page.tsx';
import { createKeeper } from './keeper.ts';
import { draftFor, NewIdea } from './new-idea.tsx';
import { readState } from './read-state.ts';
import { pullsThatClose } from './open-words.ts';
import { RunReader } from './run-page.tsx';
import { namesOf } from './shown-repositories.ts';
import { StartPage } from './start-page.tsx';
import { TrialReader } from './trial-page.tsx';
import type { Problem } from './words.ts';

const EVERY_MS = 2_000;

type Back = NonNullable<FactoryProps['back']>;

type Shown =
  | { readonly page: 'stations'; readonly back?: Back }
  | { readonly page: 'adding' }
  | { readonly page: 'profile'; readonly one: One; readonly from?: Shown }
  | { readonly page: 'checks'; readonly id: number; readonly from: Shown }
  | { readonly page: 'new idea' }
  | { readonly page: 'issue'; readonly issue: Issue }
  | { readonly page: 'start'; readonly issue: NextIssue }
  /** There is one work at the most for an issue. */
  | { readonly page: 'run'; readonly issue: IssueRef }
  | { readonly page: 'idea'; readonly id: string };

const oneOf = (one: RepositoryState): One => ({
  ...{ id: one.id, name: one.name, toConfirm: isToConfirm(one) },
});
const emptyDraft = (): IdeaDraft => ({ id: crypto.randomUUID(), text: '' });

export function App({ first }: { readonly first: State | undefined }) {
  const [state, setState] = useState(first);
  const [shown, setShown] = useState<Shown>({ page: 'stations' });
  const [chosen, setChosen] = useState<number>();
  const [trialSeen, setTrialSeen] = useState<number>();
  // Here, so that it is still there when the person leaves its page and comes back. Undefined
  // until its page is opened: it can be one that was written before the app was closed.
  const [draft, setDraft] = useState<IdeaDraft>();
  const [keeper] = useState(createKeeper);
  const wide = useBreakpoints('wide');
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    latest.current += 1;
    const turn = latest.current;
    const next = await readState();
    // One that was asked for before an act does not hide what the act did.
    if (turn === latest.current)
      setState((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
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
  const toStations = (back: 'idea' | { readonly run: IssueRef }) => {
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
        next={state.next}
        changed={state.changedIssues}
        closedBy={pullsThatClose(state.repositories, issue)}
        names={namesOf(state.repositories)}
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
          leaveIssue();
          return undefined;
        }}
        onBack={leaveIssue}
      />
    );
  }

  const ofIssue = shown.page === 'run' || shown.page === 'start' ? shown.issue : undefined;
  const run = ofIssue && state?.runs.find((one) => isSameIssue(one, ofIssue));
  // The one that was just started too, whatever the page learns first.
  if (state && run && (shown.page === 'run' || run.now.is !== 'stopped')) {
    return (
      <RunReader
        key={run.id}
        run={run}
        name={namesOf(state.repositories).get(run.repository) ?? run.name}
        environment={state.environment}
        onEnvironment={onEnvironment}
        onChanges={() => changesOf(run.id)}
        onAct={(act) => done(toRun(run.id, act))}
        onBack={() => {
          toStations({ run });
        }}
      />
    );
  }

  if (shown.page === 'start' && state) {
    const issue = state.next.find((one) => isSameIssue(one, shown.issue));
    const { repository: id, size } = issue ?? shown.issue;
    const repository = state.repositories.find((one) => one.id === id);
    return (
      <StartPage
        issue={issue ?? shown.issue}
        name={namesOf(state.repositories).get(id) ?? '?'}
        checks={repository?.ownChecks ?? []}
        isNext={issue !== undefined}
        whyNot={whyNotStart({ ...state, size, repository })}
        closedBy={pullsThatClose(state.repositories, shown.issue)}
        there={run}
        environment={state.environment}
        onBegin={async (from) => {
          const problem = await done(beginRun(shown.issue, from));
          if (!problem) setShown({ page: 'run', issue: shown.issue });
          return problem;
        }}
        onChecks={() => {
          setShown({ page: 'checks', id, from: shown });
        }}
        onProfile={() => {
          if (repository) setShown({ page: 'profile', one: oneOf(repository), from: shown });
        }}
        onEnvironment={onEnvironment}
        onBack={() => {
          setShown({ page: 'stations', back: shown.issue });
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
  return (
    <Factory
      state={state}
      wide={wide}
      chosen={chosen}
      onChoose={(id) => {
        setChosen(id);
        // Or the focus would go back to its menu each time it is chosen.
        setShown({ page: 'stations' });
      }}
      // Also where the page of an idea goes when the idea is not there any more.
      back={shown.page === 'stations' ? shown.back : 'idea'}
      onNewIdea={() => {
        const written = draft ?? state?.newIdea ?? emptyDraft();
        setDraft(draftFor(written, state?.repositories ?? [], chosen));
        setShown({ page: 'new idea' });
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
