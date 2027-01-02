import { isSameIssue, type IssueRef, type RunState } from '@monster-oven/core';
import { Button, Stack, Text, Title } from '@viraui/react';
import { useEffect, useRef } from 'react';
import { CardList } from './card-list.tsx';
import { Card } from './cards.tsx';
import { lookOfRun } from './glance.ts';
import { useWords } from './languages/speak.tsx';
import { runLine, runName, runState } from './run-words.ts';
import { Chips, HowChip, YoursChip } from './signs.tsx';

export interface Running {
  readonly runs: readonly RunState[];
  /** Their file can be read: only then none is none. */
  readonly isKnown: boolean;
  /** Of its repository. */
  readonly repositoryOf: (run: RunState) => string;
  /** The person comes back from its page. */
  readonly focused?: IssueRef | undefined;
  readonly onOpen: (run: RunState) => void;
}

function RunCard({
  run,
  whole,
  name,
  focused,
  onOpen,
}: {
  readonly run: RunState;
  readonly whole: boolean;
  readonly name: string;
  readonly focused: boolean;
  readonly onOpen: () => void;
}) {
  const words = useWords();
  const { run: say } = words;
  const open = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focused) open.current?.focus();
  }, [focused]);
  const { how, turn } = lookOfRun(run);
  return (
    <Card
      of={run}
      whole={whole}
      line={runName(name, run)}
      above={
        // Nothing that moves, as in the trials: it took a third of a processor.
        <Chips>
          {turn && <YoursChip>{words.glance.yours}</YoursChip>}
          <HowChip how={how}>{runState(words, run)}</HowChip>
        </Chips>
      }
      below={runLine(words, run)}
      act={
        // What waits for the person is opened from where all of it is.
        !turn && (
          <Stack direction="row">
            <Button
              ref={open}
              size="s"
              variant="secondary"
              aria-label={say.openOf(run.title)}
              onClick={onOpen}
            >
              {say.open}
            </Button>
          </Stack>
        )
      }
    />
  );
}

function Cards({
  title,
  runs,
  repositoryOf,
  focused,
  onOpen,
}: Omit<Running, 'isKnown'> & { readonly title: string }) {
  return (
    <CardList
      title={title}
      groups={[{ id: 0, name: undefined, open: { total: runs.length, list: runs } }]}
      card={({ of, whole }) => (
        <RunCard
          run={of}
          whole={whole}
          name={repositoryOf(of)}
          focused={focused !== undefined && isSameIssue(focused, of)}
          onOpen={() => {
            onOpen(of);
          }}
        />
      )}
    />
  );
}

/**
 * The issues that Claude does, and what is really happening. Under them those that were stopped.
 * Those whose pull request is there are among the checks.
 */
export function RunList({ runs, isKnown, ...shown }: Running) {
  const { run: say, station, empty } = useWords();
  const inWork = runs.filter(({ now }) => now.is !== 'stopped' && now.is !== 'opened');
  const stopped = runs.filter(({ now }) => now.is === 'stopped');
  return (
    <Stack rowGap="l">
      {inWork.length > 0 && <Cards title={station.work} runs={inWork} {...shown} />}
      {inWork.length === 0 && isKnown && (
        <Text size="s" tone="muted" lineHeight="m" render={<p />}>
          {empty.work}
        </Text>
      )}
      {stopped.length > 0 && (
        <Stack rowGap="s">
          <Title size="6" render={<h3 />}>
            {say.stoppedList}
          </Title>
          <Cards title={say.stoppedList} runs={stopped} {...shown} />
        </Stack>
      )}
    </Stack>
  );
}
