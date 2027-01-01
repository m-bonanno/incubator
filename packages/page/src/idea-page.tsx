import type { Closed, IdeaNow, IdeaState } from '@monster-oven/core';
import { Button, Spinner, Stack, Surface, Text, Title } from '@viraui/react';
import { useState } from 'react';
import type { EnvironmentAct, IdeaAct } from './ask.ts';
import { Environment } from './environment.tsx';
import { Created, Creating, ToRead } from './idea-issues.tsx';
import { Question } from './idea-question.tsx';
import { ideaName, troubleOf } from './idea-words.ts';
import { useWords } from './languages/speak.tsx';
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

function Working({ waits, first }: { readonly waits: boolean; readonly first: boolean }) {
  const { idea } = useWords();
  return (
    <Stack rowGap="m">
      <Stack direction="row" columnGap="s" vAlign="safe center">
        {!waits && <Spinner size="s" aria-hidden />}
        <Text render={<p role="status" />}>
          {waits ? idea.waitsLong : first ? idea.firstLong : idea.thinksLong}
        </Text>
      </Stack>
      <Text tone="muted" render={<p />}>
        {idea.goesOn}
      </Text>
    </Stack>
  );
}

function Now({
  idea,
  environment,
  onEnvironment,
  onAct,
}: {
  readonly idea: IdeaState;
  readonly environment: Closed;
  readonly onEnvironment: (act: EnvironmentAct) => void;
  readonly onAct: (act: IdeaAct) => Promise<void>;
}) {
  const words = useWords();
  const { now, trouble, decided } = idea;
  switch (now.is) {
    case 'working':
      return <Working {...now} />;
    case 'held': {
      const isMissing = NOT_READY.has(trouble?.why ?? '') && environment !== 'ready';
      return isMissing ? (
        <Environment environment={environment} onAct={onEnvironment} />
      ) : (
        <Stack direction="row">
          <Button onClick={() => void onAct({ act: 'again' })}>{words.idea.resume}</Button>
        </Stack>
      );
    }
    case 'question':
      return (
        <Question
          key={now.question.id}
          question={now.question}
          above={words.idea.question(decided.length + 1)}
          onAnswer={(text) => onAct({ act: 'answer', question: now.question.id, text })}
          onEnough={() => onAct({ act: 'enough', question: now.question.id })}
        />
      );
    case 'to read':
      return <ToRead key={now.proposal.id} now={now} onAct={onAct} />;
    case 'creating':
      return <Creating proposal={now.proposal} />;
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
  name,
  environment,
  onEnvironment,
  onAct,
  onBack,
}: {
  readonly idea: IdeaState;
  /** Of its repository. */
  readonly name: string;
  readonly environment: Closed;
  readonly onEnvironment: (act: EnvironmentAct) => void;
  /** Undefined when it was done, and the state says so. */
  readonly onAct: (act: IdeaAct) => Promise<Problem | undefined>;
  readonly onBack: () => void;
}) {
  const words = useWords();
  const { now, trouble } = idea;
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
      sentence={words.idea.sentence(name)}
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
        <Now idea={idea} environment={environment} onEnvironment={onEnvironment} onAct={act} />
      </Stack>
    </WholePage>
  );
}
