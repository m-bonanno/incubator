import type { JournalState } from '@monster-oven/core';
import { Button, Stack, Surface, Text } from '@viraui/react';
import { useWords } from './languages/speak.tsx';

export type JournalAct = 'set aside' | 'try again';

/** What the person can do. The other two states end by themselves, or with another version. */
const ACTS: Readonly<Partial<Record<JournalState, JournalAct>>> = {
  damaged: 'set aside',
  unavailable: 'try again',
};

export function JournalNotice({
  state,
  onAct,
}: {
  readonly state: Exclude<JournalState, 'usable'>;
  readonly onAct: (act: JournalAct) => void;
}) {
  const { journal, page } = useWords();
  const act = ACTS[state];
  return (
    <Surface
      border="all"
      color={1}
      radius="l"
      hPadding="m"
      vPadding="m"
      render={<div role="alert" />}
    >
      <Stack rowGap="m" hAlign="start">
        <Text lineHeight="m" maxWidth="72ch" render={<p />}>
          {journal[state]}
        </Text>
        {act && (
          <Button
            onClick={() => {
              onAct(act);
            }}
          >
            {act === 'set aside' ? journal.setAside : page.again}
          </Button>
        )}
      </Stack>
    </Surface>
  );
}
