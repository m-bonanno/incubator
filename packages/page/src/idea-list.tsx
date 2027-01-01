import type { IdeaState } from '@monster-oven/core';
import { Button, Stack, Surface, Text, Title } from '@viraui/react';
import { ideaName, lineOfIdea } from './idea-words.ts';
import { useWords } from './languages/speak.tsx';

/** The ideas that are not issues yet. */
export function IdeaList({
  ideas,
  names,
  onOpen,
}: {
  readonly ideas: readonly IdeaState[];
  /** When the repositories are more than one. */
  readonly names: ReadonlyMap<number, string> | undefined;
  readonly onOpen: (idea: string) => void;
}) {
  const words = useWords();
  const { list, open } = words.idea;
  if (ideas.length === 0) return null;
  return (
    <Surface border="all" color={1} radius="l" hPadding="l" vPadding="l" render={<section />}>
      <Stack rowGap="m">
        <Title size="5" render={<h2 />}>
          {list}
        </Title>
        <Stack rowGap="m" hPadding={[0, 0]} render={<ul aria-label={list} />}>
          {ideas.map((idea) => {
            const isTakenOff = idea.trouble?.why === 'not listed';
            const name = isTakenOff ? idea.name : names?.get(idea.repository);
            const line = lineOfIdea(words, idea);
            return (
              <Stack
                key={idea.id}
                direction="row"
                columnGap="m"
                rowGap="s"
                hAlign="space-between"
                vAlign="safe center"
                wrap
                render={<li />}
              >
                <Stack rowGap="s" minWidth="0">
                  <Text weight="semibold" render={<p />}>
                    {ideaName(idea)}
                  </Text>
                  <Text size="s" tone="muted" render={<p />}>
                    {name === undefined ? line : `${name}. ${line}`}
                  </Text>
                </Stack>
                <Button
                  size="s"
                  variant="secondary"
                  aria-label={`${open}: ${ideaName(idea)}`}
                  onClick={() => {
                    onOpen(idea.id);
                  }}
                >
                  {open}
                </Button>
              </Stack>
            );
          })}
        </Stack>
      </Stack>
    </Surface>
  );
}
