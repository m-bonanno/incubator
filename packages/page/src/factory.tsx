import { isToConfirm, type RepositoryState, type State } from '@monster-oven/core';
import { Stack, Text } from '@viraui/react';
import { useEffect, useRef, useState } from 'react';
import { RulesHeld } from './changed-rules.tsx';
import { Floor } from './floor.tsx';
import { Heading } from './heading.tsx';
import { JournalNotice, type JournalAct } from './journal-notice.tsx';
import { NoRepository } from './no-repository.tsx';
import { useWords } from './languages/speak.tsx';
import { notReading } from './open-words.ts';
import { namesOf, shownOf } from './shown-repositories.ts';
import { Sidebar, TopBar } from './sidebar.tsx';
import type { Remove } from './take-off.tsx';

export interface FactoryProps {
  readonly state: State | undefined;
  /** Room for the sidebar, and for three stations side by side. */
  readonly wide: boolean;
  /** Undefined is all of them. */
  readonly chosen: number | undefined;
  /** The control that opened the page before this one, which gets the focus back. */
  readonly back?: number | 'add' | undefined;
  readonly onChoose: (id: number | undefined) => void;
  readonly onAdd: () => void;
  readonly onProfile: (repository: RepositoryState) => void;
  readonly onRemove: Remove;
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
  const { state, wide, back, onChoose, onAdd, onProfile, onRemove, onJournal } = props;
  const { page } = useWords();
  const add = useRef<HTMLButtonElement>(null);
  const [gone, setGone] = useState(0);
  // The control that was pressed can go away. After a repository is taken off its menu is gone, and with the last one the button that adds is
  // another: the focus waits for the page to be drawn again.
  useEffect(() => {
    if (gone > 0) add.current?.focus();
  }, [gone]);
  const known = state !== undefined && state.unreadable === undefined;
  const all = known ? state.repositories : [];
  const names = namesOf(all);
  const shown = shownOf(all, props.chosen);
  const [one] = shown.repositories;
  const onCards = shown.all ? names : undefined;
  const addProps = { add, addFocused: back === 'add', onAdd };

  const Bar = wide ? Sidebar : TopBar;
  return (
    <div className="shell">
      <Bar
        repositories={all}
        names={names}
        chosen={shown.all ? undefined : one?.id}
        onChoose={onChoose}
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
        {known && !one && <NoRepository wide={wide} {...addProps} />}
        {known && one && (
          <>
            <Heading
              repositories={shown.repositories}
              all={shown.all}
              names={names}
              focused={back === one.id}
              onProfile={onProfile}
              onRemove={async (id) => {
                const problem = await onRemove(id);
                if (!problem) setGone((times) => times + 1);
                return problem;
              }}
            />
            {shown.repositories.filter(isToConfirm).map((repository) => (
              <RulesHeld
                key={repository.id}
                name={onCards?.get(repository.id)}
                repository={repository}
                onProfile={onProfile}
              />
            ))}
            <Notices state={state} repositories={shown.repositories} names={onCards} />
            <Floor repositories={shown.repositories} names={onCards} wide={wide} />
          </>
        )}
      </Stack>
    </div>
  );
}
