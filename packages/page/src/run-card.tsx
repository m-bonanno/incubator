import type { RunNow, RunState } from '@monster-oven/core';
import { Button, Chip, Spinner, Stack, type ChipProps } from '@viraui/react';
import { useEffect, useRef } from 'react';
import { Card, nameOf } from './cards.tsx';
import { useWords } from './languages/speak.tsx';
import { runLine } from './run-words.ts';

const VARIANTS = {
  'at work': 'secondary',
  stopping: 'secondary',
  waiting: 'outline',
  question: 'yellow',
  held: 'yellow',
  ready: 'green',
} as const satisfies Readonly<Record<RunNow['is'], ChipProps['variant']>>;

export interface Running {
  readonly run: RunState;
  /** Of its repository. */
  readonly name: string;
  /** The person comes back from its page. */
  readonly focused: boolean;
  readonly onOpen: () => void;
}

/** The one issue that Claude does, and what is really happening. */
export function RunList({ run, name, focused, onOpen }: Running) {
  const words = useWords();
  const { run: say, station } = words;
  const open = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focused) open.current?.focus();
  }, [focused]);
  const { is } = run.now;
  return (
    <Stack hPadding={[0, 0]} render={<ul aria-label={station.work} />}>
      <Card
        of={run}
        whole={false}
        line={nameOf(name, run.number)}
        above={
          <Stack direction="row" columnGap="s" vAlign="safe center">
            <Chip variant={VARIANTS[is]}>{say.is[is]}</Chip>
            {is === 'at work' && <Spinner size="s" aria-hidden />}
          </Stack>
        }
        below={runLine(words, run)}
        act={
          <Button
            ref={open}
            size="s"
            variant={is === 'question' || is === 'ready' ? 'primary' : 'secondary'}
            aria-label={say.openOf(run.title)}
            onClick={onOpen}
          >
            {say.open}
          </Button>
        }
      />
    </Stack>
  );
}
