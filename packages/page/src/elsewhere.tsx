import type { IdeaState, RepositoryState } from '@monster-oven/core';
import { Button, Stack, Text } from '@viraui/react';
import { useState } from 'react';
import { ChooseWhere } from './choose-where.tsx';
import { useWords } from './languages/speak.tsx';

/** With these an idea cannot go on where it is, whatever Claude does. */
export function isMovable({ now, trouble }: IdeaState): boolean {
  if (!trouble || now.is === 'working' || now.is === 'creating') return false;
  if (now.is === 'to read' && now.proposal.issues.some(({ created }) => created)) {
    return trouble.why === 'not listed';
  }
  return trouble.why === 'github'
    ? trouble.failure.kind === 'not found'
    : ['not listed', 'too large'].includes(trouble.why);
}

/** The ways out that are not throwing it away. */
export function Elsewhere({
  idea: { repository, now, trouble },
  repositories,
  names,
  onAdd,
  onMove,
}: {
  readonly idea: IdeaState;
  readonly repositories: readonly RepositoryState[];
  readonly names: ReadonlyMap<number, string>;
  readonly onAdd: () => void;
  readonly onMove: (repository: number) => Promise<void>;
}) {
  const { idea, page } = useWords();
  const [chosen, setChosen] = useState<number>();
  const [sending, setSending] = useState(false);
  // What is left of an idea cannot be made elsewhere: it names the issues that are there.
  const isBegun = now.is === 'to read' && now.proposal.issues.some(({ created }) => created);
  const others = isBegun ? [] : repositories.filter(({ id }) => id !== repository);
  return (
    <Stack rowGap="m" hAlign="start">
      {trouble?.why === 'not listed' && (
        <Button variant="secondary" onClick={onAdd}>
          {page.add}
        </Button>
      )}
      {others.length > 0 && (
        <Stack rowGap="m" hAlign="start" render={<section aria-label={idea.move} />}>
          <Text maxWidth="72ch" render={<p />}>
            {idea.moveText}
          </Text>
          <ChooseWhere
            repositories={others}
            names={names}
            chosen={chosen}
            onChoose={(next) => {
              setChosen(next);
            }}
          />
          <Button
            variant="secondary"
            disabled={chosen === undefined}
            loading={sending}
            onClick={() => {
              if (chosen === undefined) return;
              setSending(true);
              void onMove(chosen).finally(() => {
                setSending(false);
              });
            }}
          >
            {idea.move}
          </Button>
        </Stack>
      )}
    </Stack>
  );
}
