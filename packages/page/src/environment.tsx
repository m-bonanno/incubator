import type { Closed } from '@monster-oven/core';
import { Button, Spinner, Stack, Text, Title } from '@viraui/react';
import { useEffect } from 'react';
import type { EnvironmentAct } from './ask.ts';
import type { Words } from './languages/english.ts';
import { useWords } from './languages/speak.tsx';

const ACTS: Readonly<Partial<Record<Closed, EnvironmentAct>>> = {
  'no containers': 'look',
  'not prepared': 'prepare',
  'made for another': 'prepare',
  'preparing failed': 'prepare',
  'signed out': 'sign-in',
  unexpected: 'look',
};
const AT_WORK: ReadonlySet<Closed> = new Set(['not known', 'preparing', 'signing in']);

/** What is missing before a container can run, one thing at a time, and the button that does it. */
export function Environment({
  environment,
  words: given,
  onAct,
}: {
  readonly environment: Closed;
  /** Those of an idea, when there are no others. */
  readonly words?: Words['idea']['environment'];
  readonly onAct: (act: EnvironmentAct) => void;
}) {
  const { idea } = useWords();
  const words = given ?? idea.environment;
  // What was missing can be there now: the person can have done it elsewhere.
  useEffect(() => {
    if (environment !== 'ready' && !['preparing', 'signing in'].includes(environment)) {
      onAct('look');
    }
    // Once, when the page opens.
  }, []);

  if (environment === 'ready') return null;
  const act = ACTS[environment];
  return (
    <Stack rowGap="m" hAlign="start" render={<section aria-label={words.title} />}>
      <Title size="5" render={<h2 />}>
        {words.title}
      </Title>
      <Stack direction="row" columnGap="s" vAlign="safe center">
        {AT_WORK.has(environment) && <Spinner size="s" aria-hidden />}
        <Text maxWidth="72ch" render={<p role="status" />}>
          {words.text[environment]}
        </Text>
      </Stack>
      {act && (
        <Button
          onClick={() => {
            onAct(act);
          }}
        >
          {act === 'look' ? words.look : act === 'prepare' ? words.prepare : words.signIn}
        </Button>
      )}
    </Stack>
  );
}
