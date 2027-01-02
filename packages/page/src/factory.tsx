import {
  isSameIssue,
  type IssueRef,
  type RepositoryState,
  type RunState,
  type State,
} from '@monster-oven/core';
import { Stack, Text } from '@viraui/react';
import { useEffect, useRef, useState } from 'react';
import { Floor } from './floor.tsx';
import { Heading, type Remove } from './heading.tsx';
import { glanceOf, lookOfIdea, lookOfRun } from './glance.ts';
import { IdeaList } from './idea-list.tsx';
import type { IssueActs } from './issue-lists.tsx';
import { JournalNotice, type JournalAct } from './journal-notice.tsx';
import { NoRepository } from './no-repository.tsx';
import { useWords } from './languages/speak.tsx';
import { notReading } from './open-words.ts';
import { RunList } from './run-card.tsx';
import { ReleaseNotice } from './release-notice.tsx';
import { newsOf } from './releases.ts';
import { namesOf, shownOf } from './shown-repositories.ts';
import { Sidebar, TopBar } from './sidebar.tsx';
import { solvingOf } from './stop-words.ts';
import { toStartOf, type Issue } from './to-start.ts';
import { TrialNotice } from './trial-notice.tsx';
import { YourTurn } from './your-turn.tsx';

export interface FactoryProps {
  readonly state: State | undefined;
  /** Of an installed app. */
  readonly version?: string | undefined;
  /** Room for the sidebar, and for three stations side by side. */
  readonly wide: boolean;
  /** Undefined is all of them. */
  readonly chosen: number | undefined;
  /**
   * The control that opened the page before this one, which gets the focus back. After a repository
   * was added it is its title: that is what is new.
   */
  readonly back?:
    | number
    | 'add'
    | 'added'
    | 'idea'
    | 'trial'
    | IssueRef
    | { readonly run: IssueRef }
    | { readonly pull: IssueRef }
    | undefined;
  /** When the last trial began whose end the person has seen. */
  readonly trialSeen?: number | undefined;
  /** The issue that the person has just put in "Next". */
  readonly put?: Issue | undefined;
  readonly onChoose: (id: number | undefined) => void;
  readonly onAdd: () => void;
  readonly onProfile: (repository: RepositoryState) => void;
  readonly onChecks: (id: number) => void;
  readonly onTrial: (repository: number) => void;
  readonly onRemove: Remove;
  readonly onNewIdea: () => void;
  readonly onIdea: (idea: string) => void;
  readonly issues: IssueActs;
  readonly onRun: (issue: IssueRef) => void;
  /** From its reading to its release. */
  readonly onPull: (pull: IssueRef) => void;
  /** The versions whose page the person has opened, by `newsKey`. */
  readonly seen: ReadonlySet<string>;
  /** Whether the journal can be used now. */
  readonly onJournal: (act: JournalAct) => Promise<boolean>;
}

function Notices({
  state,
  repositories,
  names,
}: {
  readonly state: State;
  readonly repositories: readonly RepositoryState[];
  readonly names: ReadonlyMap<number, string> | undefined;
}) {
  const words = useWords();
  const said = [
    ...(state.failure ? [notReading(words, state.failure)] : []),
    ...(state.restsUntil === undefined ? [] : [words.resting(state.restsUntil)]),
    ...repositories.flatMap(({ id, failure, rulesNotRead }) => {
      const name = names?.get(id);
      // The rules of one that cannot be read at all are not read either: once is enough.
      const why = failure ? notReading(words, failure) : rulesNotRead && words.page.rulesNotRead;
      return why === undefined ? [] : [(name === undefined ? '' : `${name}: `) + why];
    }),
  ];
  return said.map((line) => (
    <Text key={line} size="s" lineHeight="m" render={<p role="status" />}>
      {line}
    </Text>
  ));
}

/** What is not known is not claimed: then nothing is said to be empty, or not to be there. */
export function Factory(props: FactoryProps) {
  const { state, wide, back, onChoose, onAdd, onProfile, onChecks, onRemove, onJournal } = props;
  const { page, idea, run: say } = useWords();
  const add = useRef<HTMLButtonElement>(null);
  const [gone, setGone] = useState(0);
  // The control that was pressed can go away. After a repository is taken off its menu is gone, and with the last one the button that adds is
  // another: the focus waits for the page to be drawn again.
  useEffect(() => {
    if (gone > 0) add.current?.focus();
  }, [gone]);
  // A card that gets its button later would take the focus from where the person is by then.
  const [came, setCame] = useState<'now' | 'to a card' | 'to none'>('now');
  useEffect(() => {
    setCame(document.activeElement === document.body ? 'to none' : 'to a card');
  }, []);
  const known = state !== undefined && state.unreadable === undefined;
  const all = known ? state.repositories : [];
  const names = namesOf(all);
  const shown = shownOf(all, props.chosen);
  const [one] = shown.repositories;
  const onCards = shown.all ? names : undefined;
  // One whose repository was taken off is shown anyway: it can still be thrown away.
  const partsOf = (repositories: readonly RepositoryState[]) => {
    const ids = new Set(repositories.map(({ id }) => id));
    const isHere = ({ repository }: { readonly repository: number }) =>
      ids.has(repository) || !names.has(repository);
    return {
      repositories,
      ideas: (state?.ideas ?? []).filter(isHere),
      runs: (state?.runs ?? []).filter(isHere),
    };
  };
  const parts = partsOf(shown.repositories);
  const { ideas, runs } = parts;
  const backTo = typeof back === 'object' ? back : undefined;
  const ofPull = backTo && 'pull' in backTo ? backTo.pull : undefined;
  const ofIssue = backTo && !('pull' in backTo) ? backTo : undefined;
  const comesFrom = ofIssue && 'run' in ofIssue ? ofIssue.run : undefined;
  // It can be gone by now, or be among those in the panel.
  const ofGone = (ofPull ?? comesFrom) !== undefined && came === 'to none';
  const glance = state && glanceOf({ state, ...parts });
  const toStart = state && toStartOf(shown.repositories, state);
  /** As many as the box says when that one is chosen. */
  const yoursIn = (id: number | undefined) => {
    const its = id === undefined ? all : all.filter((other) => other.id === id);
    return state ? glanceOf({ state, ...partsOf(its) }).turns.length : 0;
  };
  // The others wait for the person, or go on: they are at the top.
  const otherIdeas = ideas.filter((idea) => {
    const { how, turn } = lookOfIdea(idea);
    return !turn && how !== 'going';
  });
  const atTop = runs.some((run) => {
    const { how, turn } = lookOfRun(run);
    return comesFrom && isSameIssue(run, comesFrom) && (turn !== undefined || how === 'going');
  });
  const running = {
    runs,
    isKnown: state?.unreadableRun === undefined,
    repositoryOf: (run: RunState) => names.get(run.repository) ?? run.name,
    // What waits or goes on has its button at the top: the focus goes there, where the page begins.
    focused: atTop ? undefined : comesFrom,
    onOpen: props.onRun,
  };
  const { trial } = state ?? {};
  // One that runs is told with all that goes on.
  const tried = trial?.is === 'over' && trial.at !== props.trialSeen ? trial : undefined;
  const addProps = { add, addFocused: back === 'add', onAdd };
  const yourTurn = glance && (
    <YourTurn
      glance={glance}
      names={onCards}
      isListed={(id) => names.has(id)}
      isClaudeAtWork={[...state.runs.map(lookOfRun), ...state.ideas.map(lookOfIdea)].some(
        ({ how }) => how === 'going',
      )}
      nameOfTrial={(trial && names.get(trial.repository)) ?? '?'}
      wide={wide}
      canStart={(toStart?.many ?? 0) > 0}
      focused={{
        ...(came === 'now' && { run: comesFrom, pull: ofPull }),
        trial: back === 'trial',
      }}
      onRun={props.onRun}
      onPull={props.onPull}
      onIdea={props.onIdea}
      onRules={onProfile}
      onTrial={() => {
        if (trial) props.onTrial(trial.repository);
      }}
    />
  );
  const { runs: atWork = [], ideas: ofIdeas = [] } = glance?.meanwhile ?? {};
  const isBusy = (glance?.turns.length ?? 0) + atWork.length + ofIdeas.length > 0;

  const Bar = wide ? Sidebar : TopBar;
  return (
    <div className="shell">
      <Bar
        repositories={all}
        names={names}
        yoursIn={yoursIn}
        chosen={shown.all ? undefined : one?.id}
        onChoose={onChoose}
        version={props.version}
        {...addProps}
      />
      <Stack rowGap="l" hPadding="l" vPadding="l" render={<main />}>
        {state && state.journal !== 'usable' && (
          <JournalNotice
            state={state.journal}
            onAct={(act) => {
              void onJournal(act).then((usable) => {
                if (usable) setGone((times) => times + 1);
              });
            }}
          />
        )}
        {!state && <Text render={<p />}>{page.noState}</Text>}
        {state?.unreadable !== undefined && (
          <Stack rowGap="s">
            <Text render={<p />}>{page.noProfiles}</Text>
            <Text size="s" tone="muted" render={<p />}>
              {page.fileIs(state.unreadable)}
            </Text>
          </Stack>
        )}
        {state?.unreadableIdeas !== undefined && (
          <Stack rowGap="s">
            <Text render={<p />}>{idea.unreadable}</Text>
            <Text size="s" tone="muted" render={<p />}>
              {idea.folderIs(state.unreadableIdeas)}
            </Text>
          </Stack>
        )}
        {state?.unreadableRun !== undefined && (
          <Stack rowGap="s">
            <Text render={<p />}>{say.unreadable}</Text>
            <Text size="s" tone="muted" render={<p />}>
              {page.fileIs(state.unreadableRun)}
            </Text>
          </Stack>
        )}
        {known && !one && <NoRepository wide={wide} {...addProps} />}
        {/* What is left of a repository that was taken off. */}
        {!one && isBusy && yourTurn}
        {!one && runs.length > 0 && <RunList {...running} />}
        {!one && <IdeaList ideas={otherIdeas} names={onCards} onOpen={props.onIdea} />}
        {known && one && glance && toStart && (
          <>
            <Heading
              repositories={shown.repositories}
              all={shown.all}
              names={names}
              hasTurns={glance.turns.length > 0}
              next={state.next}
              ideas={state.ideas}
              // The notice that the person came from can be gone.
              focused={back === one.id || (back === 'trial' && !tried && !glance.meanwhile.trial)}
              ideaFocused={back === 'idea'}
              titleFocused={back === 'added' || ofGone}
              onIdea={props.onNewIdea}
              onProfile={onProfile}
              onChecks={onChecks}
              onRemove={async (id) => {
                const problem = await onRemove(id);
                if (!problem) setGone((times) => times + 1);
                return problem;
              }}
            />
            {yourTurn}
            <Notices state={state} repositories={shown.repositories} names={onCards} />
            {tried && (
              <TrialNotice
                trial={tried}
                name={names.get(tried.repository) ?? '?'}
                focused={back === 'trial'}
                onOpen={() => {
                  props.onTrial(tried.repository);
                }}
              />
            )}
            {shown.repositories.map((repository) => {
              const pull = newsOf(repository, Date.now(), props.seen);
              if (!pull) return null;
              return (
                <ReleaseNotice
                  key={repository.id}
                  {...{ repository, pull }}
                  name={names.get(repository.id) ?? '?'}
                  onOpen={() => {
                    props.onPull({ repository: repository.id, number: pull.number });
                  }}
                />
              );
            })}
            <IdeaList ideas={otherIdeas} names={onCards} onOpen={props.onIdea} />
            <Floor
              repositories={shown.repositories}
              names={onCards}
              wide={wide}
              stations={glance.stations}
              running={running}
              merging={{
                ...{ merges: state.merges, focused: came === 'now' ? ofPull : undefined },
                onOpen: props.onPull,
                solvingOf: (pull) => solvingOf(state, pull),
              }}
              waiting={{
                ...props.issues,
                ...{ order: state, toStart },
                focused: ofIssue && !('run' in ofIssue) ? ofIssue : undefined,
                put: props.put,
              }}
            />
          </>
        )}
      </Stack>
    </div>
  );
}
