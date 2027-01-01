import { isToConfirm, LONGEST_TEXT, type Closed, type RepositoryState } from '@monster-oven/core';
import { Button, Select, Stack, Text } from '@viraui/react';
import { useId, useState } from 'react';
import type { EnvironmentAct } from './ask.ts';
import { Environment } from './environment.tsx';
import { useWords } from './languages/speak.tsx';
import { Named } from './named.tsx';
import { OwnWords } from './own-words.tsx';
import { WholePage } from './whole-page.tsx';
import { problem as wordsOf, type Problem } from './words.ts';

/** What the person has written and not sent yet. */
export interface IdeaDraft {
  /** Of the idea that it becomes: sent twice, it is still one. */
  readonly id: string;
  readonly repository?: number | undefined;
  readonly text: string;
}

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
  onDraft,
  onEnvironment,
  onBegin,
  onBack,
}: {
  readonly repositories: readonly RepositoryState[];
  readonly names: ReadonlyMap<number, string>;
  readonly environment: Closed;
  readonly draft: IdeaDraft;
  readonly onDraft: (draft: IdeaDraft) => void;
  readonly onEnvironment: (act: EnvironmentAct) => void;
  /** Undefined when it has begun. */
  readonly onBegin: () => Promise<Problem | undefined>;
  readonly onBack: () => void;
}) {
  const words = useWords();
  const { idea, page } = words;
  const [problem, setProblem] = useState<Problem>();
  const [sending, setSending] = useState(false);
  const { repository, text } = draft;
  const nameOf = (one: RepositoryState) => {
    const name = names.get(one.id) ?? one.name;
    return isToConfirm(one) ? idea.toConfirm(name) : name;
  };
  const reasonId = useId();
  let missing: string | undefined;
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
    <WholePage title={idea.new} sentence={idea.newSentence} onBack={onBack}>
      <Stack rowGap="l">
        <Environment environment={environment} onAct={onEnvironment} />
        <Named name={page.repository}>
          {(nameId) => (
            <Select
              aria-labelledby={nameId}
              placeholder={idea.pick}
              items={repositories.map((one) => ({ value: String(one.id), label: nameOf(one) }))}
              value={repository === undefined ? null : String(repository)}
              onValueChange={(value) => {
                onDraft({ ...draft, repository: value === null ? undefined : Number(value) });
              }}
            >
              {repositories.map((one) => (
                <Select.Option key={one.id} value={String(one.id)} disabled={isToConfirm(one)}>
                  {nameOf(one)}
                </Select.Option>
              ))}
            </Select>
          )}
        </Named>
        <OwnWords
          label={idea.yours}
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
