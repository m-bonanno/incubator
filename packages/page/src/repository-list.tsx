import type { RepositoryState } from '@monster-oven/core';
import { Button, Dialog, Stack, Surface, Text } from '@viraui/react';
import { useId, useState } from 'react';
import { notReading } from './open-words.ts';
import { problem as wordsOf, type Problem } from './words.ts';

/** Undefined when it was done. */
export type Remove = (id: number) => Promise<Problem | undefined>;

function TakeOff({
  repository: { id, name },
  nameId,
  onRemove,
}: {
  readonly repository: RepositoryState;
  readonly nameId: string;
  readonly onRemove: Remove;
}) {
  const [problem, setProblem] = useState<Problem>();
  const [sending, setSending] = useState(false);

  async function takeOff() {
    setSending(true);
    setProblem(await onRemove(id));
    setSending(false);
  }

  return (
    <Dialog
      onOpenChange={() => {
        setProblem(undefined);
      }}
    >
      <Dialog.Trigger
        render={
          <Button size="s" variant="secondary" aria-describedby={nameId}>
            Togli
          </Button>
        }
      />
      <Dialog.Sheet
        title={`Togliere ${name}?`}
        description="Monster Oven dimentica il suo profilo. Su GitHub non cambia niente."
        maxContentWidth="480px"
        fitContent
      >
        <Stack rowGap="m" hPadding="l">
          {problem && <Text render={<p role="status" />}>{wordsOf(problem)}</Text>}
          <Stack direction="row" columnGap="s" rowGap="s" wrap>
            <Button variant="destructive" loading={sending} onClick={() => void takeOff()}>
              Togli
            </Button>
            <Dialog.Close render={<Button variant="secondary">Annulla</Button>} />
          </Stack>
        </Stack>
      </Dialog.Sheet>
    </Dialog>
  );
}

function Line({
  repository,
  focused,
  onProfile,
  onRemove,
}: {
  readonly repository: RepositoryState;
  readonly focused: boolean;
  readonly onProfile: (repository: RepositoryState) => void;
  readonly onRemove: Remove;
}) {
  const nameId = useId();
  return (
    <Stack
      direction="row"
      columnGap="m"
      rowGap="s"
      hAlign="space-between"
      vAlign="safe center"
      wrap
      render={<Surface border="all" radius="m" hPadding="m" vPadding="m" render={<li />} />}
    >
      <Stack rowGap="xs">
        <Text id={nameId} weight="semibold">
          {repository.name}
        </Text>
        {repository.failure && <Text size="s">{notReading(repository.failure)}</Text>}
      </Stack>
      <Stack direction="row" columnGap="s">
        <Button
          size="s"
          variant="secondary"
          aria-describedby={nameId}
          autoFocus={focused}
          onClick={() => {
            onProfile(repository);
          }}
        >
          Vedi il profilo
        </Button>
        <TakeOff repository={repository} nameId={nameId} onRemove={onRemove} />
      </Stack>
    </Stack>
  );
}

export function RepositoryList({
  repositories,
  back,
  onProfile,
  onRemove,
}: {
  readonly repositories: readonly RepositoryState[];
  /** The one whose profile was open: the focus goes back to it. */
  readonly back: number | undefined;
  readonly onProfile: (repository: RepositoryState) => void;
  readonly onRemove: Remove;
}) {
  return (
    <Stack rowGap="m" hPadding={[0, 0]} render={<ul aria-label="Repository" />}>
      {repositories.map((repository) => (
        <Line
          key={repository.id}
          repository={repository}
          focused={repository.id === back}
          onProfile={onProfile}
          onRemove={onRemove}
        />
      ))}
    </Stack>
  );
}
