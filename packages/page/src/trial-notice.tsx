import type { Trial } from '@monster-oven/core';
import { Button, Stack, Surface, Text, Title } from '@viraui/react';
import { useWords } from './languages/speak.tsx';
import { trialTitle } from './trial-words.ts';

/** Above the stations: how the checks ended, until the person has seen them. */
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
            {trialTitle(words, trial)}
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
