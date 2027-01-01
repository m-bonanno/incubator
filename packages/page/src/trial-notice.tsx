import type { Trial } from '@monster-oven/core';
import { Button, Stack, Surface, Text, Title } from '@viraui/react';
import { useWords } from './languages/speak.tsx';
import { trialNow, trialTitle } from './trial-words.ts';

/** On the stations: the checks go on while the person is here. */
export function TrialNotice({
  trial,
  name,
  focused = false,
  onOpen,
}: {
  readonly trial: Trial;
  readonly name: string;
  readonly focused?: boolean;
  readonly onOpen: () => void;
}) {
  const words = useWords();
  const { trial: say } = words;
  const title = say.title(name);
  const now = trialNow(words, trial);
  const line =
    trial.is === 'running' && now !== undefined
      ? `${say.is.running}. ${now}`
      : trialTitle(words, trial);
  return (
    <Surface border="all" color={1} radius="l" hPadding="l" vPadding="l" render={<section />}>
      <Stack
        direction="row"
        columnGap="m"
        rowGap="s"
        hAlign="space-between"
        vAlign="safe center"
        wrap
      >
        <Stack rowGap="s" minWidth="0">
          <Title size="5" render={<h2 />}>
            {title}
          </Title>
          <Text size="s" tone="muted" render={<p role="status" />}>
            {line}
          </Text>
        </Stack>
        <Button
          size="s"
          variant="secondary"
          aria-label={`${say.see}: ${title}`}
          autoFocus={focused}
          onClick={onOpen}
        >
          {say.see}
        </Button>
      </Stack>
    </Surface>
  );
}
