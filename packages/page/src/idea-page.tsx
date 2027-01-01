import type { Closed, IdeaNow, IdeaState, RepositoryState, Unsent } from '@monster-oven/core';
import { Button, Spinner, Stack, Surface, Text, Title } from '@viraui/react';
import { useState } from 'react';
import type { EnvironmentAct, IdeaAct } from './ask.ts';
import { Environment } from './environment.tsx';
import { Created, Creating, ToRead } from './idea-issues.tsx';
import { Question } from './idea-question.tsx';
import { ideaName, troubleOf } from './idea-words.ts';
import { useWords } from './languages/speak.tsx';
import { Elsewhere, isMovable } from './elsewhere.tsx';
import { Sure } from './sure.tsx';
import { WholePage } from './whole-page.tsx';
import { problem as wordsOf, type Problem } from './words.ts';

/** With these Claude can be ready again only after the person has done something. */
const NOT_READY: ReadonlySet<string> = new Set(['signed out', 'not ready']);

function Beside({ idea: { text, decided } }: { readonly idea: IdeaState }) {
  const { idea } = useWords();
  return (
    <Stack rowGap="l">
      <Surface border="all" color={1} radius="l" hPadding="l" vPadding="l">
        <Stack rowGap="s">
          <Title size="6" render={<h2 />}>
            {idea.yours}
          </Title>
          <Text whiteSpace="pre-wrap" render={<p />}>
            {text}
          </Text>
        </Stack>
      </Surface>
      {decided.length > 0 && (
        <Surface border="all" color={1} radius="l" hPadding="l" vPadding="l">
          <Stack rowGap="m">
            <Title size="6" render={<h2 />}>
              {idea.decided}
            </Title>
            {decided.map(({ question, answer }, at) => (
              <Stack key={String(at)} rowGap="s">
                <Text size="s" tone="muted" render={<p />}>
                  {idea.question(at + 1)}. {question}
                </Text>
                <Text whiteSpace="pre-wrap" render={<p />}>
                  {answer}
                </Text>
              </Stack>
            ))}
          </Stack>
        </Surface>
      )}
    </Stack>
  );
}

function Working({ waits, first, change }: IdeaNow & { readonly is: 'working' }) {
  const { idea } = useWords();
  return (
    <Stack rowGap="m">
      <Stack direction="row" columnGap="s" vAlign="safe center">
        {!waits && <Spinner size="s" aria-hidden />}
        <Text render={<p role="status" />}>
          {waits ? idea.waitsLong : first ? idea.firstLong : idea.thinksLong}
        </Text>
      </Stack>
      {change !== undefined && (
        <Stack rowGap="s">
          <Text size="s" tone="muted" render={<p />}>
            {idea.changeAsked}
          </Text>
          <Text whiteSpace="pre-wrap" maxWidth="72ch" render={<p />}>
            {change}
          </Text>
        </Stack>
      )}
      <Text tone="muted" render={<p />}>
        {idea.goesOn}
      </Text>
    </Stack>
  );
}

function Now({
  idea,
  unsent,
  isMissing,
  onUnsent,
  onAct,
}: {
  readonly idea: IdeaState;
  readonly unsent: Unsent | undefined;
  /** Claude is not ready: what to do is already on the page. */
  readonly isMissing: boolean;
  readonly onUnsent: (unsent: Unsent) => void;
  readonly onAct: (act: IdeaAct) => Promise<void>;
}) {
  const words = useWords();
  const { now, trouble, decided } = idea;
  const held = trouble?.why === 'not listed';
  const own = { held, unsent, onUnsent, onAct };
  switch (now.is) {
    case 'working':
      return <Working {...now} />;
    case 'held':
      return isMissing || held ? null : (
        <Stack rowGap="m" hAlign="start">
          {!trouble && <Text render={<p role="status" />}>{words.idea.canGoOn}</Text>}
          <Button onClick={() => void onAct({ act: 'again' })}>{words.idea.resume}</Button>
        </Stack>
      );
    case 'question':
      return (
        <Question
          key={now.question.id}
          question={now.question}
          above={words.idea.question(decided.length + 1)}
          {...{ held, unsent, onUnsent }}
          onAnswer={(text) => onAct({ act: 'answer', question: now.question.id, text })}
          onEnough={() => onAct({ act: 'enough', question: now.question.id })}
        />
      );
    case 'to read':
      return <ToRead key={now.proposal.id} now={now} {...own} />;
    case 'creating':
      return <Creating now={now} held={held} />;
    case 'created':
      return <Created proposal={now.proposal} onAct={onAct} />;
  }
}

/** Changes when the idea goes on to something else. */
export function placeOf(now: IdeaNow): string {
  if (now.is === 'question') return now.question.id;
  return 'proposal' in now ? `${now.is} ${now.proposal.id}` : now.is;
}

export function IdeaPage({
  idea,
  repositories,
  names,
  environment,
  unsent,
  onEnvironment,
  onUnsent,
  onAct,
  onAdd,
  onBack,
}: {
  readonly idea: IdeaState;
  readonly repositories: readonly RepositoryState[];
  readonly names: ReadonlyMap<number, string>;
  readonly environment: Closed;
  /** What the person had written here, for the question or the issues that it shows. */
  readonly unsent: Unsent | undefined;
  readonly onEnvironment: (act: EnvironmentAct) => void;
  readonly onUnsent: (unsent: Unsent) => void;
  /** Undefined when it was done, and the state says so. */
  readonly onAct: (act: IdeaAct) => Promise<Problem | undefined>;
  /** To the page that adds a repository. */
  readonly onAdd: () => void;
  readonly onBack: () => void;
}) {
  const words = useWords();
  const { now, trouble } = idea;
  const isMissing = NOT_READY.has(trouble?.why ?? '') && environment !== 'ready';
  const at = placeOf(now);
  const [refused, setRefused] = useState<{ readonly at: string; readonly why: Problem }>();
  // Of what was there when it was pressed: the idea can have gone on since.
  const problem = refused?.at === at ? refused.why : undefined;
  const [throwing, setThrowing] = useState(false);

  async function act(what: IdeaAct) {
    const why = await onAct(what);
    setRefused(why && { at, why });
  }

  return (
    <WholePage
      title={ideaName(idea)}
      sentence={words.idea.sentence(names.get(idea.repository) ?? idea.name)}
      beside={idea.text === '' ? undefined : <Beside idea={idea} />}
      actions={
        !['creating', 'created'].includes(now.is) && (
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setThrowing(true);
              }}
            >
              {words.idea.throwAway}
            </Button>
            <Sure
              title={words.idea.throwAwayTitle}
              text={words.idea.throwAwayText}
              act={words.idea.throwAwayAct}
              open={throwing}
              onOpen={setThrowing}
              onAct={() => onAct({ act: 'throw-away' })}
            />
          </>
        )
      }
      onBack={onBack}
    >
      <Stack rowGap="l">
        {problem && <Text render={<p role="alert" />}>{wordsOf(words, problem)}</Text>}
        {trouble && (
          <Text maxWidth="72ch" render={<p role="alert" />}>
            {troubleOf(words, trouble)}
          </Text>
        )}
        {isMissing && <Environment environment={environment} onAct={onEnvironment} />}
        {isMovable(idea) && (
          <Elsewhere
            idea={idea}
            repositories={repositories}
            names={names}
            onAdd={onAdd}
            onMove={(repository) => act({ act: 'move', repository })}
          />
        )}
        <Now idea={idea} unsent={unsent} isMissing={isMissing} onUnsent={onUnsent} onAct={act} />
      </Stack>
    </WholePage>
  );
}
