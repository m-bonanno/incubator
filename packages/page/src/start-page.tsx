import type { Closed, NextIssue, WhyNotStart } from '@monster-oven/core';
import { Button, ButtonLink, Stack, Text, Title } from '@viraui/react';
import { useState } from 'react';
import type { EnvironmentAct } from './ask.ts';
import { nameOf } from './cards.tsx';
import { Environment } from './environment.tsx';
import { useWords } from './languages/speak.tsx';
import { visible } from './next-order.ts';
import { Step } from './step.tsx';
import { Acts } from './trial-page.tsx';
import { WholePage } from './whole-page.tsx';
import { problem as wordsOf, type Problem } from './words.ts';

/** With these the way on is the page of the checks. */
const OF_CHECKS: ReadonlySet<WhyNotStart> = new Set(['no checks', 'no test', 'already trying']);

/** What Claude can reach, and what is left after. */
export function Limits() {
  const { run } = useWords();
  return (
    <Stack rowGap="l">
      {(['reach', 'stays'] as const).map((one) => (
        <Stack key={one} rowGap="s">
          <Title size="6" render={<h2 />}>
            {run[one]}
          </Title>
          <Text size="s" render={<p />}>
            {run[`${one}Text`]}
          </Text>
        </Stack>
      ))}
    </Stack>
  );
}

export interface StartPageProps {
  readonly issue: NextIssue;
  /** Of its repository. */
  readonly name: string;
  /** Those that the person has confirmed. */
  readonly checks: readonly string[];
  /** Whether it still waits: its text can have changed. */
  readonly isNext: boolean;
  readonly whyNot: WhyNotStart | undefined;
  readonly environment: Closed;
  /** Undefined when it started. */
  readonly onBegin: () => Promise<Problem | undefined>;
  readonly onChecks: () => void;
  readonly onEnvironment: (act: EnvironmentAct) => void;
  readonly onBack: () => void;
}

/** What starting an issue does, before the button that does it. */
export function StartPage(props: StartPageProps) {
  const { issue, name, checks, isNext, whyNot, environment, onBegin, onEnvironment } = props;
  const words = useWords();
  const { run: say, next } = words;
  const [problem, setProblem] = useState<Problem>();
  const happens = [...(checks.length > 0 ? [say.before(checks.join(', '))] : [])];
  happens.push(say.test, say.change, say.end);
  return (
    <WholePage
      title={visible(issue.title)}
      sentence={say.startSentence(nameOf(name, issue.number))}
      beside={<Limits />}
      actions={
        <ButtonLink variant="secondary" href={issue.url} target="_blank" rel="noreferrer">
          {next.onGitHub}
        </ButtonLink>
      }
      onBack={props.onBack}
    >
      <Step title={say.happens}>
        <Stack rowGap="m" maxWidth="72ch" render={<ol />}>
          {happens.map((line) => (
            <Text key={line} render={<li />}>
              {line}
            </Text>
          ))}
        </Stack>
        <Text size="s" tone="muted" render={<p />}>
          {say.uses}
        </Text>
        {problem && (
          <Text maxWidth="72ch" render={<p role="alert" />}>
            {wordsOf(words, problem)}
          </Text>
        )}
        {!isNext && !problem && <Text render={<p role="status" />}>{say.gone}</Text>}
        {isNext && whyNot === 'not ready' && (
          <Environment environment={environment} words={say.environment} onAct={onEnvironment} />
        )}
        {isNext && whyNot !== undefined && whyNot !== 'not ready' && (
          <Stack rowGap="m" hAlign="start">
            <Text maxWidth="72ch" render={<p role="status" />}>
              {wordsOf(words, { kind: whyNot })}
            </Text>
            {OF_CHECKS.has(whyNot) && <Button onClick={props.onChecks}>{say.toChecks}</Button>}
          </Stack>
        )}
        {isNext && whyNot === undefined && (
          <Acts
            act={say.begin}
            onAct={async () => {
              setProblem(undefined);
              setProblem(await onBegin());
              return undefined;
            }}
          />
        )}
      </Step>
    </WholePage>
  );
}
