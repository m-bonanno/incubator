import {
  isToConfirm,
  LONGEST_TEXT,
  type Closed,
  type NewIdea as IdeaDraft,
  type RepositoryState,
} from '@monster-oven/core';
import { Button, Stack, Text } from '@viraui/react';
import { useId, useState } from 'react';
import type { EnvironmentAct } from './ask.ts';
import { ChooseWhere } from './choose-where.tsx';
import { Environment } from './environment.tsx';
import { useWords } from './languages/speak.tsx';
import { OwnWords } from './own-words.tsx';
import { WholePage } from './whole-page.tsx';
import { problem as wordsOf, type Problem } from './words.ts';

/** The repository that the person is looking at, but for what they have begun to write for another. */
export function draftFor(
  draft: IdeaDraft,
  repositories: readonly Pick<RepositoryState, 'id'>[],
  chosen: number | undefined,
): IdeaDraft {
  const isListed = repositories.some(({ id }) => id === draft.repository);
  if (isListed && draft.text.trim() !== '') return draft;
  const [one] = repositories;
  return { ...draft, repository: chosen ?? (repositories.length === 1 ? one?.id : undefined) };
}

export function NewIdea({
  repositories,
  names,
  environment,
  draft,
  asks,
  onDraft,
  onEnvironment,
  onBegin,
  onBack,
}: {
  readonly repositories: readonly RepositoryState[];
  readonly names: ReadonlyMap<number, string>;
  readonly environment: Closed;
  readonly draft: IdeaDraft;
  /** It was not opened from the repository that it is for. */
  readonly asks: boolean;
  readonly onDraft: (draft: IdeaDraft) => void;
  readonly onEnvironment: (act: EnvironmentAct) => void;
  /** Undefined when it has begun. */
  readonly onBegin: () => Promise<Problem | undefined>;
  readonly onBack: () => void;
}) {
  const words = useWords();
  const { idea } = words;
  const [problem, setProblem] = useState<Problem>();
  const [sending, setSending] = useState(false);
  const { repository, text } = draft;
  const reasonId = useId();
  const one = repositories.find(({ id }) => id === repository);
  // It can be taken off, in another window, while this page is open.
  const isAsked = asks || !one;
  let missing: string | undefined;
  if (one && isToConfirm(one)) missing = wordsOf(words, { kind: 'to confirm' });
  if (text.length > LONGEST_TEXT) missing = idea.missing.shorter;
  if (text.trim() === '') missing = idea.missing.text;
  if (repository === undefined) missing = idea.missing.repository;
  if (environment !== 'ready') missing = idea.missing.claude;

  async function begin() {
    setSending(true);
    setProblem(await onBegin());
    setSending(false);
  }

  return (
    <WholePage
      title={isAsked ? idea.new : idea.newFor(names.get(one.id) ?? one.name)}
      sentence={idea.newSentence}
      onBack={onBack}
    >
      <Stack rowGap="l">
        <Environment environment={environment} onAct={onEnvironment} />
        {isAsked && (
          <ChooseWhere
            repositories={repositories}
            names={names}
            chosen={one?.id}
            onChoose={(next) => {
              onDraft({ ...draft, repository: next });
            }}
          />
        )}
        <OwnWords
          label={idea.yours}
          description={idea.yoursText}
          rows={7}
          value={text}
          onValue={(next) => {
            onDraft({ ...draft, text: next });
          }}
        />
        {problem && <Text render={<p role="alert" />}>{wordsOf(words, problem)}</Text>}
        <Stack rowGap="m" hAlign="start">
          <Button
            disabled={missing !== undefined}
            loading={sending}
            aria-describedby={reasonId}
            onClick={() => void begin()}
          >
            {idea.begin}
          </Button>
          <Text size="s" render={<p id={reasonId} role="status" />}>
            {missing}
          </Text>
          <Text tone="muted" render={<p />}>
            {idea.inTheEnd}
          </Text>
        </Stack>
      </Stack>
    </WholePage>
  );
}
