import type { Change, RepositoryState } from '@monster-oven/core';
import { Button, Chip, Stack, Surface, Text, Title } from '@viraui/react';
import { Lock } from 'lucide-react';
import { useId } from 'react';
import { changedWords } from './changed-words.ts';
import { useWords } from './languages/speak.tsx';

/** Above the stations, for one repository. */
export function RulesHeld({
  name,
  repository,
  onProfile,
}: {
  /** Not there when only one is shown. */
  readonly name: string | undefined;
  readonly repository: RepositoryState;
  readonly onProfile: (repository: RepositoryState) => void;
}) {
  const { changed } = useWords();
  const titleId = useId();
  return (
    <Surface
      border="all"
      color={1}
      radius="l"
      hPadding="m"
      vPadding="m"
      render={<section aria-labelledby={titleId} />}
    >
      <Stack
        direction="row"
        columnGap="l"
        rowGap="m"
        hAlign="space-between"
        vAlign="safe center"
        wrap
      >
        <Stack rowGap="s">
          <Stack direction="row" columnGap="s" vAlign="safe center">
            <Lock size={20} aria-hidden="true" />
            <Title size="5" render={<h2 id={titleId} />}>
              {name === undefined ? changed.toConfirm : changed.toConfirmOf(name)}
            </Title>
          </Stack>
          <Text size="s" tone="muted" lineHeight="m" render={<p />}>
            {changed.held(repository.changes?.length ?? 0)}
          </Text>
        </Stack>
        <Button
          onClick={() => {
            onProfile(repository);
          }}
        >
          {changed.see}
        </Button>
      </Stack>
    </Surface>
  );
}

/** What was confirmed and what GitHub says now, one card for each rule. */
export function BeforeAndNow({ changes }: { readonly changes: readonly Change[] }) {
  const words = useWords();
  const { changed } = words;
  return (
    <Stack rowGap="m" render={<section />}>
      <Title size="5" render={<h2 />}>
        {changed.count(changes.length)}
      </Title>
      {changes.map((change) => {
        const { name, before, now } = changedWords(words, change);
        return (
          <Surface key={change.point} color={2} radius="m" hPadding="m" vPadding="m">
            <Stack rowGap="m">
              <Title size="6" render={<h3 />}>
                {name}
              </Title>
              <Stack rowGap="s">
                <Text size="s" tone="muted">
                  {changed.before}
                </Text>
                <Text>{before}</Text>
              </Stack>
              <Stack rowGap="s">
                <Text size="s" tone="muted">
                  {changed.now}
                </Text>
                <Text weight="semibold">{now}</Text>
              </Stack>
            </Stack>
          </Surface>
        );
      })}
    </Stack>
  );
}

export function UntilConfirmed() {
  const { changed } = useWords();
  return (
    <Stack rowGap="m">
      <Stack direction="row">
        <Chip variant="secondary" addon={<Lock />}>
          {changed.chip}
        </Chip>
      </Stack>
      <Text size="s" render={<p />}>
        {changed.until}
      </Text>
      <Text size="s" render={<p />}>
        {changed.goesAway}
      </Text>
    </Stack>
  );
}
